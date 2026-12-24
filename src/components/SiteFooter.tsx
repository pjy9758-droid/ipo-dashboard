import { shortDates } from '@/lib/format';
import { AdminLink, InstallButton, ReportButton, VisitCount } from './FooterTools';
import s from './sitefooter.module.css';
import { ShibaWalker } from './ShibaWalker';

const kst = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** 모든 페이지 맨 아래 유의사항 */
export function SiteFooter({ updatedAt }: { updatedAt?: string }) {
  return (
    <footer className={s.foot}>
      <div className={s.inner}>
        <h2>유의사항</h2>
        <ul>
          <li><b>AI로 자동으로 모으고 공시 원문과 여러 차례 대조해 검증했습니다. 그래도 틀린 값이 있을 수 있으니 투자 전에 원문을 확인하십시오</b>:{' '}
            <a href="https://dart.fss.or.kr" target="_blank" rel="noreferrer">DART 전자공시</a>,{' '}
            <a href="https://kind.krx.co.kr" target="_blank" rel="noreferrer">KIND</a></li>
          <li>DART(금융감독원 전자공시), KIND(한국거래소 기업공시), KRX(한국거래소 정보데이터) 등 공개된 자료를 자동으로 모아 정리한 화면입니다.</li>
          <li>투자 판단을 돕기 위한 참고 자료이며 투자 권유가 아닙니다. 투자 결과에 대한 책임은 이용자에게 있습니다.</li>
          <li>수익률·평균·중간값·밴드 위치·확약 해제일 등은 이 사이트가 계산한 값이고, 추정이라고 적힌 값은 실제와 다를 수 있습니다.</li>
          <li>공시 표현이 회사마다 달라 일부 항목이 빠지거나 늦게 반영될 수 있습니다.</li>
          <li>이 사이트가 정리하고 계산한 자료와 화면을 무단으로 복제하거나 자동으로 수집해 다시 게시하는 것을 금합니다. DART, KIND, KRX의 공시 원문은 해당하지 않습니다.</li>
          <li>데이터 기준 {updatedAt ? `${shortDates(kst(updatedAt))} (KST)` : '수집 전'}, 평일 하루 4번(오전 7시, 낮 12시, 오후 4시, 오후 7시), 주말 2번(오전 7시, 오후 7시) 갱신합니다. <AdminLink /><VisitCount /></li>
        </ul>
        <div className={s.tools}><ReportButton /><InstallButton /></div>
      </div>
      <ShibaWalker />
    </footer>
  );
}
