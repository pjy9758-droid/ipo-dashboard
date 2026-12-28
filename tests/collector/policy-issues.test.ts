import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyChanges, bodyOf, fssPress, isMorning, ruleNews, unread, type Doc, type PolicyFile, type RawChange } from '../../collector/sources/policy-issues';
import { POLICY_ISSUES, mergePolicy } from '@/lib/policy-issues';

const T = '2026-12-28', none: PolicyFile = { seen: [], added: [], updates: {} };
const doc = (id: string, o: Partial<Doc> = {}): Doc => ({ id, date: T, label: `언론${id}`, official: false, title: '코스닥 맞춤형 심사 도입', url: `https://n/${id}`, text: '거래소는 반도체, 방산, 원전 기업에 맞춤형 심사 기준을 내년 3월부터 적용한다고 밝혔다. 심사 기간은 45일로 줄어든다.', ...o });
const add = (o: Partial<RawChange> = {}): RawChange => ({ action: 'add', issue: '', date: T, agency: '한국거래소', status: '시행 예정', title: '코스닥 맞춤형 심사', impact: '심사 준비 자료가 달라짐', targets: ['발행사'], points: [{ text: '심사 기간 45일로 단축', doc: '1', quote: '심사 기간은 45일로 줄어든다', old: '' }], ...o });
describe('정책·규제 자동 갱신 (사용자 요청, 2026-12-28)', () => {
  it('보도자료가 뒷받침하면 새 쟁점을 더한다', () => {
    const { file } = applyChanges(none, POLICY_ISSUES, [add()], [doc('1', { official: true, label: '금융위 보도자료', url: 'https://www.fsc.go.kr/no010101/90001' })], T);
    expect(file.added).toHaveLength(1); expect(file.added[0]).toMatchObject({ title: '코스닥 맞춤형 심사', press: ['90001'], auto: true, points: ['심사 기간 45일로 단축'] });
    const m = mergePolicy(POLICY_ISSUES, file); expect(m[0].title).toBe('코스닥 맞춤형 심사'); expect(m).toHaveLength(POLICY_ISSUES.length + 1);
  });
  it('언론 한 곳뿐이면 싣지 않고, 두 곳이면 싣는다', () => {
    expect(applyChanges(none, [], [add()], [doc('1')], T).file.added).toEqual([]);
    const two = add({ points: [...add().points, { text: '반도체 기업에 맞춤형 기준 적용', doc: '2', quote: '맞춤형 심사 기준을 내년 3월부터 적용한다고', old: '' }] }); expect(applyChanges(none, [], [two], [doc('1'), doc('2')], T).file.added[0].sources).toHaveLength(2);
  });
  it('한 곳만 보도한 것은 3일 동안 두었다가 다른 언론이 나오면 함께 다시 본다', () => {
    const { file } = applyChanges(none, [], [add()], [doc('1')], T); expect(file.wait?.map(x => x.url)).toEqual(['https://n/1']);
    expect(unread([], [{ title: 't', url: 'z', published: `${T}T00:00:00Z` }], ['https://n/1'], T, file.wait).map(x => x.url)).toEqual(['https://n/1', 'z']); expect(unread([], [], [], '2027-01-02', file.wait)).toEqual([]);
  });
  it('언론사 RSS에서 제도 기사만 고른다', () => {
    const rss = (t: string) => `<item><title><![CDATA[${t}]]></title><link>https://a/${t.length}</link><pubDate>Mon, 28 Dec 2026 09:00:00 +0900</pubDate></item>`;
    const xml = `<rss><channel><title>연합뉴스 증권</title>${['반도체·방산·원전 코스닥 상장 지원…맞춤형 심사 도입', '비트코인 ETF 상장 기준 완화', '가나다, 코스닥 상장 첫날 급등', '제논, 코스닥 상장…AI 플랫폼 공급 확대·수익성 강화', '금융위, 공모주 배정 기준 개정'].map(rss).join('')}</channel></rss>`;
    const r = ruleNews(xml, 'https://www.yna.co.kr/rss/market.xml'); expect(r.map(x => x.title)).toEqual(['반도체·방산·원전 코스닥 상장 지원…맞춤형 심사 도입', '금융위, 공모주 배정 기준 개정']); expect(r[0]).toMatchObject({ source: '연합뉴스', published: '2026-12-28T00:00:00.000Z' });
  });
  it('금감원 보도자료 목록에서 공모·상장 관련 글만 고른다', () => {
    const tr = (id: number, t: string, d: string) => `<tr> <td class="num"> 1 </td> <td class="title"><a href="/fss/bbs/B0000188/view.do?nttId=${id}&menuNo=200218&pageIndex=1">${t}</a></td> <td>공시심사국</td> <td> ${d} </td> <td><a href="/fss/cmmn/file/fileDown.do?x=1">첨부</a></td></tr>`;
    const r = fssPress(`<table><tbody>${tr(1, '생명보험 가입 유의사항', '2026-12-27')}${tr(2, 'IPO 증권신고서 심사 개선 방안', '2026-12-26')}</tbody></table>`);
    expect(r).toEqual([{ org: '금감원', title: 'IPO 증권신고서 심사 개선 방안', url: 'https://www.fss.or.kr/fss/bbs/B0000188/view.do?nttId=2&menuNo=200218', date: '2026-12-26', files: [] }]); expect(() => fssPress('<html></html>')).toThrow();
  });
  it('원문에 없는 문장이나 숫자는 버린다', () => {
    const o = [doc('1', { official: true })];
    expect(applyChanges(none, [], [add({ points: [{ text: '심사 기간 45일로 단축', doc: '1', quote: '심사 기간은 절반으로 줄어들 전망이다', old: '' }] })], o, T).file.added).toEqual([]);
    expect(applyChanges(none, [], [add({ points: [{ text: '심사 기간 30일로 단축', doc: '1', quote: '심사 기간은 45일로 줄어든다', old: '' }] })], o, T).file.added).toEqual([]);
  });
  it('이미 실린 쟁점은 항목만 덧붙이고 손으로 적은 글은 그대로 둔다', () => {
    const b = POLICY_ISSUES[0], up = add({ action: 'update', issue: b.id, status: '시행', impact: '' }), { file } = applyChanges(none, POLICY_ISSUES, [up, up], [doc('1')], T), m = mergePolicy(POLICY_ISSUES, file).find(x => x.id === b.id)!;
    expect(m.points).toEqual([...b.points, '심사 기간 45일로 단축']); expect(m.impact).toBe(b.impact); expect(m.sources.at(-1)!.url).toBe('https://n/1');
  });
  it('사실이 바뀐 항목은 새 문장으로 갈고, 실무 영향과 상태도 고친다', () => {
    const b = POLICY_ISSUES[0], fix = (o: Partial<RawChange>) => add({ action: 'update', issue: b.id, ...o }), get = (raw: RawChange[], f = none) => { const r = applyChanges(f, POLICY_ISSUES, raw, [doc('1')], T); return { f: r.file, i: mergePolicy(POLICY_ISSUES, r.file).find(x => x.id === b.id)! }; };
    const p = { ...add().points[0], old: b.points[1] }, one = get([fix({ points: [p], impact: '심사 준비 기간이 45일로 줄어듦' })]);
    expect(one.i.points).toEqual([b.points[0], '심사 기간 45일로 단축', ...b.points.slice(2)]); expect(one.i.impact).toBe('심사 준비 기간이 45일로 줄어듦'); expect(one.i.status).toBe('시행 예정');
    const two = get([fix({ points: [{ ...p, text: '심사 기간은 45일', old: '심사 기간 45일로 단축' }], impact: '' })], one.f); expect(two.i.points[1]).toBe('심사 기간은 45일'); expect(two.i.impact).toBe(one.i.impact);
    const wrong = get([fix({ points: [{ ...p, old: '없는 항목' }], impact: '99일로 줄어듦' })]); expect(wrong.i.points).toEqual(b.points); expect(wrong.i.impact).toBe(b.impact);
  });
  it('읽은 자료와 2주 넘은 자료는 다시 읽지 않는다', () => {
    const n = (url: string, d: string) => ({ title: 't', url, published: `${d}T00:00:00Z` }); expect(unread([], [n('a', T), n('b', T), n('c', '2026-12-01')], ['a'], T).map(x => x.url)).toEqual(['b']);
  });
  it('본문은 제목 뒤부터 읽는다', () => { expect(bodyOf(`<nav>메뉴</nav><p>앞글</p><h1>코스닥 맞춤형 심사 도입 방안</h1><p>${'본문 '.repeat(300)}</p>`, '코스닥 맞춤형 심사 도입 방안')).toMatch(/^코스닥 맞춤형/); });
  it('아침 수집에서만 돈다', () => { expect(isMorning(new Date('2026-12-27T22:05:00Z'))).toBe(true); expect(isMorning(new Date('2026-12-28T03:05:00Z'))).toBe(false); expect(isMorning(new Date('2026-12-28T10:05:00Z'))).toBe(false); });
  it('수집 작업에 이어져 있고, 화면은 합친 쟁점을 보인다', () => {
    const y = readFileSync('.github/workflows/update.yml', 'utf8'); expect(y).toContain('npm run policy'); expect(y.indexOf('npm run policy')).toBeGreaterThan(y.indexOf('npm run news:links')); expect(readFileSync('src/app/policy/page.tsx', 'utf8')).toContain('loadPolicyIssues');
  });
});

describe('DART가 느린 날에도 정기 수집이 막히지 않는다 (2026-12-28: 원문 300곳을 읽다 90분을 다 써 저녁 수집이 2시간 늦음)', () => {
  it('테마·위험 읽기는 한 번에 40곳, 20분까지만. 일괄 읽기는 100곳씩 나눠 저장하고, 묶음이 시간을 넘겨도 멈추지 않는다', async () => {
    const { readFileSync } = await import('node:fs');
    const up = readFileSync('.github/workflows/update.yml', 'utf8'), step = up.slice(up.indexOf('id: themes'), up.indexOf('npm run themes'));
    expect(Number(step.match(/THEMES_LIMIT: '(\d+)'/)![1])).toBeLessThanOrEqual(40); expect(step).toContain("RISKS_LIMIT: '5'"); expect(Number(step.match(/timeout-minutes: (\d+)/)![1])).toBeLessThanOrEqual(20);
    const all = readFileSync('.github/workflows/final-docs-backfill.yml', 'utf8'); expect(all).toContain("THEMES_LIMIT: '100', RISKS_LIMIT: '0'"); expect(all).toMatch(/grep -q "exit 0" \/tmp\/themes\.log \|\| continue/);
  });
});
