import { describe, expect, it } from 'vitest';
import { heroNews, markSeen } from '@/lib/hero-seen';
import type { IpoRecord } from '@/lib/types';

const co = (name: string, dates: object, x: object = {}) => ({ id: name, name, market: 'KOSDAQ', listingType: 'general', offer: {}, dates, ...x }) as unknown as IpoRecord;
const T = '2026-12-30';   // 수요일
describe('맨 위 이번 주·다음 주 숫자: 보는 사람이 아직 못 본 변화', () => {
  const base = [co('승인사', { reviewResult: '2026-12-29' }, { reviewOutcome: 'approved' }), co('월요사', { reviewResult: '2026-12-28' }, { reviewOutcome: 'approved' }), co('예측사', { demandForecastStart: '2027-01-05' }), co('먼일', { listing: '2027-01-14' })];
  it('처음 온 사람에게는 어제와 오늘 나온 결과만 새것이다', () => { expect(heroNews(base, T, null).fresh).toEqual(['승인|승인사|2026-12-29']); });
  it('다시 온 사람에게는 지난번에 없던 것이 새것이고, 확인하기 전까지 남는다', () => {
    const { known } = heroNews(base, T, null), more = [...base, co('새예측', { demandForecastStart: '2027-01-06' })];
    const b = heroNews(more, T, known); expect(b.fresh.sort()).toEqual(['수요예측|새예측|2027-01-06', '승인|승인사|2026-12-29'].sort());
    expect(heroNews(more, T, b.known).fresh).toHaveLength(2);
    expect(heroNews(more, T, markSeen(b.known, ['수요예측|새예측|2027-01-06'])).fresh).toEqual(['승인|승인사|2026-12-29']);
  });
  it('날짜가 옮겨진 것도 새것이다', () => { const { known } = heroNews(base, T, null); expect(heroNews([co('예측사', { demandForecastStart: '2027-01-07' })], T, known).fresh).toEqual(['수요예측|예측사|2027-01-07']); });
  it('주가 바뀌어 다음 주에 들어온 것뿐이면 새것이 아니다', () => { const { known } = heroNews(base, T, null); expect(heroNews(base, '2027-01-04', known).fresh).toEqual([]); });
  it('미승인과 철회, 청구도 센다', () => {
    const r = [co('가', { reviewResult: T }, { reviewOutcome: 'rejected' }), co('나', { reviewResult: T }, { reviewOutcome: 'withdrawn' }), co('다', { preReviewFiled: T })];
    expect(heroNews(r, T, null).fresh.sort()).toEqual([`미승인·철회|가|${T}`, `미승인·철회|나|${T}`, `신규 청구|다|${T}`].sort());
  });
});
