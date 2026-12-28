import { describe, it, expect } from 'vitest';
import { brokerShort, brokerTable } from '@/lib/brokers';
import { rec } from '../helpers/record';
import type { IpoRecord } from '@/lib/types';

describe('brokerShort', () => {
  it.each([
    ['엔에이치투자증권(주)', 'NH'], ['미래에셋증권 주식회사', '미래'], ['케이비투자증권(주)', 'KB'], ['KB증권(주)', 'KB'],
    ['한국투자증권(주)', '한투'], ['신한투자증권 주식회사', '신한'], ['신한금융투자(주)', '신한'], ['하나증권주식회사', '하나'],
    ['하나금융투자(주)', '하나'], ['IBK투자증권(주)', 'IBK'], ['DB증권주식회사', 'DB'], ['디비금융투자(주)', 'DB'],
    ['유진투자증권(주)', '유진'], ['(주)비엔케이투자증권', 'BNK'], ['유비에스증권리미티드 서울지점', 'UBS'], ['씨티그룹글로벌마켓증권', '씨티'], ['제이피모간증권회사', 'JP모간'], ['크레디트스위스증권', 'CS'], ['모간스탠리인터내셔날증권', '모간스탠리'], ['골드만삭스증권', '골드만삭스'], ['iM증권', 'iM'], ['주식회사 상상인증권', '상상인'], ['주식회사 우리투자증권', '우리'], ['메릴린치인터내셔날엘엘씨증권 서울지점', '메릴린치'], ['메릴린치증권 서울지점', '메릴린치'],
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
});

describe('brokerTable companies', () => {
  it('each row lists its companies with their result bucket, newest filing first', () => {
    const a = { ...pr('2025-02-01', ['유진투자증권(주)'], '심사 승인'), name: '가나' };
    const b = { ...pr('2025-05-01', ['유진투자증권(주)', '엔에이치투자증권(주)'], '심사철회'), name: '다라' };
    const row = brokerTable([a, b], 2025).rows.find(r => r.broker === '유진')!;
    expect(row.companies.map(c => [c.name, c.bucket])).toEqual([['다라', 'withdrawn'], ['가나', 'approved']]);
    expect(row.companies[0].id).toBe(b.id);
    expect(brokerTable([a, b], 2025).rows.find(r => r.broker === 'NH')!.companies.map(c => c.name)).toEqual(['다라']);
  });
});

describe('brokerTable company track', () => {
  it('each listed company carries its track label', () => {
    const a = { ...pr('2025-02-01', ['유진투자증권(주)'], '심사 승인'), name: '가나', track: 'tech' as const };
    expect(brokerTable([a], 2025).rows[0].companies[0].track).toBe('기술특례');
  });
});

describe('brokerTable company market', () => {
  it('each listed company carries its market label', () => {
    const r = { ...pr('2026-03-01', ['NH투자증권'], '심사 승인'), market: 'KOSPI' as const };
    expect(brokerTable([r], 2026).rows[0].companies[0].market).toBe('코스피');
  });
});

import { sortBrokerNames } from '@/lib/brokers';
describe('sortBrokerNames (주관사 고르기 순서)', () => {
  it('puts Hangul names in 가나다 order first and English names after', () => {
    expect(sortBrokerNames(['NH', '한투', 'KB', '대신', '미래', 'IBK'])).toEqual(['대신', '미래', '한투', 'IBK', 'KB', 'NH']);
  });
});
