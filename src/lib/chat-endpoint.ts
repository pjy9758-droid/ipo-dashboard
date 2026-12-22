/** 채팅 서버(Cloudflare Worker) 주소. 빌드 때 public/chat-endpoint.json 에 실린다. 한 번만 받아 나눠 쓴다 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
let cached: Promise<string | null> | null = null;
export function chatEndpoint(): Promise<string | null> {
  cached ??= fetch(`${BASE}/chat-endpoint.json`).then(r => (r.ok ? r.json() : null)).then((x: { url?: string } | null) => x?.url ?? null).catch(() => null);
  return cached;
}
/** 테스트용: 받아 둔 주소를 지운다 */
export function resetChatEndpoint() { cached = null; }
