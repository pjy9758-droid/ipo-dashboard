import Link from 'next/link';
import { SiteNav } from '@/components/SiteNav';
import s from '@/components/notfound.module.css';

export const metadata = { title: '없는 주소입니다 | ipoipoipo' };

/** 주소를 잘못 쳤거나 없어진 페이지. 검색창은 위 메뉴에 있다 */
export default function NotFound() {
  return (
    <>
      <SiteNav current="company" />
      <main className={s.wrap}>
        <h1>없는 주소입니다</h1>
        <p>주소가 바뀌었거나 잘못 입력되었습니다. 회사를 찾는다면 위 검색창에 이름을 입력하십시오.</p>
        <nav className={s.links} aria-label="바로 갈 곳" data-testid="nf-links">
          <Link href="/">홈</Link><Link href="/subscriptions/">청약 한눈에 보기</Link><Link href="/listings/">상장기업 리스트</Link>
        </nav>
      </main>
    </>
  );
}
