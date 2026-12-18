import { describe, it, expect } from 'vitest';
import { rankNews } from '@/lib/news-rank';
import { rec } from '../helpers/record';

const n = (title: string, published: string, url = title) => ({ title, url, source: '한국경제', published: `${published}T01:00:00.000Z` });
const T = '2026-12-18';

describe('rankNews', () => {
  const big = rec({ id: 'big', name: '대형상장', dates: { listing: '2026-12-20' }, offer: { underwriters: ['NH투자증권'], amountKrw: 3000e8 } });
  const small = rec({ id: 'sm', name: '소형상장', dates: { listing: '2026-12-20' }, offer: { underwriters: ['NH투자증권'], amountKrw: 200e8 } });

  it('puts policy changes and big IPOs first, then everything else, each newest first', () => {
    const news = [
      n('소형상장 수요예측 흥행', '2026-12-18'),
      n('대형상장, 공모가 상단 확정', '2026-12-16'),
      n('공모주 시장 한파 계속', '2026-12-17'),
      n('몸값 5조 대어 상장 시동', '2026-12-15'),
    ];
    const policy = [n('금융위, IPO 주관사 책임 강화 제도 개선 추진', '2026-12-14')];
    const out = rankNews(news, policy, [big, small], T);
    expect(out.map(x => x.title)).toEqual([
      '대형상장, 공모가 상단 확정', '몸값 5조 대어 상장 시동', '금융위, IPO 주관사 책임 강화 제도 개선 추진',
      '소형상장 수요예측 흥행', '공모주 시장 한파 계속',
    ]);
    expect(out.map(x => x.tag)).toEqual(['대형', '대형', '정책', undefined, undefined]);
  });

  it('old priority news (over 7 days) no longer jumps the queue', () => {
    const out = rankNews([n('공모주 시장 한파', '2026-12-17')], [n('금감원, 증권신고서 심사 강화', '2026-12-01')], [], T);
    expect(out.map(x => x.title)).toEqual(['공모주 시장 한파', '금감원, 증권신고서 심사 강화']);
    expect(out[1].tag).toBe('정책');
  });

  it('drops the same story when it is in both lists', () => {
    const a = n('금융위, IPO 주관사 책임 강화 제도 개선 추진', '2026-12-14', 'u1');
    const out = rankNews([a], [{ ...a, url: 'u2' }], [], T);
    expect(out).toHaveLength(1);
  });
  it('does not call a record profit, a plain 몸값 story or a foreign IPO big', () => {
    const out = rankNews([
      n('비앤비코리아, 역대 최대 실적에 IPO 본격화', '2026-12-18'),
      n('피알지에스앤텍 몸값 변수는', '2026-12-17'),
      n('올해 美 IPO 역대최대 342조원', '2026-12-16'),
      n('내년 상장 시한 돌아오는 프리IPO 1.4조원', '2026-12-15'),
    ], [], [], T);
    expect(out.map(x => x.tag)).toEqual(['대형', undefined, undefined, undefined]);
    expect(out[0].title).toBe('내년 상장 시한 돌아오는 프리IPO 1.4조원');
  });
  it('policy stories count only when they are about offerings or listing review, not delisting or accounting', () => {
    const out = rankNews([n('상장폐지 피하려 매출 뻥튀기…금감원, 회계부정 4건 공개', '2026-12-17')],
      [n('금감원, 합병·상폐 증권신고서 83% 정정요구', '2026-12-16'), n('거래소, 상장폐지 무효 소송 제기돼', '2026-12-15'),
       n('금융위, IPO 수요예측 제도 개선 추진', '2026-12-14')], [], T);
    expect(out.map(x => x.title)).toEqual(['금융위, IPO 수요예측 제도 개선 추진', '상장폐지 피하려 매출 뻥튀기…금감원, 회계부정 4건 공개']);
    expect(out.map(x => x.tag)).toEqual(['정책', undefined]);
  });
});

