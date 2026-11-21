// Minimal stand-in for Vitest's globals, to run domain tests without installing packages.
let fail = 0, pass = 0;
const prefix = [];
globalThis.describe = (name, fn) => { prefix.push(name); fn(); prefix.pop(); };
globalThis.it = (name, fn) => {
  try { fn(); pass++; console.log('ok   ' + [...prefix, name].join(' › ')); }
  catch (e) { fail++; console.log('FAIL ' + [...prefix, name].join(' › ') + '\n     ' + e.message); }
};
const fmt = (v) => JSON.stringify(v);
globalThis.expect = (got) => ({
  toBe: (w) => { if (!Object.is(got, w)) throw new Error(`expected ${fmt(w)}, got ${fmt(got)}`); },
  toEqual: (w) => { if (fmt(got) !== fmt(w)) throw new Error(`expected ${fmt(w)}, got ${fmt(got)}`); },
  toBeNull: () => { if (got !== null) throw new Error(`expected null, got ${fmt(got)}`); },
  toHaveLength: (n) => { if (got.length !== n) throw new Error(`expected length ${n}, got ${got.length}`); },
  toBeCloseTo: (w, d = 2) => { if (Math.abs(got - w) >= Math.pow(10, -d) / 2) throw new Error(`expected ≈${w}, got ${got}`); },
});
await import(new URL('../src/domain/scoring.test.ts', import.meta.url));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
