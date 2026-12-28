// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Dashboard } from '@/components/Dashboard';
import { StatsBoard, type StatsView } from '@/components/StatsBoard';
import { loadRecords, loadMeta, loadThemes, loadFloat, loadIndex, loadIndustry, loadLongPrices } from '@/lib/data';
import { dayOneFloat } from '@/lib/float';
import { homeRecords, statsRecords, pickIds } from '@/lib/page-records';
import { addDays, toKstDate } from '@/lib/dates';

/** 실제 자료로 그린 화면이, 줄여 보낸 기록으로 그린 화면과 글자·링크까지 같아야 한다.
 *  화면이 새 항목을 읽게 고쳤는데 여기서 틀리면, src/lib/page-records.ts에 그 항목을 더한다 */
const all = loadRecords(), day = toKstDate(loadMeta().updatedAt!);
const snap = (el: ReactElement, act: () => string[]) => { sessionStorage.clear(); history.replaceState(null, '', '/'); const { container } = render(el); const out = [container.innerHTML, ...act().map(x => x)]; cleanup(); return out; };
const html = () => document.body.innerHTML;
const click = (name: string | RegExp) => { const b = screen.queryAllByRole('button', { name }); b.forEach(x => { if (x.isConnected) fireEvent.click(x); }); };
const same = (a: string[], b: string[], what: string) => { expect(b.length, what).toBe(a.length); a.forEach((x, i) => { if (x !== b[i]) { let k = 0; while (x[k] === b[i][k]) k++; expect(b[i].slice(Math.max(0, k - 120), k + 120), `${what} ${i}번째 화면`).toBe(x.slice(Math.max(0, k - 120), k + 120)); } }); };
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('메인: 줄여 보낸 기록', () => {
  const floats = Object.fromEntries(all.filter(r => loadFloatOf(r.id)).map(r => [r.id, dayOneFloat(loadFloatOf(r.id)!, r.dates.listing)]));
  const walk = () => { const out: string[] = [];
    for (const t of screen.getAllByRole('tab')) { fireEvent.click(t); click(/더 ?보기/); out.push(html()); }
    for (const [box, pick] of [[/^시장/, '코스피'], [/^유형/, '일반'], [/^유형/, '스팩']] as const) { click(box); click(pick); out.push(html()); }
    return out; };
  it.each([0, 1, 9])('looks the same on the day of the data and %i days on, in every tab and with filters', n => {
    const today = addDays(day, n); vi.useFakeTimers({ now: new Date(`${today}T12:00:00+09:00`), toFake: ['Date'] });
    const slim = homeRecords(all, day), th = loadThemes();
    const page = (rs: typeof all, t: typeof th) => snap(<Dashboard records={rs} meta={loadMeta()} today={day} themes={t} floats={floats} />, walk);
    same(page(all, th), page(slim, pickIds(th, slim)), '메인');
  }, 60_000);
  it.each(['2027-01-04', '2027-04-02'])('looks the same when built on %s (연초에는 작년 회사가 이어진다)', built => {
    vi.useFakeTimers({ now: new Date(`${built}T12:00:00+09:00`), toFake: ['Date'] });
    const slim = homeRecords(all, built), th = loadThemes();
    const page = (rs: typeof all, t: typeof th) => snap(<Dashboard records={rs} meta={loadMeta()} today={built} themes={t} floats={floats} />, walk);
    same(page(all, th), page(slim, pickIds(th, slim)), built);
  }, 60_000);
  it('is a fraction of the whole', () => { const size = (x: unknown) => JSON.stringify(x).length; expect(size(homeRecords(all, day))).toBeLessThan(size(all) * 0.35); });
});

describe('통계: 줄여 보낸 기록', () => {
  it.each(['overview', 'pricing', 'after', 'review', 'sectors'] as StatsView[])('%s looks the same, whatever is pressed', view => {
    const walk = () => { const out: string[] = [];
      for (const n of ['분기별', '월별', '테마별', '섹터별']) { click(n); out.push(html()); }
      screen.queryAllByTestId('sector-row').forEach(x => fireEvent.click(x)); out.push(html());
      // 하나씩 펼쳐 목록까지 견준다 (모두 누르면 도로 닫혀 이름이 빠진 것을 놓친다)
      for (const x of screen.queryAllByRole('button').filter(b => b.getAttribute('aria-expanded') === 'false' && !(b as HTMLButtonElement).disabled).slice(-6)) if (x.isConnected) { fireEvent.click(x); out.push(html()); }
      for (const b of screen.queryAllByRole('button').filter(x => !x.closest('[data-testid="stats-types"]'))) if (b.isConnected) fireEvent.click(b); out.push(html());
      for (const n of ['리츠', '스팩합병', '재상장']) { click(n); out.push(html()); }
      return out; };
    const page = (rs: typeof all) => snap(<StatsBoard records={rs} today={day} asOf={day} view={view} index={loadIndex()} industry={loadIndustry()} themes={loadThemes()} long={loadLongPrices()} />, walk);
    same(page(all), page(statsRecords(all, view)), view);
  }, 60_000);
  it('every stats tab sends each company once, and only what that tab reads', () => {
    for (const p of ['', 'pricing/', 'after/', 'review/', 'sectors/']) { const x = readFileSync(`src/app/stats/${p}page.tsx`, 'utf-8'); expect(x).toMatch(/records=\{statsRecords\(loadRecords\(\), '/); expect(x).not.toContain('allRecords'); if (!['sectors/', 'after/'].includes(p)) expect(x).not.toContain('loadThemes'); if (p === 'after/') expect(x).toContain('themes={pickIds(loadThemes(), '); if (p !== 'after/') expect(x).not.toContain('loadLongPrices'); }
    expect(readFileSync('src/app/page.tsx', 'utf-8')).toContain('homeRecords(');
  });
});
let fl: ReturnType<typeof loadFloat> | undefined;
function loadFloatOf(id: string) { return (fl ??= loadFloat())[id]; }
