import type { IpoRecord } from './types';
import { fmtYMD } from './format';

export type Step = 'filing' | 'price' | 'demand' | 'sub' | 'list';
const NO_OFFER = ['relisting', 'transfer', 'spac_merger'];

/** 상장 전 회사에서 아직 없는 값이 언제 나오는지: ['수요예측 후 확정', '27.1.8']. 그날이 지났는데 값이 없으면 미확인.
    상장했거나, 심사·공모를 멈췄거나, 공모 없이 상장하는 회사는 undefined (줄표로 둔다) */
export function pending(r: IpoRecord, today: string): (step: Step) => string[] | undefined {
  const d = r.dates;
  const off = (d.listing != null && d.listing <= today) || r.reviewOutcome === 'withdrawn' || r.reviewOutcome === 'rejected' || r.offerWithdrawn || NO_OFFER.includes(r.listingType);
  const after = (text: string, day?: string) => (!day ? [text] : day >= today ? [text, fmtYMD(day)] : ['미확인']);
  return step => off ? undefined
    : step === 'filing' ? [d.registrationFiled ? '미확인' : '신고서 제출 후 공개']
    : step === 'price' ? after('수요예측 후 확정', d.demandForecastEnd)
    : step === 'demand' ? after('수요예측 후 공개', d.demandForecastEnd)
    : step === 'sub' ? after('청약 후 공개', d.subscriptionEnd)
    : after('상장 후 공개', d.listing);
}
