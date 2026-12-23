/** 주요 사건: [연월, 내용] 오래된 순 */
export type HistoryEvent = [string, string];

const MAJOR = /설립|공장|사옥|준공|인수|합병|분할|자회사|투자\s?유치|시리즈\s?[A-F]|Series|상호\s?(를\s?)?변경|사명\s?(을\s?)?변경|최초|품목\s?허가|판매\s?허가|승인|출시|양산|상용화|수출의\s?탑|기술\s?(이전|수출)|공급\s?계약|코넥스/i;
/** 인증, 수상, 임원, 주식 발행처럼 자주 있는 일과 절차 */
const MINOR = /연구소|수상|표창|인증|선정|지정|특허|평가|전환사채|신주인수|인수권|주식매수|주주총회|경영진|대표이사|이사\s|감사\s|취임|사임|예비\s?심사|심사\s?청구|우리사주|액면|주식\s?(분할|병합)|무상증자|협약|MOU|조합|지점|사무소|과제|협회/i;
const SKIP = /^[가-하]\.\s.{0,30}(소재지|경영진|최대주주|상호|화의|업종|합병\s?등)/;
const DATE = /^(?:(?:19|20)\d\d)\s*[년.\-/]\s*(\d{1,2})(?:\s*(?:[월.\-/]\s*(?:\d{1,2}\s*[일.]?)?)?)?$/, YEAR = /^((?:19|20)\d\d)\s*년?$/, MONTH = /^(\d{1,2})\s*월?$/;

function events(part: string): HistoryEvent[] {
  let year = '', date = '';
  const out: HistoryEvent[] = [];
  for (const line of part.split('\n')) {
    const cells = line.split('\t').map(c => c.trim()).filter(Boolean);
    if (!cells.length || !line.includes('\t')) continue;
    if (DATE.test(cells[0])) { const c = cells.shift()!; year = c.slice(0, 4); date = `${year}.${c.match(DATE)![1].padStart(2, '0')}`; }
    else {
      const y = cells[0].match(YEAR)?.[1]; if (y) { year = y; date = ''; cells.shift(); }
      const m = year && cells.length > 1 ? cells[0].match(MONTH)?.[1] : undefined; if (m && Number(m) <= 12) { date = `${year}.${m.padStart(2, '0')}`; cells.shift(); }
    }
    if (!date) continue;
    for (const t of cells.flatMap(c => c.split('\v')).map(c => c.replace(/^[\s\-–·•ㆍ■▶*※○●]+/, '').replace(/^(?:\d{1,2}\)|[①-⑳]|\(\d{1,2}\))\s*/, '').replace(/\s+/g, ' ').trim())) if (t.length >= 4) out.push([date, t]);
  }
  return out;
}

/** 증권신고서 '회사의 연혁'의 표 가운데 연혁 표를 골라 주요 사건만 남긴다. 세 건이 안 되면 빈 목록 */
export function readHistory(xml: string): HistoryEvent[] {
  const s = xml.replace(/\s+/g, ' ').replace(/&cr;|<BR\s*\/?>|<\/P>(?=\s*<P\b)/gi, '\v').replace(/<\/T[DHUE]>/gi, '\t').replace(/<\/(TR|P|TITLE|TABLE|SPAN)>|<(TABLE|TITLE|TR)\b[^>]*>/gi, m => (/^<\/(P|SPAN)>/i.test(m) ? ' ' : '\n'))
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'");
  let best: HistoryEvent[] = [];
  for (const h of s.matchAll(/2\s*\.\s*회사의\s?연혁/g)) {
    const rest = s.slice(h.index, h.index + 60000), end = rest.search(/3\s*\.\s*자본금/), body = end > 0 ? rest.slice(0, end) : rest;
    for (const p of body.split(/(?=(?:^|[\s\v])[가-하]\.\s)/)) {
      if (SKIP.test(p.trim().replace(/[\v\s]+/g, ' ')) && !/주요\s?연혁/.test(p.slice(0, 60))) continue;
      const e = events(p); if (e.length > best.length) best = e;
    }
  }
  const seen = new Set<string>(), keep = best.filter(([d, t]) => t.length <= 140 && MAJOR.test(t) && !MINOR.test(t) && !seen.has(d + t) && seen.add(d + t)).sort(([a], [b]) => a.localeCompare(b));
  return keep.length >= 3 ? keep : [];
}
