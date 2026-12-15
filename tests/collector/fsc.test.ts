import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseFscPress, recentOnly } from '../../collector/sources/fsc';
import { isIpoTopic } from '../../src/lib/policy-filter';

const html = readFileSync('tests/fixtures/fsc/press-search.html', 'utf-8');

describe('parseFscPress', () => {
  const items = parseFscPress(html);
  it('reads title, link, date and attachments', () => {
    const x = items.find(i => i.title.startsWith('공모주 상장 후 과도한 단기매도'))!;
    expect(x.org).toBe('금융위');
    expect(x.url).toMatch(/^https:\/\/www\.fsc\.go\.kr\/no010101\/\d+$/);
    expect(x.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(x.files.length).toBeGreaterThan(0);
    expect(x.files[0].url).toMatch(/^https:\/\/www\.fsc\.go\.kr\/comm\/getFile\?srvcId=BBSTY1&upperNo=\d+&fileTy=ATTACH&fileNo=\d+$/);
    expect(x.files.map(f => f.name).join(' ')).toMatch(/\.(pdf|hwpx?)$/m);
  });
  it('reads every row on the page', () => expect(items.length).toBe(10));
  it('throws on an unexpected page', () => expect(() => parseFscPress('<html>x</html>')).toThrow('fsc layout changed'));
});

describe('recentOnly', () => {
  it('keeps the last 3 years', () =>
    expect(recentOnly([{ date: '2026-03-05' }, { date: '2023-12-14' }, { date: '1999-08-28' }] as never, '2026-12-15').map((x: { date: string }) => x.date)).toEqual(['2026-03-05']));
});

describe('isIpoTopic', () => {
  it('keeps IPO press releases', () => {
    expect(isIpoTopic('공모주 상장 후 과도한 단기매도(가격급락) 개선을 위한 코너스톤투자자 제도 도입')).toBe(true);
    expect(isIpoTopic('상장폐지 개혁방안 시행을 위한 한국거래소 상장규정 개정 승인')).toBe(true);
    expect(isIpoTopic('중복상장 제도개선 방안이 시행됩니다')).toBe(true);
  });
  it('drops listed-company topics that are not about going public', () => {
    expect(isIpoTopic('상장기업의 자기주식 1일 취득한도 확대를 3개월간 시행합니다')).toBe(false);
    expect(isIpoTopic('코스피 상장사 ETF 신규 상장')).toBe(false);
    expect(isIpoTopic('「보이스피싱 정책·홍보 아이디어 공모전」 수상작 발표')).toBe(false);
    expect(isIpoTopic('｢공모펀드 경쟁력 제고｣를 위한 자본시장법 시행령 개정안 입법예고')).toBe(false);
    expect(isIpoTopic('국민성장펀드 운용사 공모를 시작')).toBe(false);
    expect(isIpoTopic('지속가능성 공시, 코스피 상장사부터 시작합니다')).toBe(false);
    expect(isIpoTopic('기업공개(IPO) 공모주 청약시 중복배정이 제한됩니다')).toBe(true);
  });
});
