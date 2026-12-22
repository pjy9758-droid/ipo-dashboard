import { GROUPS } from '@/components/SiteNav';

export interface PageRow { name: string; group: string; path: string; views: number; share: number }

const norm = (p: string) => (p.endsWith('/') ? p : `${p}/`);
const NAMES = new Map<string, { name: string; group: string }>([
  ['/', { name: '홈', group: '' }],
  ...GROUPS.flatMap(g => g.tabs.map(t => [t.href, { name: t.label, group: g.label === t.label ? '' : g.label }] as const)),
]);

/** 방문 통계의 경로를 메뉴 이름으로 바꾸고, 회사 상세 페이지는 한 줄로 묶는다. 조회 많은 순, 전체 대비 비율 */
export function pageRows(pages: { path: string; views: number }[]): PageRow[] {
  const acc = new Map<string, PageRow>();
  for (const p of pages) {
    const path = norm(p.path);
    const key = path.startsWith('/company/') ? '/company/' : path;
    const known = key === '/company/' ? { name: '회사 상세', group: '' } : NAMES.get(key);
    const row = acc.get(key) ?? { name: known?.name ?? p.path, group: known?.group ?? '', path: key, views: 0, share: 0 };
    row.views += p.views;
    acc.set(key, row);
  }
  const total = pages.reduce((s, p) => s + p.views, 0) || 1;
  return [...acc.values()].map(r => ({ ...r, share: r.views / total })).sort((a, b) => b.views - a.views);
}
