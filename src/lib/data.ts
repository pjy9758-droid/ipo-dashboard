import { withTrackHints } from './track-hint';
import { isPolicyNews } from './policy-filter';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { IpoRecord, Meta, NewsItem, PressRelease, Disclosure } from './types';
import type { EugeneHolding } from './eugene';

// 빌드 시에만 쓰인다 (정적 내보내기). 저장소의 data/ 폴더를 읽는다
const read = <T,>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), 'data', f), 'utf-8')) as T;
export const loadRecords = (): IpoRecord[] => withTrackHints(read<IpoRecord[]>('ipo.json'), loadCompanyNews());
export const loadMeta = (): Meta => read<Meta>('meta.json');
/** 유진 물량. 첫 수집 전에는 파일이 없다 */
export const loadEugene = (): EugeneHolding[] =>
  existsSync(join(process.cwd(), 'data', 'eugene.json')) ? read<EugeneHolding[]>('eugene.json') : [];

export const loadNews = (): NewsItem[] =>
  existsSync(join(process.cwd(), 'data', 'news.json')) ? read<NewsItem[]>('news.json') : [];
/** 회사별 최근 기사 (레코드 id → 기사). 첫 수집 전에는 파일이 없다 */
export const loadCompanyNews = (): Record<string, NewsItem[]> =>
  existsSync(join(process.cwd(), 'data', 'company-news.json')) ? read<Record<string, NewsItem[]>>('company-news.json') : {};
/** 회사별 최근 DART 공시 (레코드 id → 공시). 첫 수집 전에는 파일이 없다 */
export const loadDisclosures = (): Record<string, Disclosure[]> =>
  existsSync(join(process.cwd(), 'data', 'disclosures.json')) ? read<Record<string, Disclosure[]>>('disclosures.json') : {};
/** 금융위·금감원·거래소 IPO 관련 보도. 첫 수집 전에는 파일이 없다 */
export const loadPress = (): PressRelease[] =>
  existsSync(join(process.cwd(), 'data', 'press.json')) ? read<PressRelease[]>('press.json') : [];
export const loadPolicyNews = (): NewsItem[] =>
  existsSync(join(process.cwd(), 'data', 'policy-news.json')) ? read<NewsItem[]>('policy-news.json').filter(x => isPolicyNews(x.title)) : [];
