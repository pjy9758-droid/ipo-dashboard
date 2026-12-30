/** 공모 철회: 철회신고서를 낸 날과 거기 적힌 제출사유(첫 문장). data/withdrawals.json, 새것부터 */
export interface Withdrawal { date: string; no: string; text: string }
export type WithdrawalFile = Record<string, Withdrawal[]>;

/** 상투적인 제출사유에서 핵심만. 모르는 문구는 원문 그대로 둔다: 짐작해서 바꾸지 않는다 */
export function withdrawWhy(text: string): { after?: string; why: string } {
  const t = text.replace(/\s/g, ''), has = (r: RegExp) => r.test(t);
  const why = has(/효력이불인정|효력불인정/) ? '상장예비심사 승인 효력이 인정되지 않음'
    : has(/공모가액을확정하지못/) ? '공모가를 확정하지 못함'
    : has(/가치를적[절정].{0,3}평가받기어려/) ? `${has(/불확실성/) ? '금융시장 불확실성으로 ' : ''}기업가치를 적절히 평가받기 어려움`
    : has(/시장여건.{0,6}공모일정/) ? '시장 여건과 공모 일정 고려'
    : has(/시장의?제반여건.{0,4}투자자보호/) ? '시장 여건과 투자자 보호 고려'
    : has(/투자자보호.{0,20}공모일정재검토/) ? '투자자 보호를 위해 공모 일정 재검토'
    : has(/투자자보호사항등을고려/) ? '투자자 보호 고려'
    : has(/공모일정등제반여건을고려/) ? '공모 일정 등 여건 고려' : text;
  return { ...(has(/수요예측을실시하였으나/) ? { after: '수요예측 뒤' } : {}), why };
}
