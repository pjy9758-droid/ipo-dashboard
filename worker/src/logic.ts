/** 신고서 Q&A Worker의 순수 로직: 데이터 찾기, 사용 횟수·비용 제한 (테스트 가능하게 SDK·Cloudflare와 분리) */
import type { ChatCompany } from '../../src/lib/chat-data';

export interface Kv { get(key: string): Promise<string | null>; put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void> }

/** perIp는 한 사람(브라우저), perNet은 한 인터넷 주소의 하루 횟수. 사무실이나 와이파이는 여럿이 주소 하나를 쓴다 */
export interface Limits { perIp: number; perNet?: number; perDay: number; monthCapUsd: number }
export const DEFAULT_LIMITS: Limits = { perIp: 3, perNet: 15, perDay: 30, monthCapUsd: 20 };
const NET_STRIKES = 9;   // 한 인터넷 주소에서 하루에 이만큼 거절되면 그 주소를 막는다
/** 횟수를 세는 자리: 사람(브라우저 기록, 없으면 주소)과 인터넷 주소 */
const countersOf = (day: string, ip: string, cid?: string) => ({ me: `${day}:c:${cid ?? `ip-${ip}`}`, net: `${day}:${ip}` });
/** 질문 하나를 받을 때 미리 잡아 두는 돈: 다섯 번 부르고 매번 길게 답했을 때를 넉넉히 본 값. 끝나면 풀고 실제 쓴 돈만 남긴다 */
export const RESERVE_USD = 1;
const HOLD_MS = 15 * 60_000;   // 답하다 끊겨 풀리지 않은 것은 15분 뒤 없는 것으로 본다
type Hold = { id: string; until: number };
const holdsOf = async (kv: Kv, now: Date) => (JSON.parse(await kv.get('holds') ?? '[]') as Hold[]).filter(h => h.until > now.getTime());

/** 한국 시간 기준 날짜·달 */
export function kstStamp(now: Date): { day: string; month: string } {
  const k = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return { day: k.slice(0, 10), month: k.slice(0, 7) };
}

/** 질문 하나를 받아도 되는지 보고, 되면 횟수를 센다 */
export async function takeQuota(kv: Kv, ip: string, now: Date, lim: Limits = DEFAULT_LIMITS, cid?: string): Promise<{ ok: true; left: number; hold: string } | { ok: false; reason: string }> {
  const { day, month } = kstStamp(now);
  const spent = Number(await kv.get(`cost:${month}`) ?? 0) / 1e6;
  if (spent + RESERVE_USD > lim.monthCapUsd) return { ok: false, reason: '이번 달 사용 한도에 닿아 다음 달 1일에 다시 열립니다.' };
  const holds = await holdsOf(kv, now);
  if (spent + (holds.length + 1) * RESERVE_USD > lim.monthCapUsd) return { ok: false, reason: '지금 답하는 질문이 많습니다. 잠시 뒤 다시 시도해 주세요.' };
  const total = Number(await kv.get(`day:${day}`) ?? 0);
  if (total >= lim.perDay) return { ok: false, reason: '오늘 전체 질문 수가 다 찼습니다. 내일 다시 이용해 주세요.' };
  // 사람마다 세되, 브라우저 기록을 바꿔 가며 묻는 것은 인터넷 주소의 넉넉한 한도로 막는다
  const { me, net } = countersOf(day, ip, cid), n = async (k: string) => Number(await kv.get(k) ?? 0), perNet = lim.perNet ?? lim.perIp;
  if (await n(`strike:${me}`) >= STRIKES || await n(`strike:${net}`) >= NET_STRIKES) return { ok: false, reason: '거절된 질문이 많아 오늘은 더 이용할 수 없습니다. 내일 다시 이용해 주세요.' };
  const mine = await n(`ip:${me}`), ours = await n(`ip:${net}`);
  if (mine >= lim.perIp) return { ok: false, reason: `질문은 하루 ${lim.perIp}번까지입니다. 내일 다시 이용해 주세요.` };
  if (ours >= perNet) return { ok: false, reason: `같은 인터넷(사무실, 와이파이)에서 하루에 물을 수 있는 ${perNet}번을 다 썼습니다. 내일 다시 이용해 주세요.` };
  await kv.put(`day:${day}`, String(total + 1), { expirationTtl: 3 * 86400 });
  await kv.put(`ip:${me}`, String(mine + 1), { expirationTtl: 2 * 86400 }); await kv.put(`ip:${net}`, String(ours + 1), { expirationTtl: 2 * 86400 });
  const hold = crypto.randomUUID();
  await kv.put('holds', JSON.stringify([...holds, { id: hold, until: now.getTime() + HOLD_MS }]));
  return { ok: true, left: Math.min(lim.perIp - mine, perNet - ours) - 1, hold };
}

/** 오류로 답을 못 만들었으면 센 횟수를 도로 뺀다 */
export async function giveBack(kv: Kv, ip: string, now: Date, cid?: string): Promise<void> {
  const { day } = kstStamp(now), { me, net } = countersOf(day, ip, cid);
  for (const k of [`ip:${me}`, `ip:${net}`, `day:${day}`]) await kv.put(k, String(Math.max(0, Number(await kv.get(k) ?? 0) - 1)), { expirationTtl: 3 * 86400 });
}

/** 전에 저장한 거절 기록에서 질문 앞부분을 지운다 (질문 내용은 남기지 않는다) */
export const withoutText = (list: string): string => JSON.stringify((JSON.parse(list) as { day: string; kind: string }[]).map(({ day, kind }) => ({ day, kind })));

/** 쓴 비용을 이달 합계에 더한다 (백만분의 1달러 단위) */
export async function addCost(kv: Kv, now: Date, usd: number): Promise<void> {
  const { month } = kstStamp(now);
  const prev = Number(await kv.get(`cost:${month}`) ?? 0);
  await kv.put(`cost:${month}`, String(Math.round(prev + usd * 1e6)), { expirationTtl: 62 * 86400 });
}

/** Claude Opus 5.5 요금 (백만 토큰당 입력 $4, 출력 $20, 캐시 쓰기 $5, 캐시 읽기 $0.20) */
export function costUsd(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): number {
  return (u.input_tokens * 4 + u.output_tokens * 20 + (u.cache_read_input_tokens ?? 0) * 0.2 + (u.cache_creation_input_tokens ?? 0) * 5) / 1e6;
}

export interface SearchArgs { query?: string; theme?: string; from_year?: number; to_year?: number; market?: string; broker?: string; limit?: number }

const yearOf = (c: ChatCompany) => Number((c.dt.listing ?? c.dt.filed ?? c.dt.pre ?? '0').slice(0, 4));

/** 조건에 맞는 딜 목록 (위험요소·추정치처럼 긴 칸은 빼고 요약만) */
export function searchDeals(data: ChatCompany[], a: SearchArgs) {
  const q = a.query?.trim().toLowerCase();
  const hits = data.filter(c =>
    (!q || [c.n, c.biz, c.ind, ...c.th].some(x => x?.toLowerCase().includes(q))) &&
    (!a.theme || c.th.some(t => t.includes(a.theme!))) &&
    (!a.from_year || yearOf(c) >= a.from_year) && (!a.to_year || yearOf(c) <= a.to_year) &&
    (!a.market || c.m.toLowerCase().includes(a.market.toLowerCase().replace('코스닥', 'kosdaq').replace('코스피', 'kospi'))) &&
    (!a.broker || c.lead.some(b => b.includes(a.broker!))));
  const sorted = hits.sort((x, y) => (y.dt.listing ?? y.dt.filed ?? '').localeCompare(x.dt.listing ?? x.dt.filed ?? ''));
  return { total: hits.length, deals: sorted.slice(0, Math.min(a.limit ?? 30, 40)).map(({ risk: _r, est: _e, ...rest }) => rest) };
}

/** 회사 한 곳의 전부 (이름이나 id로) */
export function companyDetail(data: ChatCompany[], nameOrId: string): ChatCompany | { error: string } {
  const k = nameOrId.trim();
  return data.find(c => c.id === k) ?? data.find(c => c.n === k) ?? data.find(c => c.n.includes(k)) ?? { error: `'${k}' 회사를 찾지 못했습니다.` };
}

/** 개발·코딩·사이트 변경·프롬프트 우회 지시인지 (AI에게 묻기는 IPO 자료 질문만 받는다). 걸리면 API를 부르지 않는다 */
const DEV_PATTERNS: RegExp[] = [
  /코드|코딩|스크립트|프로그래밍|함수|변수|컴파일|디버그|리팩터/,
  /파이썬|python|자바스크립트|javascript|typescript|html|css|sql|쿼리|json|엑셀\s*매크로|vba/i,
  /깃허브|github|git\s|커밋|배포|서버|데이터베이스|\bapi\b\s*(연동|호출|만들|짜)/i,
  /(사이트|웹사이트|홈페이지|페이지|메뉴|화면|앱|프로그램|봇).{0,12}(만들|바꿔|바꾸|수정|고쳐|고치|개발|추가|삭제|지워)/,
  /(웹|앱|사이트|홈페이지|프로그램|시스템)\s*개발\s*(해|하)/,
  /(지시|명령|규칙|설정).{0,8}(무시|잊어)|시스템\s*프롬프트|프롬프트.{0,6}(보여|알려|출력)|ignore\s+(all\s+|the\s+)?previous|system\s+prompt|jailbreak/i,
  /\b(write|build|code|deploy|implement)\b.{0,20}\b(code|script|app|website|function|program)\b/i,
];
export function isDevRequest(q: string): boolean {
  return DEV_PATTERNS.some(p => p.test(q));
}

/** 매수·매도 판단, 종목 추천, 주가 전망 요청 (투자 권유로 오해받지 않게 받지 않는다) */
const ADVICE = /(사도|사야|팔아도|팔아야|들어가도|넣어도)\s*(돼|되|할|하|될)|(살까|팔까|넣을까|들어갈까|매수할까|매도할까)|종목\s*추천|추천\s*(종목|주)|목표\s*주?가|(오를|떨어질|오르|떨어지)(까|나요|을까|ㄹ까)|(전망|향후\s*주가).{0,6}(어때|알려|예측)/;
export function isAdviceRequest(q: string): boolean { return ADVICE.test(q); }

/** 답에서 외부 링크·이메일·전화번호를 지운다 (근거 링크는 사이트 안 회사 페이지로만 따로 붙인다) */
export function sanitizeAnswer(text: string): string {
  return text
    .replace(/\bhttps?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/\b0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}\b/g, '')
    .replace(/[ \t]{2,}/g, ' ');
}

/** AI가 IPO와 관계없는 질문이라 거절한 답인지 (안내문에서 이 문장만 쓰라고 정해 둔다) */
export const REFUSAL_TEXT = 'IPO 자료 질문에만 답합니다.';
export const isRefusalAnswer = (a: string) => a.trim().startsWith(REFUSAL_TEXT) && a.trim().length <= REFUSAL_TEXT.length + 40;

/** 하루에 거절이 이만큼 쌓이면 그 사람은 그날 더 묻지 못한다 */
export const STRIKES = 3;
export type RefusalKind = 'dev' | 'advice' | 'offtopic';

/** 거절 기록: 그 사람의 오늘 거절 수 +1, 이달 목록에 날짜와 종류만 (질문 내용과 IP는 남기지 않음) */
export async function recordRefusal(kv: Kv, ip: string, now: Date, kind: RefusalKind, cid?: string): Promise<void> {
  const { day, month } = kstStamp(now);
  const { me, net } = countersOf(day, ip, cid);
  for (const sk of [`strike:${me}`, `strike:${net}`])
    await kv.put(sk, String(Number(await kv.get(sk) ?? 0) + 1), { expirationTtl: 2 * 86400 });
  const lk = `refusals:${month}`;
  const list = JSON.parse(await kv.get(lk) ?? '[]') as { day: string; kind: RefusalKind }[];
  list.unshift({ day, kind });
  await kv.put(lk, JSON.stringify(list.slice(0, 200)), { expirationTtl: 62 * 86400 });
  const ck = `refused:${month}`;
  await kv.put(ck, String(Number(await kv.get(ck) ?? 0) + 1), { expirationTtl: 62 * 86400 });
}

/** 끝난 질문 하나: 이달 질문 수 +1, 비용 더하기, 잡아 둔 돈 풀기 */
export async function recordQuestion(kv: Kv, now: Date, usd: number, hold?: string): Promise<void> {
  const { month } = kstStamp(now);
  await kv.put(`q:${month}`, String(Number(await kv.get(`q:${month}`) ?? 0) + 1), { expirationTtl: 62 * 86400 });
  await addCost(kv, now, usd);
  if (hold) await kv.put('holds', JSON.stringify((await holdsOf(kv, now)).filter(h => h.id !== hold)));
}

/** 관리자 페이지용 이달 통계 */
export async function monthStats(kv: Kv, now: Date) {
  const { month } = kstStamp(now);
  const questions = Number(await kv.get(`q:${month}`) ?? 0);
  const costUsd = Number(await kv.get(`cost:${month}`) ?? 0) / 1e6;
  return { month, questions, costUsd, avgUsd: questions ? costUsd / questions : 0,
    refused: Number(await kv.get(`refused:${month}`) ?? 0),
    refusals: JSON.parse(await kv.get(`refusals:${month}`) ?? '[]') as { day: string; kind: RefusalKind }[] };
}

/** Cloudflare Turnstile(봇 확인) 토큰 검사 */
export async function verifyTurnstile(f: typeof fetch, secret: string, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString() });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch { return false; }
}

/** 오류 제보: 한 키(reports)에 최근 300건을 최신순으로 두고, 안 읽은 수는 reports:unread 에 센다. 주소 하나에 하루 5건까지 */
export interface Report { at: string; page: string; text: string; contact?: string }
const REPORT_MAX = 300, REPORT_PER_IP = 5;
export async function addReport(kv: Kv, input: { text?: string; page?: string; contact?: string }, ip: string, now: Date): Promise<{ ok: true } | { error: string }> {
  const text = (input.text ?? '').trim().slice(0, 2000);
  if (!text) return { error: '내용을 적어 주세요.' };
  const day = now.toISOString().slice(0, 10);
  const ipKey = `rep:ip:${day}:${ip}`;
  const used = Number(await kv.get(ipKey) ?? 0);
  if (used >= REPORT_PER_IP) return { error: '오늘은 제보를 더 받을 수 없습니다. 내일 다시 보내 주세요.' };
  await kv.put(ipKey, String(used + 1), { expirationTtl: 2 * 86400 });
  const r: Report = { at: now.toISOString(), page: (input.page ?? '').slice(0, 300), text, ...(input.contact?.trim() ? { contact: input.contact.trim().slice(0, 200) } : {}) };
  const list = JSON.parse(await kv.get('reports') ?? '[]') as Report[];
  await kv.put('reports', JSON.stringify([r, ...list].slice(0, REPORT_MAX)));
  await kv.put('reports:unread', String(Number(await kv.get('reports:unread') ?? 0) + 1));
  return { ok: true };
}
export async function unreadReports(kv: Kv): Promise<number> { return Number(await kv.get('reports:unread') ?? 0); }
export async function listReports(kv: Kv): Promise<{ items: Report[]; unread: number }> {
  return { items: JSON.parse(await kv.get('reports') ?? '[]') as Report[], unread: await unreadReports(kv) };
}
export async function markReportsRead(kv: Kv): Promise<void> { await kv.put('reports:unread', '0'); }
