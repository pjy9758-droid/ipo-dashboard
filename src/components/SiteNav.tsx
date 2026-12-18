import Link from 'next/link';
import s from './sitenav.module.css';
import { NavScroll } from './NavScroll';
import { SearchBox } from './SearchBox';

type Page = 'home' | 'calendar' | 'listings' | 'stats' | 'brokers' | 'league' | 'compete' | 'holdings' | 'overhang' | 'weekly' | 'queue' | 'deals' | 'policy' | 'disclosures' | 'company';

export function SiteNav({ current }: { current: Page }) {
  const broker = current === 'brokers' || current === 'league' || current === 'compete';
  return (
    <nav className={s.nav}>
      <span className={s.brand}>
        <Link href="/" className={s.logo}>IPO<b>.</b>현황</Link>
      </span>
      <NavScroll className={s.links}>
        <Link href="/" className={current === 'home' ? s.on : ''} aria-current={current === 'home' ? 'page' : undefined}>홈</Link>
        <Link href="/calendar/" className={current === 'calendar' ? s.on : ''} aria-current={current === 'calendar' ? 'page' : undefined}>공모 캘린더</Link>
        <Link href="/weekly/" className={current === 'weekly' ? s.on : ''} aria-current={current === 'weekly' ? 'page' : undefined}>주간 리포트</Link>
        <Link href="/overhang/" className={current === 'overhang' ? s.on : ''} aria-current={current === 'overhang' ? 'page' : undefined}>오버행</Link>
        <Link href="/listings/" className={current === 'listings' ? s.on : ''} aria-current={current === 'listings' ? 'page' : undefined}>상장 리스트</Link>
        <Link href="/queue/" className={current === 'queue' ? s.on : ''} aria-current={current === 'queue' ? 'page' : undefined}>심사 대기</Link>
        <Link href="/stats/" className={current === 'stats' ? s.on : ''} aria-current={current === 'stats' ? 'page' : undefined}>통계</Link>
        <Link href="/brokers/" className={broker ? s.on : ''} aria-current={broker ? 'page' : undefined}>주관사</Link>
        <Link href="/deals/" className={current === 'deals' ? s.on : ''} aria-current={current === 'deals' ? 'page' : undefined}>유사 딜</Link>
        <Link href="/holdings/" className={current === 'holdings' ? s.on : ''} aria-current={current === 'holdings' ? 'page' : undefined}>주관사 물량</Link>
        <Link href="/disclosures/" className={current === 'disclosures' ? s.on : ''} aria-current={current === 'disclosures' ? 'page' : undefined}>DART 공시</Link>
        <Link href="/policy/" className={current === 'policy' ? s.on : ''} aria-current={current === 'policy' ? 'page' : undefined}>정책·규제</Link>
      </NavScroll>
      <span className={s.searchDesk}><SearchBox /></span>
    </nav>
  );
}

/** 주관사 메뉴 안의 하위 탭 */
export function BrokerTabs({ current }: { current: 'brokers' | 'league' | 'compete' }) {
  const tab = (href: string, key: 'brokers' | 'league' | 'compete', label: string) => (
    <Link href={href} className={current === key ? s.tabOn : ''} aria-current={current === key ? 'page' : undefined}>{label}</Link>
  );
  return <div className={s.tabs}>{tab('/brokers/', 'brokers', '예비심사 동향')}{tab('/league/', 'league', '리그테이블')}{tab('/compete/', 'compete', '경쟁력')}</div>;
}
