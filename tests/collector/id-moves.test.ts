import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ID_DIRS, moveIds } from '../../collector/sources/id-moves';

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
  it('renames per-company files to the kept id, but never replaces a real file with one from the old id', () => {
    const d = mkdtempSync(join(tmpdir(), 'mv-')), dir = join(d, 'risk-text');
    mkdirSync(dir);
    const put = (id: string, v: unknown) => writeFileSync(join(dir, `${id}.json`), JSON.stringify(v) + '\n');
    const get = (id: string) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf-8'));
    put('n1', { b: ['옮김'] });
    put('n2', { b: ['옛것'] }); put('k2', { b: ['있음'] });
    put('n3', { b: ['채움'] }); put('k3', { none: true });
    const n = moveIds({ n1: 'k1', n2: 'k2', n3: 'k3', n4: 'k4' }, [], [dir, join(d, 'missing')]);
    expect([get('k1'), get('k2'), get('k3')]).toEqual([{ b: ['옮김'] }, { b: ['있음'] }, { b: ['채움'] }]);
    expect(['n1', 'n2', 'n3', 'k4'].filter(id => existsSync(join(dir, `${id}.json`)))).toEqual([]);
    expect(n).toBe(3);
  });
  it('moves the risk summaries by default', () => {
    expect(ID_DIRS).toContain('data/risk-text');
  });
});
