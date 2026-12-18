/** 관리자 페이지 데이터 암호화 (빌드 때 잠그고 브라우저에서 비밀번호로 연다). PBKDF2-SHA256 + AES-GCM */
export interface AdminPack { v: 1; salt: string; iv: string; data: string }

const ITER = 210_000;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function keyOf(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptJson(obj: unknown, password: string): Promise<AdminPack> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, await keyOf(password, salt), new TextEncoder().encode(JSON.stringify(obj)));
  const bytes = new Uint8Array(enc);
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { v: 1, salt: b64(salt), iv: b64(iv), data: btoa(s) };
}

/** 비밀번호가 틀리면 예외 */
export async function decryptJson<T = unknown>(pack: AdminPack, password: string): Promise<T> {
  const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(pack.iv) as BufferSource }, await keyOf(password, unb64(pack.salt)), unb64(pack.data) as BufferSource);
  return JSON.parse(new TextDecoder().decode(dec)) as T;
}
