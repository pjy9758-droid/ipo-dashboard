/** KIND 상장법인목록 (전체 상장사의 업종·주요제품) 읽기 */
export interface ListedCorp { name: string; market: 'KOSPI' | 'KOSDAQ'; code: string; industry: string; products: string; listed: string }

export const CORP_LIST_URL = 'https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13';

/** KIND 엑셀(HTML)은 EUC-KR */
export const decodeKind = (b: ArrayBuffer | Uint8Array) => new TextDecoder('euc-kr').decode(b);

const MARKET: Record<string, ListedCorp['market']> = { 유가: 'KOSPI', 코스닥: 'KOSDAQ' };
const cells = (row: string) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());

/** 유가·코스닥 상장사만 (코넥스·스팩 제외) */
export function parseCorpList(html: string): ListedCorp[] {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => cells(m[1]));
  const head = rows[0] ?? [];
  const at = (k: string) => head.indexOf(k);
  const ix = { name: at('회사명'), market: at('시장구분'), code: at('종목코드'), industry: at('업종'), products: at('주요제품'), listed: at('상장일') };
  if (Object.values(ix).some(i => i < 0)) throw new Error('corp list layout changed');
  return rows.slice(1).flatMap(c => {
    const market = MARKET[c[ix.market]];
    const name = c[ix.name];
    if (!market || !name || /스팩|기업인수목적/.test(name)) return [];
    return [{ name, market, code: c[ix.code], industry: c[ix.industry], products: c[ix.products], listed: c[ix.listed] }];
  });
}
