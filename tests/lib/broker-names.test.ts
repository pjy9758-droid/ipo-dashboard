import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { brokerShort, brokersByName } from '@/lib/brokers';
import { loadRecords } from '@/lib/data';

describe('이름이 바뀐 증권사는 지금 회사로 묶는다 (사용자 요청, 2026-12-30)', () => {
  it.each([
    ['미래', ['대우증권(주)', '미래에셋대우㈜', '미래에셋증권']], ['현대차', ['HMC투자증권', '현대차투자증권', '현대차증권주식회사']], ['iM', ['하이투자증권', '아이엠증권', 'iM증권']],
    ['LS', ['이베스트투자증권㈜', '엘에스증권 주식회사', 'LS증권']], ['다올', ['KTB투자증권', '다올투자증권 주식회사']], ['메리츠', ['메리츠종금증권', '메리츠증권 주식회사']],
    ['상상인', ['골든브릿지증권', '주식회사 상상인증권']], ['케이프', ['엘아이지투자증권', 'LIG투자증권', '케이프투자증권주식회사']],
  ])('%s', (short, names) => { for (const n of names) expect(brokerShort(n), n).toBe(short); });
  it('이름이 비슷한 다른 회사는 섞이지 않는다', () => { expect(['KB증권', 'SK증권', 'IBK투자증권', '한국투자증권', '맥쿼리증권', '우리투자증권'].map(brokerShort)).toEqual(['KB', 'SK', 'IBK', '한투', '맥쿼리', '우리']); });
  it('옛 이름으로 찾아도 지금 회사가 나온다', () => { for (const [q, b] of [['대우증권', '미래'], ['하이투자', 'iM'], ['이베스트', 'LS'], ['HMC투자', '현대차'], ['KTB투자', '다올']]) expect(brokersByName(q), q).toEqual([b]); });
  it.skipIf(process.env.SKIP_DATA_CHECK)('묶어도 한 공모에 같은 회사가 두 번 들지 않는다', () => { expect(loadRecords().filter(r => { const s = (r.offer.syndicate ?? []).map(m => brokerShort(m.name)); return new Set(s).size !== s.length; }).map(r => r.name)).toEqual([]); });
  it('두 순위 화면에 옛 이름을 지금 회사로 합쳤다고 적는다', () => { for (const f of ['LeagueBoard', 'BrokerBoard']) expect(readFileSync(`src/components/${f}.tsx`, 'utf8')).toContain('옛 이름은 지금 회사로 합산'); });
});
