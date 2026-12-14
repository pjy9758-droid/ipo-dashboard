import Link from 'next/link';
import s from './sitenav.module.css';

export function SiteNav({ current }: { current: 'home' | 'brokers' | 'company' }) {
  return (
    <nav className={s.nav}>
      <Link href="/" className={s.logo}>IPO<b>.</b>현황</Link>
      <Link href="/" className={current === 'home' ? s.on : ''}>홈</Link>
      <Link href="/brokers/" className={current === 'brokers' ? s.on : ''}>주관사 동향</Link>
    </nav>
  );
}
