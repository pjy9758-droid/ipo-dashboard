import Link from 'next/link';
import s from './sitenav.module.css';
import { NavScroll } from './NavScroll';
import { PrintButton } from './PrintButton';
import { SearchBox } from './SearchBox';
import { SlideLine } from './SlideLine';

type Page = 'home' | 'calendar' | 'subscriptions' | 'guide' | 'listings' | 'stats' | 'stats-pricing' | 'stats-after' | 'stats-review' | 'stats-sectors' | 'brokers' | 'league' | 'compete' | 'holdings' | 'overhang' | 'weekly' | 'queue' | 'deals' | 'risks' | 'estimates' | 'ask' | 'policy' | 'disclosures' | 'company';

/** 위 줄 묶음 7개와 (홈은 로고가 맡는다) 묶음 안의 탭 (묶음을 누르면 첫 탭으로 간다) */
export const GROUPS: { label: string; hl?: boolean; work?: boolean; tabs: { key: Page; href: string; label: string }[] }[] = [
  { label: '일정', tabs: [{ key: 'subscriptions', href: '/subscriptions/', label: '청약 한눈에 보기' }, { key: 'calendar', href: '/calendar/', label: '공모 캘린더' }, { key: 'weekly', href: '/weekly/', label: '주간 리포트' }, { key: 'overhang', href: '/overhang/', label: '오버행' }, { key: 'guide', href: '/guide/', label: '공모주 청약 안내' }] },
  { label: 'IPO 기업', tabs: [{ key: 'listings', href: '/listings/', label: '상장기업 리스트' }, { key: 'queue', href: '/queue/', label: '심사 대기 현황' }] },
  { label: '딜 분석', work: true, tabs: [{ key: 'deals', href: '/deals/', label: '유사 딜 찾기' }, { key: 'risks', href: '/deals/risks/', label: '투자위험 비교' }, { key: 'estimates', href: '/deals/estimates/', label: '추정 실적 검증' }] },
  { label: '주관사', work: true, tabs: [{ key: 'brokers', href: '/brokers/', label: '심사 청구 순위' }, { key: 'league', href: '/league/', label: '리그테이블' }, { key: 'compete', href: '/compete/', label: '업종별 강점' }, { key: 'holdings', href: '/holdings/', label: '보유 물량' }] },
  { label: '통계', tabs: [{ key: 'stats', href: '/stats/', label: '개요' }, { key: 'stats-review', href: '/stats/review/', label: '예비심사' }, { key: 'stats-pricing', href: '/stats/pricing/', label: '수요예측' }, { key: 'stats-sectors', href: '/stats/sectors/', label: '섹터·테마' }, { key: 'stats-after', href: '/stats/after/', label: '상장 후 성과' }] },
  { label: '공시·정책', tabs: [{ key: 'policy', href: '/policy/', label: '정책·규제' }, { key: 'disclosures', href: '/disclosures/', label: '공시 검색' }] },
  { label: 'AI에게 묻기', hl: true, tabs: [{ key: 'ask', href: '/ask/', label: 'AI에게 묻기' }] },
];

/** 'AI에게 묻기'에서 AI 두 글자만 빨간 음영 */
function AiName() {
  return <><span data-ai="">AI</span>에게 묻기</>;
}

export function SiteNav({ current }: { current: Page }) {
  const group = GROUPS.find(g => g.tabs.some(t => t.key === current));
  return (
    <>
      <nav className={s.nav}>
        <span className={s.brand}>
          <Link href="/" className={s.logo} data-no-press="" aria-label="ipoipoipo">ipo<b>ipo</b>ipo</Link>
        </span>
        <Link href="/ask/" className={`${s.aiMobile}${current === 'ask' ? ' ' + s.on : ''}`} data-testid="nav-ai-mobile"><AiName /></Link>
        <div className={s.links} data-testid="nav-top">
          {GROUPS.map(g => {
            const on = g === group;
            const single = g.tabs.length === 1;   // 홈처럼 페이지가 하나뿐인 묶음
            return (
              <div key={g.label} className={s.item}>
                <Link href={g.tabs[0].href} className={on ? s.on : ''} data-hl={g.hl ? '' : undefined} aria-current={on && single ? 'page' : undefined}>{g.hl ? <AiName /> : <span data-top-on={on ? '' : undefined}>{g.label}</span>}{g.work && <small className={s.work} data-testid="work-tag" aria-hidden="true">실무</small>}</Link>
                {/* 마우스를 올리면 하위 메뉴 미리보기 (PC만) */}
                {!single && (
                  <div className={s.drop} data-testid="nav-drop" aria-label={`${g.label} 하위 메뉴`}>
                    {g.tabs.map(t => <Link key={t.key} href={t.href} className={t.key === current ? s.dropOn : ''}>{t.label}</Link>)}
                  </div>
                )}
              </div>
            );
          })}
          <SlideLine memo="top" on="[data-top-on]" gap={5} />
        </div>
        <span className={s.searchDesk}><SearchBox /></span>
      </nav>
      {group && group.tabs.length > 1 && (
        <NavScroll className={s.tabs} testId="nav-sub">
          {group.tabs.map(t => <Link key={t.key} href={t.href} className={t.key === current ? s.tabOn : ''} aria-current={t.key === current ? 'page' : undefined}>{t.label}</Link>)}
          {group.work && <PrintButton />}
          <SlideLine memo={group.label} />
        </NavScroll>
      )}
    </>
  );
}
