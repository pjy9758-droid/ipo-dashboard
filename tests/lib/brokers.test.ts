import { describe, it, expect } from 'vitest';
import { brokerShort, brokerTable } from '@/lib/brokers';
import { rec } from '../helpers/record';
import type { IpoRecord } from '@/lib/types';

describe('brokerShort', () => {
  it.each([
    ['엔에이치투자증권(주)', 'NH'], ['미래에셋증권 주식회사', '미래'], ['케이비투자증권(주)', 'KB'], ['KB증권(주)', 'KB'],
    ['한국투자증권(주)', '한투'], ['신한투자증권 주식회사', '신한'], ['신한금융투자(주)', '신한'], ['하나증권주식회사', '하나'],
    ['하나금융투자(주)', '하나'], ['IBK투자증권(주)', 'IBK'], ['DB증권주식회사', 'DB'], ['디비금융투자(주)', 'DB'],
    ['유진투자증권(주)', '유진'], ['(주)비엔케이투자증권', '비엔케이'], ['iM증권', 'iM'], ['주식회사 상상인증권', '상상인'], ['주식회사 우리투자증권', '우리'],
  ])('%s → %s', (raw, short) => expect(brokerShort(raw)).toBe(short));
});

const pr = (filed: string, sponsors: string[], result: string, type = '신규상장', listingType: IpoRecord['listingType'] = 'general') =>
  rec({ id: `${filed}-${sponsors.join()}-${result}`, listingType, dates: { preReviewFiled: filed }, preReview: { sponsors, result, type } });

describe('brokerTable', () => {
  const rs = [
    pr('2025-02-01', ['미래에셋증권 주식회사'], '심사 승인'),
    pr('2025-03-01', ['미래에셋증권 주식회사'], '상장 승인'),
    pr('2025-04-01', ['미래에셋증권 주식회사'], '공모 철회'),          // 공모철회는 승인
    pr('2025-05-01', ['미래에셋증권 주식회사'], '심사 철회'),
    pr('2025-06-01', ['미래에셋증권 주식회사', '유진투자증권(주)'], '심사 미승인'),   // 공동주관 각각
    pr('2025-07-01', ['유진투자증권(주)'], '청구서 접수'),            // 대기
    pr('2025-08-01', ['유진투자증권(주)'], '심사 승인', '스팩 소멸합병', 'spac_merger'),   // 스팩합병 포함
    pr('2025-08-02', ['유진투자증권(주)'], '심사 승인', '신규상장', 'spac'),     // 스팩 신규상장 제외
    pr('2025-08-03', ['유진투자증권(주)'], '심사 승인', '재상장'),               // 재상장 제외
    pr('2025-08-04', ['유진투자증권(주)'], '심사 승인', '이전상장', 'transfer'), // 이전상장 제외
    pr('2026-01-05', ['유진투자증권(주)'], '청구서 접수'),
  ];
  const t = brokerTable(rs, 2025);
  const row = (b: string) => t.rows.find(r => r.broker === b)!;

  it('counts by outcome for the year of filing', () => {
    expect(row('미래')).toMatchObject({ filed: 5, approved: 3, rejected: 1, withdrawn: 1, pending: 0 });
    expect(row('유진')).toMatchObject({ filed: 3, approved: 1, rejected: 1, withdrawn: 0, pending: 1 });
  });
  it('approval rate excludes pending', () => {
    expect(row('미래').approvalRate).toBeCloseTo(3 / 5);
    expect(row('유진').approvalRate).toBeCloseTo(1 / 2);
  });
  it('rate is null when everything is pending', () =>
    expect(brokerTable(rs, 2026).rows.find(r => r.broker === '유진')!.approvalRate).toBeNull());
  it('ranks with ties (공동)', () => {
    const tie = brokerTable([pr('2025-01-01', ['미래에셋증권 주식회사'], '심사 승인'), pr('2025-01-02', ['유진투자증권(주)'], '심사 승인'),
      pr('2025-01-03', ['대신증권(주)'], '심사 승인'), pr('2025-01-04', ['대신증권(주)'], '심사 승인')], 2025);
    expect(tie.rows.find(r => r.broker === '유진')!.filedRank).toEqual({ rank: 2, tied: true });
    expect(tie.rows.find(r => r.broker === '대신')!.filedRank).toEqual({ rank: 1, tied: false });
  });
  it('lists approved company names per broker', () => {
    const named = brokerTable([rec({ name: '가나다', dates: { preReviewFiled: '2025-01-01' }, preReview: { sponsors: ['유진투자증권(주)'], result: '심사 승인', type: '신규상장' } })], 2025);
    expect(named.rows.find(r => r.broker === '유진')!.approvedNames).toEqual(['가나다']);
  });
});
