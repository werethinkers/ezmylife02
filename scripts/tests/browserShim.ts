// Enough of a browser for app modules that touch storage or Vite's env when imported (Node tests only).
const mem = new Map<string, string>();
const storage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size;
  },
};
const g = globalThis as Record<string, unknown>;
g.localStorage ??= storage;
g.sessionStorage ??= storage;
g.window ??= globalThis;
