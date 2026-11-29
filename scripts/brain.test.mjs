import { describe, expect, it } from 'vitest';
import { checkBrain, loadBrain, parseEntry } from './brain.mjs';

describe('second brain (docs/brain)', () => {
  it('a des entrées cohérentes : ids, sources, liens « remplace » et statuts', () => {
    expect(checkBrain(loadBrain())).toEqual([]);
  });

  it('repère une décision remplacée en silence', () => {
    const brain = {
      sources: [{ id: 'S-x' }],
      entrees: [
        parseEntry('---\nid: E-001\ntitre: a\ntype: décision\nstatut: active\ndate: 2026-01-01\nsujet: s\nauteur: Ewen\nsource: S-x\nremplace: []\n---\n> oui\n'),
        parseEntry('---\nid: E-002\ntitre: b\ntype: décision\nstatut: active\ndate: 2026-01-02\nsujet: s\nauteur: Ewen\nsource: S-x\nremplace: [E-001]\n---\n> non\n'),
      ],
    };
    expect(checkBrain(brain)).toEqual(['E-001 : remplacée par E-002 mais statut « active »']);
  });
});
