/** 장애물 넘기 1위가 남기는 한마디를 거른다. 누구나 보는 글이라 링크·연락처·욕설·매매 권유는 받지 않는다 */
export const SAY_MAX = 30;
const LINK = /https?:|www\.|[\w가-힣-]+\.(com|net|org|kr|co|io|me|gg|ly|xyz|shop|site|link|app|dev|info|biz|tv|한국)(?![a-z])|\S+@\S+\.\S+|(\d[\s.-]*){9,}|카톡|카카오톡|오픈\s*채팅|텔레(그램)?|디스코드/i;
const SWEAR = /[씨시쉬씹][1!]*[발빨팔벌]|[ㅅㅆ][ㅂㅃ]|[병빙][신싄]|ㅂㅅ|ㅄ|지랄|ㅈㄹ|개[새색]끼|새끼|좆|ㅈ같|존나|졸라|씹|보지|자지|창녀|걸레|느금|니[애에]미|애미|엠창|한남충|김치녀|장애인|자살|죽어|꺼져|미친|섹스|fuc?k|shit|bitch|sex|porn|nigg/i;
const TIP = /매수|매도|사세요|사라|파세요|팔아라|풀매|몰빵|리딩|종목\s*추천|추천\s*(주|종목)|급등|상한가|수익\s*보장/;

export function cleanSay(x: unknown): { text: string } | { error: string } {
  const text = typeof x === 'string' ? x.normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, '').trim() : '';
  if (!text) return { error: '한마디를 적어 주십시오.' };
  if ([...text].length > SAY_MAX) return { error: `${SAY_MAX}자까지 쓸 수 있습니다.` };
  if (LINK.test(text)) return { error: '링크와 연락처는 쓸 수 없습니다.' };
  // 사이에 띄어쓰기나 기호, 숫자를 끼워 피하는 것도 함께 본다
  if (SWEAR.test(text) || SWEAR.test(text.replace(/[^\p{L}]/gu, ''))) return { error: '욕설이나 비방은 쓸 수 없습니다.' };
  if (TIP.test(text)) return { error: '종목 추천이나 매매 권유는 쓸 수 없습니다.' };
  return { text };
}
