import { describe, it, expect } from 'vitest';
import { updateHistory, type HistoryFile } from '../../collector/sources/disclosure-history';
import { decodeHistory } from '@/lib/disclosures';
import { rec } from '../helpers/record';

const R = (id: string, listing: string, corpCode?: string) => rec({ id, name: id, corpCode, dates: { listing } });
const page = (rows: [string, string, string?][], total = 1) => ({ status: '000', total_page: total,
  list: rows.map(([no, nm, filer]) => ({ corp_code: 'c', corp_name: '가나', rcept_no: no, report_nm: nm, rcept_dt: no.slice(0, 8), corp_cls: 'K', flr_nm: filer ?? '가나', rm: '' })) });

describe('updateHistory', () => {
  it('fetches ten years for a new company, page by page, and keeps the filer only when someone else filed', async () => {
    const calls: string[] = [];
    const files: Record<string, HistoryFile> = {};
    const idx = await updateHistory([R('a', '2020-01-01', 'c1')], {}, id => files[id], (id, f) => { files[id] = f; }, '2026-12-18',
      async (corp, from, to, p) => { calls.push(`${corp} ${from} ${to} ${p}`);
        return p === 1 ? page([['20261201000001', '분기보고서 (2026.09)'], ['20200101000002', '임원ㆍ주요주주특정증권등소유상황보고서', '홍길동']], 2)
          : page([['20170101000003', '감사보고서제출']], 2); }, 100);
    expect(calls).toEqual(['c1 2016-12-18 2026-12-18 1', 'c1 2016-12-18 2026-12-18 2']);
    expect(idx.a).toEqual({ through: '2026-12-18', n: 3, name: 'a' });
    expect(files.a.items).toEqual([['20261201000001', '분기보고서 (2026.09)'], ['20200101000002', '임원ㆍ주요주주특정증권등소유상황보고서', '홍길동'], ['20170101000003', '감사보고서제출']]);
  });

  it('next time asks only from the last day it has and merges without duplicates', async () => {
    const files: Record<string, HistoryFile> = { a: { name: 'a', items: [['20261201000001', '분기보고서']] } };
    const calls: string[] = [];
    const idx = await updateHistory([R('a', '2020-01-01', 'c1')], { a: { through: '2026-12-10', n: 1 } }, id => files[id], (id, f) => { files[id] = f; }, '2026-12-18',
      async (corp, from) => { calls.push(from); return page([['20261215000009', '주주총회소집결의'], ['20261201000001', '분기보고서']]); }, 100);
    expect(calls).toEqual(['2026-12-10']);
    expect(files.a.items.map(x => x[0])).toEqual(['20261215000009', '20261201000001']);
    expect(idx.a.n).toBe(2);
  });

  it('stops at the call limit and does companies never fetched first', async () => {
    let n = 0;
    const idx = await updateHistory([R('old', '2018-01-01', 'c1'), R('new', '2026-01-01', 'c2')], { old: { through: '2026-12-01', n: 0 } }, () => undefined, () => {}, '2026-12-18',
      async () => { n++; return page([]); }, 1);
    expect(n).toBe(1);
    expect(idx.new).toBeTruthy();
    expect(idx.old.through).toBe('2026-12-01');
  });

  it('decodes a file into disclosure rows with dates from the receipt number', () => {
    expect(decodeHistory({ name: '가나', items: [['20200101000002', '임원 보고', '홍길동'], ['20261201000001', '분기보고서']] }, 'a')).toEqual([
      { recordId: 'a', company: '가나', rceptNo: '20200101000002', date: '2020-01-01', title: '임원 보고', filer: '홍길동' },
      { recordId: 'a', company: '가나', rceptNo: '20261201000001', date: '2026-12-01', title: '분기보고서' }]);
  });
  it('takes a per-company span (5 years for listed companies outside the IPO list) and keeps the name in the index', async () => {
    const calls: string[] = [];
    const files: Record<string, HistoryFile> = {};
    const other = rec({ id: 'c00126380', name: '삼성전자', corpCode: '00126380', dates: { listing: '1975-06-11' } });
    const idx = await updateHistory([other], {}, id => files[id], (id, f) => { files[id] = f; }, '2026-12-18',
      async (corp, from) => { calls.push(`${corp} ${from}`); return page([['20261201000001', '분기보고서']]); }, 100, r => (r.id.startsWith('c') ? 5 : 10));
    expect(calls).toEqual(['00126380 2021-12-18']);
    expect(idx.c00126380).toEqual({ through: '2026-12-18', n: 1, name: '삼성전자' });
  });
});
