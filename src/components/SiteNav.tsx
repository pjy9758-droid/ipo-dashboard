import Link from 'next/link';
import s from './sitenav.module.css';

type Page = 'home' | 'calendar' | 'listings' | 'stats' | 'brokers' | 'league' | 'eugene' | 'policy' | 'disclosures' | 'company';

export function SiteNav({ current }: { current: Page }) {
  const broker = current === 'brokers' || current === 'league';
  return (
    <nav className={s.nav}>
      <span className={s.brand}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 정적 내보내기, 작은 고정 이미지 */}
        <img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/eugene-symbol.png`} alt="유진투자증권" width={22} height={22} className={s.eugene} />
        <Link href="/" className={s.logo}>IPO<b>.</b>현황</Link>
      </span>
      <Link href="/" className={current === 'home' ? s.on : ''}>홈</Link>
      <Link href="/calendar/" className={current === 'calendar' ? s.on : ''}>공모 캘린더</Link>
      <Link href="/listings/" className={current === 'listings' ? s.on : ''}>상장 리스트</Link>
      <Link href="/stats/" className={current === 'stats' ? s.on : ''}>통계</Link>
      <Link href="/brokers/" className={broker ? s.on : ''}>주관사</Link>
      <Link href="/eugene/" className={current === 'eugene' ? s.on : ''}>유진 물량</Link>
      <Link href="/disclosures/" className={current === 'disclosures' ? s.on : ''}>DART 공시</Link>
      <Link href="/policy/" className={current === 'policy' ? s.on : ''}>정책·규제</Link>
    </nav>
  );
}

/** 주관사 메뉴 안의 하위 탭 */
export function BrokerTabs({ current }: { current: 'brokers' | 'league' }) {
  const tab = (href: string, key: 'brokers' | 'league', label: string) => (
    <Link href={href} className={current === key ? s.tabOn : ''} aria-current={current === key ? 'page' : undefined}>{label}</Link>
  );
  return <div className={s.tabs}>{tab('/brokers/', 'brokers', '예비심사 동향')}{tab('/league/', 'league', '리그테이블')}</div>;
}
