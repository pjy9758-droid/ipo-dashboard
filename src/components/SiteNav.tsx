import Link from 'next/link';
import s from './sitenav.module.css';
import { NavScroll } from './NavScroll';
import { SearchBox } from './SearchBox';

type Page = 'home' | 'calendar' | 'listings' | 'stats' | 'stats-pricing' | 'stats-after' | 'stats-review' | 'stats-sectors' | 'brokers' | 'league' | 'compete' | 'holdings' | 'overhang' | 'weekly' | 'queue' | 'deals' | 'risks' | 'estimates' | 'ask' | 'policy' | 'disclosures' | 'company';

/** 위 줄 묶음 8개와 묶음 안의 탭 (묶음을 누르면 첫 탭으로 간다) */
const GROUPS: { label: string; hl?: boolean; tabs: { key: Page; href: string; label: string }[] }[] = [
  { label: '홈', tabs: [{ key: 'home', href: '/', label: '홈' }] },
  { label: '일정', tabs: [{ key: 'calendar', href: '/calendar/', label: '공모 캘린더' }, { key: 'weekly', href: '/weekly/', label: '주간 리포트' }, { key: 'overhang', href: '/overhang/', label: '오버행' }] },
  { label: 'IPO 기업', tabs: [{ key: 'listings', href: '/listings/', label: '상장 리스트' }, { key: 'queue', href: '/queue/', label: '심사 경과' }] },
  { label: '통계', tabs: [{ key: 'stats', href: '/stats/', label: '개요' }, { key: 'stats-review', href: '/stats/review/', label: '예비심사' }, { key: 'stats-pricing', href: '/stats/pricing/', label: '수요예측' }, { key: 'stats-after', href: '/stats/after/', label: '상장 후 성과' }, { key: 'stats-sectors', href: '/stats/sectors/', label: '섹터·테마' }] },
  { label: '주관사', tabs: [{ key: 'brokers', href: '/brokers/', label: '예비심사 순위' }, { key: 'league', href: '/league/', label: '리그테이블' }, { key: 'compete', href: '/compete/', label: '경쟁력' }, { key: 'holdings', href: '/holdings/', label: '주관사 물량' }] },
  { label: '딜 분석', tabs: [{ key: 'deals', href: '/deals/', label: '딜 비교' }, { key: 'risks', href: '/deals/risks/', label: '위험요소' }, { key: 'estimates', href: '/deals/estimates/', label: '추정 vs 실제' }] },
  { label: '공시·정책', tabs: [{ key: 'policy', href: '/policy/', label: '정책·규제' }, { key: 'disclosures', href: '/disclosures/', label: 'DART 공시' }] },
  { label: '신고서 Q&A', hl: true, tabs: [{ key: 'ask', href: '/ask/', label: '신고서 Q&A' }] },
];

export function SiteNav({ current }: { current: Page }) {
  const group = GROUPS.find(g => g.tabs.some(t => t.key === current));
  return (
    <>
      <nav className={s.nav}>
        <span className={s.brand}>
          <Link href="/" className={s.logo} aria-label="ipoipoipo">ipo<b>ipo</b>ipo</Link>
        </span>
        <div className={s.links} data-testid="nav-top">
          {GROUPS.map(g => {
            const on = g === group;
            const single = g.tabs.length === 1;   // 홈처럼 페이지가 하나뿐인 묶음
            return <Link key={g.label} href={g.tabs[0].href} className={on ? s.on : ''} data-hl={g.hl ? '' : undefined} aria-current={on && single ? 'page' : undefined}>{g.label}</Link>;
          })}
        </div>
        <span className={s.searchDesk}><SearchBox /></span>
      </nav>
      {group && group.tabs.length > 1 && (
        <NavScroll className={s.tabs} testId="nav-sub">
          {group.tabs.map(t => <Link key={t.key} href={t.href} className={t.key === current ? s.tabOn : ''} aria-current={t.key === current ? 'page' : undefined}>{t.label}</Link>)}
        </NavScroll>
      )}
    </>
  );
}
