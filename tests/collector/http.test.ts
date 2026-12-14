import { describe, it, expect } from 'vitest';
import { fetchText, redact } from '../../collector/http';

describe('redact', () => {
  it('removes crtfc_key and AUTH_KEY values', () =>
    expect(redact('https://x/api/list.json?crtfc_key=abc123&corp_code=1')).toBe('https://x/api/list.json?crtfc_key=***&corp_code=1'));
});

describe('fetchText', () => {
  it('retries then succeeds', async () => {
    let n = 0;
    const fake = async () => { n++; return n < 3 ? new Response('busy', { status: 503 }) : new Response('ok'); };
    expect(await fetchText('https://x/?crtfc_key=k', { retries: 3, baseDelayMs: 1, fetchImpl: fake })).toBe('ok');
    expect(n).toBe(3);
  });
  it('error message never contains the key', async () => {
    const fake = async () => new Response('no', { status: 500 });
    await expect(fetchText('https://x/?crtfc_key=SECRET', { retries: 1, baseDelayMs: 1, fetchImpl: fake }))
      .rejects.toThrow(/crtfc_key=\*\*\*/);
    await expect(fetchText('https://x/?crtfc_key=SECRET', { retries: 1, baseDelayMs: 1, fetchImpl: fake }))
      .rejects.not.toThrow(/SECRET/);
  });
});
