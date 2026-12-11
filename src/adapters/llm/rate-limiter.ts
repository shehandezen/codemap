import fs from 'node:fs';
import path from 'node:path';

export type GeminiUsageTier = 'free' | 'tier1' | 'tier2' | 'tier3';

export interface GeminiPricingRates {
  readonly inputPer1MUsd: number;
  readonly cachedInputPer1MUsd: number;
  readonly outputPer1MUsd: number;
}

export interface RateLimiterConfig {
  readonly rpm: number;
  readonly tpm: number;
  readonly rpd: number | null;
  readonly maxSpendPer10MinUsd: number | null;
  readonly maxConcurrent: number;
  readonly maxRetries: number;
  readonly baseBackoffMs: number;
  readonly pricing?: GeminiPricingRates | undefined;
  readonly rpdStatePath?: string | undefined;
  /** Injected clock/sleep for deterministic unit testing */
  readonly nowMs?: (() => number) | undefined;
  readonly sleepMs?: ((ms: number) => Promise<void>) | undefined;
}

export interface TokenUsageReport {
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
}

export class DailyQuotaExhaustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DailyQuotaExhaustedError';
  }
}

export class RateLimitHttpError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;
  readonly isDailyQuota: boolean;

  constructor(
    status: number,
    message: string,
    retryAfterMs: number | null = null,
    isDailyQuota = false
  ) {
    super(message);
    this.name = 'RateLimitHttpError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.isDailyQuota = isDailyQuota;
  }
}

/**
 * Default presets aligned with Google AI Studio Flash-Lite tiers.
 * Always override via CLI flags if your AI Studio dashboard shows project-specific numbers.
 */
export const GEMINI_TIER_PRESETS: Readonly<
  Record<GeminiUsageTier, Pick<RateLimiterConfig, 'rpm' | 'tpm' | 'rpd' | 'maxSpendPer10MinUsd' | 'maxConcurrent'>>
> = {
  free: {
    rpm: 15,
    tpm: 250_000,
    rpd: 500,
    maxSpendPer10MinUsd: null,
    maxConcurrent: 2,
  },
  tier1: {
    rpm: 300,
    tpm: 1_000_000,
    rpd: 10_000,
    maxSpendPer10MinUsd: 10,
    maxConcurrent: 5,
  },
  tier2: {
    rpm: 1_000,
    tpm: 2_000_000,
    rpd: null,
    maxSpendPer10MinUsd: 200,
    maxConcurrent: 10,
  },
  tier3: {
    rpm: 4_000,
    tpm: 4_000_000,
    rpd: null,
    maxSpendPer10MinUsd: 200,
    maxConcurrent: 16,
  },
};

export const DEFAULT_FLASH_LITE_PRICING: GeminiPricingRates = {
  inputPer1MUsd: 0.30,
  cachedInputPer1MUsd: 0.075,
  outputPer1MUsd: 2.50,
};

const ONE_MINUTE_MS = 60_000;
const TEN_MINUTES_MS = 10 * 60_000;

/**
 * Gemini RPD quotas reset at midnight Pacific Time (`America/Los_Angeles`).
 */
export const getPacificDateKey = (epochMs: number): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(epochMs));

  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
};

export const estimateInputTokens = (text: string, schemaOverheadTokens = 350): number =>
  Math.ceil(Buffer.byteLength(text, 'utf8') / 3.5) + schemaOverheadTokens;

interface RequestEntry {
  ts: number;
  inputTokens: number;
}

interface SpendEntry {
  ts: number;
  usd: number;
}

interface PersistedRpdState {
  pacificDate: string;
  count: number;
}

export interface QuotaReservation {
  reconcile: (usage: TokenUsageReport) => void;
  releaseConcurrency: () => void;
}

export class GeminiRateLimiter {
  private readonly config: RateLimiterConfig;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly pricing: GeminiPricingRates;

  private readonly minuteRequests: RequestEntry[] = [];
  private readonly spendWindow: SpendEntry[] = [];
  private inFlight = 0;
  private cooldownUntilMs = 0;
  private dailyState: PersistedRpdState;

  // Serialize reservation checks so concurrent callers never race past RPM/TPM/RPD
  private gateChain: Promise<void> = Promise.resolve();

  constructor(config: RateLimiterConfig) {
    this.config = config;
    this.now = config.nowMs ?? (() => Date.now());
    this.sleep =
      config.sleepMs ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.pricing = config.pricing ?? DEFAULT_FLASH_LITE_PRICING;
    this.dailyState = this.loadDailyState();
  }

  private loadDailyState(): PersistedRpdState {
    const today = getPacificDateKey(this.now());
    if (!this.config.rpdStatePath || !fs.existsSync(this.config.rpdStatePath)) {
      return { pacificDate: today, count: 0 };
    }
    try {
      const parsed = JSON.parse(
        fs.readFileSync(this.config.rpdStatePath, 'utf8')
      ) as Partial<PersistedRpdState>;
      if (parsed.pacificDate === today && typeof parsed.count === 'number') {
        return { pacificDate: today, count: parsed.count };
      }
    } catch {
      // Ignore corrupt quota file and reset cleanly
    }
    return { pacificDate: today, count: 0 };
  }

  private saveDailyState(): void {
    if (!this.config.rpdStatePath) return;
    fs.mkdirSync(path.dirname(path.resolve(this.config.rpdStatePath)), {
      recursive: true,
    });
    fs.writeFileSync(
      this.config.rpdStatePath,
      JSON.stringify(this.dailyState, null, 2),
      'utf8'
    );
  }

  private pruneWindows(currentMs: number): void {
    const minCutoff = currentMs - ONE_MINUTE_MS;
    while (this.minuteRequests.length > 0 && (this.minuteRequests[0]?.ts ?? 0) <= minCutoff) {
      this.minuteRequests.shift();
    }

    const spendCutoff = currentMs - TEN_MINUTES_MS;
    while (this.spendWindow.length > 0 && (this.spendWindow[0]?.ts ?? 0) <= spendCutoff) {
      this.spendWindow.shift();
    }

    const today = getPacificDateKey(currentMs);
    if (this.dailyState.pacificDate !== today) {
      this.dailyState = { pacificDate: today, count: 0 };
      this.saveDailyState();
    }
  }

  private currentMinuteTokens(): number {
    let sum = 0;
    for (const r of this.minuteRequests) sum += r.inputTokens;
    return sum;
  }

  private currentTenMinSpend(): number {
    let sum = 0;
    for (const s of this.spendWindow) sum += s.usd;
    return sum;
  }

  private computeSpendUsd(usage: TokenUsageReport): number {
    const uncachedInput = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
    return (
      (uncachedInput / 1_000_000) * this.pricing.inputPer1MUsd +
      (usage.cachedInputTokens / 1_000_000) * this.pricing.cachedInputPer1MUsd +
      (usage.outputTokens / 1_000_000) * this.pricing.outputPer1MUsd
    );
  }

  async acquire(estimatedInputTokens: number, estimatedOutputTokens = 600): Promise<QuotaReservation> {
    if (estimatedInputTokens > this.config.tpm) {
      throw new Error(
        `Single request estimated input (${estimatedInputTokens} tokens) exceeds configured TPM (${this.config.tpm}). Reduce batch size.`
      );
    }

    let reservation!: QuotaReservation;

    const runCheck = async () => {
      const estSpend = this.computeSpendUsd({
        inputTokens: estimatedInputTokens,
        cachedInputTokens: 0,
        outputTokens: estimatedOutputTokens,
      });

      while (true) {
        const currentMs = this.now();
        this.pruneWindows(currentMs);

        // 1. Check RPD (midnight Pacific reset)
        if (this.config.rpd !== null && this.dailyState.count >= this.config.rpd) {
          throw new DailyQuotaExhaustedError(
            `Gemini RPD limit reached (${this.dailyState.count}/${this.config.rpd} for ${this.dailyState.pacificDate} PT). Resets at midnight Pacific Time.`
          );
        }

        const waitReasons: number[] = [];

        // 2. Global 429 cooldown
        if (this.cooldownUntilMs > currentMs) {
          waitReasons.push(this.cooldownUntilMs - currentMs);
        }

        // 3. Concurrency cap
        if (this.inFlight >= this.config.maxConcurrent) {
          waitReasons.push(50);
        }

        // 4. RPM check (rolling 60s window)
        if (this.minuteRequests.length >= this.config.rpm) {
          const oldest = this.minuteRequests[0];
          if (oldest) {
            waitReasons.push(Math.max(25, oldest.ts + ONE_MINUTE_MS - currentMs + 25));
          }
        }

        // 5. TPM check (rolling 60s window; cached tokens count 1:1)
        const usedTokens = this.currentMinuteTokens();
        if (usedTokens + estimatedInputTokens > this.config.tpm) {
          let freed = 0;
          let unblockAt = currentMs + ONE_MINUTE_MS;
          for (const entry of this.minuteRequests) {
            freed += entry.inputTokens;
            if (usedTokens - freed + estimatedInputTokens <= this.config.tpm) {
              unblockAt = entry.ts + ONE_MINUTE_MS + 25;
              break;
            }
          }
          waitReasons.push(Math.max(25, unblockAt - currentMs));
        }

        // 6. Rolling 10-min Spend check
        if (this.config.maxSpendPer10MinUsd !== null) {
          const usedUsd = this.currentTenMinSpend();
          if (usedUsd + estSpend > this.config.maxSpendPer10MinUsd) {
            const oldestSpend = this.spendWindow[0];
            if (oldestSpend) {
              waitReasons.push(
                Math.max(50, oldestSpend.ts + TEN_MINUTES_MS - currentMs + 50)
              );
            }
          }
        }

        if (waitReasons.length === 0) {
          const reqEntry: RequestEntry = {
            ts: currentMs,
            inputTokens: estimatedInputTokens,
          };
          const spendEntry: SpendEntry = {
            ts: currentMs,
            usd: estSpend,
          };
          this.minuteRequests.push(reqEntry);
          this.spendWindow.push(spendEntry);
          this.dailyState = {
            ...this.dailyState,
            count: this.dailyState.count + 1,
          };
          this.saveDailyState();
          this.inFlight++;

          let released = false;
          reservation = {
            reconcile: (actual) => {
              // Adjust reserved input tokens to exact Gemini usageMetadata.promptTokenCount
              reqEntry.inputTokens = actual.inputTokens;
              spendEntry.usd = this.computeSpendUsd(actual);
            },
            releaseConcurrency: () => {
              if (!released) {
                released = true;
                this.inFlight = Math.max(0, this.inFlight - 1);
              }
            },
          };
          return;
        }

        const waitMs = Math.max(...waitReasons);
        await this.sleep(waitMs);
      }
    };

    const ticket = this.gateChain.then(runCheck, runCheck);
    this.gateChain = ticket.catch(() => {});
    await ticket;
    return reservation;
  }

  async execute<T>(
    estimatedInputTokens: number,
    fn: (reconcile: (usage: TokenUsageReport) => void) => Promise<T>,
    estimatedOutputTokens = 600
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      const reservation = await this.acquire(estimatedInputTokens, estimatedOutputTokens);
      let reconciled = false;
      try {
        return await fn((usage) => {
          reconciled = true;
          reservation.reconcile(usage);
        });
      } catch (err) {
        if (!reconciled) {
          // Rejected/failed requests did not consume TPM or spend; keep RPM slot only
          reservation.reconcile({
            inputTokens: 0,
            cachedInputTokens: 0,
            outputTokens: 0,
          });
        }
        lastError = err;
        if (err instanceof DailyQuotaExhaustedError) {
          throw err;
        }
        if (err instanceof RateLimitHttpError) {
          if (err.isDailyQuota) {
            throw new DailyQuotaExhaustedError(err.message);
          }
          if ((err.status === 429 || err.status === 503) && attempt < this.config.maxRetries) {
            const jitter = Math.floor(Math.random() * 500);
            const backoff =
              err.retryAfterMs ?? this.config.baseBackoffMs * 2 ** attempt + jitter;
            this.cooldownUntilMs = Math.max(this.cooldownUntilMs, this.now() + backoff);
            await this.sleep(backoff);
            continue;
          }
        }
        throw err;
      } finally {
        reservation.releaseConcurrency();
      }
    }

    throw lastError;
  }

  getStats(): {
    readonly dailyRequests: number;
    readonly pacificDate: string;
    readonly minuteRequests: number;
    readonly minuteInputTokens: number;
    readonly tenMinSpendUsd: number;
  } {
    this.pruneWindows(this.now());
    return {
      dailyRequests: this.dailyState.count,
      pacificDate: this.dailyState.pacificDate,
      minuteRequests: this.minuteRequests.length,
      minuteInputTokens: this.currentMinuteTokens(),
      tenMinSpendUsd: Number(this.currentTenMinSpend().toFixed(6)),
    };
  }
}