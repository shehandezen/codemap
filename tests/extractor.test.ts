// tests/extractor.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { extractTsMorph } from '../src/adapters/extractor/ts-morph.adapter.js';
import type { ExtractionResult } from '../src/ports/extractor.port.js';

const writeFiles = (root: string, files: Record<string, string>): void => {
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
};

describe('TypeScript Deterministic Extractor', () => {
  let tmpRoot = '';
  let result: ExtractionResult;

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-extractor-'));
    writeFiles(tmpRoot, {
      'tsconfig.json': JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          experimentalDecorators: true,
          baseUrl: '.',
          paths: {
            '@/*': ['src/*'],
          },
        },
        include: ['src/**/*'],
      }),

      'src/types/user.ts': `
        export interface User {
          id: string;
          email: string;
        }
        export type UserId = string;
      `,

      'src/services/user.service.ts': `
        // Notice: omitted "type" keyword on User intentionally to verify TypeChecker type-only detection!
        import { User, UserId } from '@/types/user';

        export interface IUserService {
          getUser(id: UserId): Promise<User | null>;
        }

        export class UserService implements IUserService {
          async getUser(id: UserId): Promise<User | null> {
            // TODO: connect real DB
            return formatUser(id);
          }

          /** @deprecated Use getUser instead */
          legacyFind(id: string): string {
            return id;
          }
        }

        export const formatUser = (id: string): User => ({
          id,
          email: \`\${id}@example.com\`,
        });
      `,

      // Barrel re-export
      'src/services/index.ts': `
        export { UserService, formatUser } from './user.service.js';
        export type { IUserService } from './user.service.js';
      `,

      // Next.js App Router consuming via barrel + path alias
      'src/app/api/users/route.ts': `
        import { UserService } from '@/services/index';

        export async function GET(reqId: string) {
          const svc = new UserService();
          return svc.getUser(reqId);
        }
      `,

      // Decorator-based Controller
      'src/controllers/auth.controller.ts': `
        function Controller(_path: string): ClassDecorator { return () => {}; }
        function Post(_path: string): MethodDecorator { return () => {}; }

        @Controller('/auth')
        export class AuthController {
          @Post('/login')
          login(email: string): boolean {
            return email.length > 0;
          }
        }
      `,

      // Test file
      'src/services/user.service.test.ts': `
        import { UserService } from './user.service.js';

        export async function runTest() {
          const svc = new UserService();
          return svc.getUser('123');
        }
      `,
    });

    result = extractTsMorph(tmpRoot);
  });

  after(() => {
    if (tmpRoot) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('extracts files with accurate entry-point, test, and TODO flags', () => {
    const userServiceFile = result.files.find(
      (f) => f.path === 'src/services/user.service.ts'
    );
    assert.ok(userServiceFile);
    assert.equal(userServiceFile.todoCount, 1);
    assert.equal(userServiceFile.isTestFile, false);

    const routeFile = result.files.find(
      (f) => f.path === 'src/app/api/users/route.ts'
    );
    assert.ok(routeFile);
    assert.equal(routeFile.isEntryPoint, true);

    const testFile = result.files.find(
      (f) => f.path === 'src/services/user.service.test.ts'
    );
    assert.ok(testFile);
    assert.equal(testFile.isTestFile, true);
    assert.equal(testFile.isEntryPoint, false);
  });

  it('extracts classes, methods, arrow functions, interfaces, and @deprecated tags', () => {
    const byId = new Map(result.symbols.map((s) => [s.id, s]));

    const getUser = byId.get('src/services/user.service.ts#UserService.getUser');
    assert.ok(getUser);
    assert.equal(getUser.kind, 'method');
    assert.equal(getUser.isExported, true);
    assert.match(getUser.signature, /async UserService\.getUser\(id: UserId\): Promise<User \| null>/);

    const legacy = byId.get('src/services/user.service.ts#UserService.legacyFind');
    assert.ok(legacy);
    assert.equal(legacy.isDeprecated, true);

    const formatUser = byId.get('src/services/user.service.ts#formatUser');
    assert.ok(formatUser);
    assert.equal(formatUser.kind, 'function');
  });

  it('unwraps barrel index.ts re-exports to the defining implementation file', () => {
    const hasDirectRuntimeImport = result.edges.some(
      (e) =>
        e.sourceId === 'file:src/app/api/users/route.ts' &&
        e.targetId === 'file:src/services/user.service.ts' &&
        e.edgeType === 'IMPORTS_RUNTIME'
    );
    const hasBarrelEdge = result.edges.some(
      (e) =>
        e.sourceId === 'file:src/app/api/users/route.ts' &&
        e.targetId === 'file:src/services/index.ts'
    );

    assert.equal(hasDirectRuntimeImport, true);
    assert.equal(hasBarrelEdge, false);

    // Call edge from GET -> UserService.getUser (not barrel)
    const hasCallEdge = result.edges.some(
      (e) =>
        e.sourceId === 'src/app/api/users/route.ts#GET' &&
        e.targetId === 'src/services/user.service.ts#UserService.getUser' &&
        e.edgeType === 'CALLS'
    );
    assert.equal(hasCallEdge, true);
  });

  it('detects type-only imports even when the `type` keyword is omitted', () => {
    const typeEdge = result.edges.find(
      (e) =>
        e.sourceId === 'file:src/services/user.service.ts' &&
        e.targetId === 'file:src/types/user.ts'
    );
    assert.ok(typeEdge);
    assert.equal(typeEdge.edgeType, 'IMPORTS_TYPE');
  });

  it('extracts IMPLEMENTS, TESTS, and framework HANDLES_ROUTE edges', () => {
    assert.ok(
      result.edges.some(
        (e) =>
          e.sourceId === 'src/services/user.service.ts#UserService' &&
          e.targetId === 'src/services/user.service.ts#IUserService' &&
          e.edgeType === 'IMPLEMENTS'
      )
    );

    assert.ok(
      result.edges.some(
        (e) =>
          e.sourceId === 'src/services/user.service.test.ts#runTest' &&
          e.targetId === 'src/services/user.service.ts#UserService.getUser' &&
          e.edgeType === 'TESTS'
      )
    );

    assert.ok(
      result.edges.some(
        (e) =>
          e.sourceId === 'route:GET /api/users' &&
          e.targetId === 'src/app/api/users/route.ts#GET' &&
          e.edgeType === 'HANDLES_ROUTE'
      )
    );

    assert.ok(
      result.edges.some(
        (e) =>
          e.sourceId === 'route:POST /auth/login' &&
          e.targetId === 'src/controllers/auth.controller.ts#AuthController.login' &&
          e.edgeType === 'HANDLES_ROUTE'
      )
    );
  });

  it('produces identical astHash across comment/whitespace edits and changes hash on logic edits', () => {
    const hashDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codemap-hash-'));
    try {
      writeFiles(hashDir, {
        'src/a.ts': `export function add(a: number, b: number): number {\n  return a + b;\n}`,
      });
      const first = extractTsMorph(hashDir).symbols[0]?.astHash;

      writeFiles(hashDir, {
        'src/a.ts': `// Added comment\nexport function add(  a: number, b: number ): number { /* inline */ return a + b; }`,
      });
      const second = extractTsMorph(hashDir).symbols[0]?.astHash;

      writeFiles(hashDir, {
        'src/a.ts': `export function add(a: number, b: number): number { return a + b + 1; }`,
      });
      const third = extractTsMorph(hashDir).symbols[0]?.astHash;

      assert.ok(first);
      assert.equal(first, second);
      assert.notEqual(first, third);
    } finally {
      fs.rmSync(hashDir, { recursive: true, force: true });
    }
  });
});