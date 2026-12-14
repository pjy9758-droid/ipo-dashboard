/** 주소에 들어간 API 키를 *** 로 바꾼다. 오류 메시지·로그에는 항상 이 결과만 쓴다 */
export function redact(s: string): string {
  return s.replace(/(crtfc_key|AUTH_KEY|auth_key)=[^&\s]*/g, '$1=***');
}

const lastHit = new Map<string, number>();
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export interface FetchOpts {
  minIntervalMs?: number; retries?: number; baseDelayMs?: number;
  init?: RequestInit; fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
}

/** 같은 호스트 요청 사이 최소 간격을 지키고, 실패하면 지수 백오프로 다시 시도한다 */
export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  const { minIntervalMs = 0, retries = 3, baseDelayMs = 1000, init, fetchImpl = fetch } = opts;
  const host = new URL(url).host;
  let lastErr = '';
  for (let attempt = 0; attempt < retries; attempt++) {
    const wait = (lastHit.get(host) ?? 0) + minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
    try {
      const res = await fetchImpl(url, init);
      if (res.ok) return await res.text();
      lastErr = `HTTP ${res.status}`;
    } catch (e) {
      lastErr = redact(String((e as Error).message ?? e));
    }
    if (attempt < retries - 1) await sleep(baseDelayMs * 2 ** attempt);
  }
  throw new Error(`fetch failed ${redact(url)}: ${lastErr}`);
}

export async function fetchBytes(url: string, opts: FetchOpts = {}): Promise<Uint8Array> {
  const { retries = 3, baseDelayMs = 1000, fetchImpl = fetch } = opts;
  let lastErr = '';
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetchImpl(url, opts.init);
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      lastErr = `HTTP ${res.status}`;
    } catch (e) { lastErr = redact(String((e as Error).message ?? e)); }
    if (attempt < retries - 1) await sleep(baseDelayMs * 2 ** attempt);
  }
  throw new Error(`fetch failed ${redact(url)}: ${lastErr}`);
}
