export const toPosixPath = (p: string): string => p.split('\\').join('/');

export const matchSimpleGlob = (target: string, pattern: string): boolean => {
  const escaped = toPosixPath(pattern)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\//g, '(?:.+/)?')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*');
  return new RegExp(`^${escaped}$`).test(toPosixPath(target));
};