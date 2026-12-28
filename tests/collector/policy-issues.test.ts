import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyChanges, bodyOf, isMorning, unread, type Doc, type PolicyFile, type RawChange } from '../../collector/sources/policy-issues';
import { POLICY_ISSUES, mergePolicy } from '@/lib/policy-issues';

const T = '2026-12-28', none: PolicyFile = { seen: [], added: [], updates: {} };
const doc = (id: string, o: Partial<Doc> = {}): Doc => ({ id, date: T, label: `언론${id}`, official: false, title: '코스닥 맞춤형 심사 도입', url: `https://n/${id}`, text: '거래소는 반도체, 방산, 원전 기업에 맞춤형 심사 기준을 내년 3월부터 적용한다고 밝혔다. 심사 기간은 45일로 줄어든다.', ...o });
const add = (o: Partial<RawChange> = {}): RawChange => ({ action: 'add', issue: '', date: T, agency: '한국거래소', status: '시행 예정', title: '코스닥 맞춤형 심사', impact: '심사 준비 자료가 달라짐', targets: ['발행사'], points: [{ text: '심사 기간 45일로 단축', doc: '1', quote: '심사 기간은 45일로 줄어든다' }], ...o });
describe('정책·규제 자동 갱신 (사용자 요청, 2026-12-28)', () => {
  it('보도자료가 뒷받침하면 새 쟁점을 더한다', () => {
    const { file } = applyChanges(none, POLICY_ISSUES, [add()], [doc('1', { official: true, label: '금융위 보도자료', url: 'https://www.fsc.go.kr/no010101/90001' })], T);
    expect(file.added).toHaveLength(1); expect(file.added[0]).toMatchObject({ title: '코스닥 맞춤형 심사', press: ['90001'], auto: true, points: ['심사 기간 45일로 단축'] });
    const m = mergePolicy(POLICY_ISSUES, file); expect(m[0].title).toBe('코스닥 맞춤형 심사'); expect(m).toHaveLength(POLICY_ISSUES.length + 1);
  });
  it('언론 한 곳뿐이면 싣지 않고, 두 곳이면 싣는다', () => {
    expect(applyChanges(none, [], [add()], [doc('1')], T).file.added).toEqual([]);
    const two = add({ points: [...add().points, { text: '반도체 기업에 맞춤형 기준 적용', doc: '2', quote: '맞춤형 심사 기준을 내년 3월부터 적용한다고' }] }); expect(applyChanges(none, [], [two], [doc('1'), doc('2')], T).file.added[0].sources).toHaveLength(2);
  });
  it('원문에 없는 문장이나 숫자는 버린다', () => {
    const o = [doc('1', { official: true })];
    expect(applyChanges(none, [], [add({ points: [{ text: '심사 기간 45일로 단축', doc: '1', quote: '심사 기간은 절반으로 줄어들 전망이다' }] })], o, T).file.added).toEqual([]);
    expect(applyChanges(none, [], [add({ points: [{ text: '심사 기간 30일로 단축', doc: '1', quote: '심사 기간은 45일로 줄어든다' }] })], o, T).file.added).toEqual([]);
  });
  it('이미 실린 쟁점은 항목만 덧붙이고 손으로 적은 글은 그대로 둔다', () => {
    const b = POLICY_ISSUES[0], up = add({ action: 'update', issue: b.id, status: '시행' }), { file } = applyChanges(none, POLICY_ISSUES, [up, up], [doc('1')], T), m = mergePolicy(POLICY_ISSUES, file).find(x => x.id === b.id)!;
    expect(m.points).toEqual([...b.points, '심사 기간 45일로 단축']); expect(m.impact).toBe(b.impact); expect(m.sources.at(-1)!.url).toBe('https://n/1');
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
