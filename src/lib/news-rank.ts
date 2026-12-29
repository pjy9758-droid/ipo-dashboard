import type { IpoRecord, NewsItem } from './types';
import { isPolicyNews } from './policy-filter';
import { sameStory } from './same-story';
import { addDays } from './dates';

export type RankedNews = NewsItem & { tag?: '정책' | '대형' };

/** 큰 딜을 가리키는 말: 대어, 조 단위 금액 ('역대 최대 실적'이나 몸값이란 말만으로는 대형이 아님) */
const BIG_WORDS = /대어|\d(\.\d+)?\s?조\s?원?|조원대|조\s?단위/;
/** 홈 뉴스의 '정책'은 공모·상장 심사에 관한 것만 (상장폐지·회계 감리 기사는 뺌) */
const OFFERING = /IPO|공모|기업공개|증권신고서|수요예측|코너스톤|청약|주관사|기술특례|예비심사|상장\s*(심사|예비|요건|주선|제도)|신규\s*상장|중복상장|분할상장|스팩/;
const AWAY = /상장폐지|상폐|퇴출|감리|회계부정|분식|불공정거래|주가조작/;
const aboutOffering = (title: string) => OFFERING.test(title) && !AWAY.test(title);
/** 해외 상장 기사는 대형으로 치지 않음 */
const FOREIGN = /美|미국|나스닥|뉴욕|홍콩|日|일본|中|중국|유럽|런던/;
/** 공모금액 1,000억 이상이면 대형 */
const BIG_AMOUNT = 1000e8;

/** IPO 뉴스 순서: 최근 7일 안의 정책 변동·대형 IPO 기사가 먼저, 나머지는 최신순. 정책 기사 목록도 함께 섞고 같은 기사는 하나만 */
export function rankNews(news: NewsItem[], policy: NewsItem[], records: IpoRecord[], today: string): RankedNews[] {
  const recent = addDays(today, -7);
  const bigNames = records
    .filter(r => (r.offer.amountKrw ?? 0) >= BIG_AMOUNT && (!r.dates.listing || r.dates.listing >= addDays(today, -180)))
    .map(r => r.name.replace(/\(주\)|㈜|\s/g, ''))
    .filter(x => x.length >= 2);
  const all: NewsItem[] = [];
  for (const x of [...news, ...policy.filter(p => aboutOffering(p.title))]) if (!all.some(k => k.url === x.url || sameStory(k.title, x.title))) all.push(x);
  const tagged: RankedNews[] = all.map(x => {
    const t = x.title.replace(/\s/g, '');
    const tag = isPolicyNews(x.title) && aboutOffering(x.title) ? '정책' as const : !FOREIGN.test(x.title) && (BIG_WORDS.test(x.title) || bigNames.some(nm => t.includes(nm))) ? '대형' as const : undefined;
    return tag ? { ...x, tag } : { ...x };
  });
  const first = (x: RankedNews) => (x.tag && x.published.slice(0, 10) >= recent ? 0 : 1);
  return tagged.sort((a, b) => first(a) - first(b) || b.published.localeCompare(a.published, 'ko'));
}
