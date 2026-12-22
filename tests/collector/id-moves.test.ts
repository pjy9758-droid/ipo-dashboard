import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { moveIds } from '../../collector/sources/id-moves';

describe('moveIds', () => {
  it('moves keyed data from a merged-away id to the kept id, in byId files and plain maps', () => {
    const d = mkdtempSync(join(tmpdir(), 'mv-'));
    writeFileSync(join(d, 'risks.json'), JSON.stringify({ v: 4, byId: { n1: { b: ['위험'] }, k1: { none: true }, x: { b: [] } } }));
    writeFileSync(join(d, 'industry.json'), JSON.stringify({ n1: '기계', k2: '화학' }));
    const n = moveIds({ n1: 'k1' }, [join(d, 'risks.json'), join(d, 'industry.json'), join(d, 'missing.json')]);
    expect(JSON.parse(readFileSync(join(d, 'risks.json'), 'utf-8'))).toEqual({ v: 4, byId: { k1: { b: ['위험'] }, x: { b: [] } } });
    expect(JSON.parse(readFileSync(join(d, 'industry.json'), 'utf-8'))).toEqual({ k2: '화학', k1: '기계' });
    expect(n).toBe(2);
  });
  it('keeps a real value already under the kept id', () => {
    const d = mkdtempSync(join(tmpdir(), 'mv-'));
    writeFileSync(join(d, 'a.json'), JSON.stringify({ n1: { none: true }, k1: { b: ['있음'] } }));
    moveIds({ n1: 'k1' }, [join(d, 'a.json')]);
    expect(JSON.parse(readFileSync(join(d, 'a.json'), 'utf-8'))).toEqual({ k1: { b: ['있음'] } });
  });
});
