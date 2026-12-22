/** 어느 경로로 들어왔는지 이름만 정한다. 검색어나 들어온 글의 주소는 쓰지 않는다 */
const PLACES: [RegExp, string][] = [
  [/(^|\.)search\.naver\.com$/, '네이버 검색'], [/(^|\.)cafe\.naver\.com$/, '네이버 카페'], [/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)naver\.(com|me)$/, '네이버 기타'],
  [/^com\.google\.android\.gm$|^mail\.google\.com$/, '지메일'], [/(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, '구글 검색'],
  [/(^|\.)search\.daum\.net$/, '다음 검색'], [/(^|\.)cafe\.daum\.net$/, '다음 카페'], [/(^|\.)daum\.net$/, '다음 기타'], [/(^|\.)bing\.com$/, '빙 검색'],
  [/(^|\.)kakao\.com$|^com\.kakao\.talk$/, '카카오톡'], [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)threads\.(net|com)$/, '스레드'], [/(^|\.)facebook\.com$/, '페이스북'],
  [/^t\.co$|(^|\.)(twitter|x)\.com$/, 'X(트위터)'], [/(^|\.)linkedin\.com$|^lnkd\.in$|^com\.linkedin\.android$/, '링크드인'], [/(^|\.)youtube\.com$/, '유튜브'], [/^t\.me$|(^|\.)telegram\.org$/, '텔레그램'],
  [/(^|\.)(chatgpt|openai)\.com$/, '챗GPT'], [/(^|\.)claude\.ai$/, '클로드'], [/(^|\.)perplexity\.ai$/, '퍼플렉시티'],
];
/** 들어온 곳을 알려 주지 않는 앱 안 브라우저 */
const APPS: [RegExp, string][] = [[/KAKAOTALK/i, '카카오톡'], [/NAVER\(inapp/i, '네이버 앱'], [/Instagram/i, '인스타그램'], [/FBA[NV]/, '페이스북'], [/\bLine\//i, '라인']];

export const UNKNOWN = '직접 또는 알 수 없음';
/** 주소 뒤에 붙인 이름표: ?from=단톡방 (utm_source도 받는다) */
export const MARKS = ['from', 'utm_source'];

/** 사이트 안에서 옮겨 다닌 것이면 undefined */
export function cameFrom({ referrer, search, ua, host }: { referrer: string; search: string; ua: string; host: string }): string | undefined {
  const q = new URLSearchParams(search), mark = MARKS.map(k => (q.get(k) ?? '').replace(/[^가-힣a-zA-Z0-9 _-]/g, '').trim().slice(0, 20)).find(Boolean);
  if (mark) return `링크: ${mark}`;
  let from = ''; try { from = new URL(referrer).hostname.toLowerCase(); } catch { /* 알려 주지 않음 */ }
  if (from.replace(/^www\./, '') === host.replace(/^www\./, '') && from) return undefined;
  if (/^[a-z0-9.-]{1,60}$/.test(from)) return PLACES.find(([re]) => re.test(from))?.[1] ?? from.replace(/^(www|m)\./, '').slice(0, 40);
  return APPS.find(([re]) => re.test(ua))?.[1] ?? UNKNOWN;
}
