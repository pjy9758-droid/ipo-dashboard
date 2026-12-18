import { describe, it, expect } from 'vitest';
import { encryptJson, decryptJson } from '@/lib/admin-crypto';

describe('admin page encryption', () => {
  it('opens with the right password and only with it', async () => {
    const pack = await encryptJson({ a: 1, b: '한글' }, 'pw-1234');
    expect(JSON.stringify(pack)).not.toContain('한글');
    expect(await decryptJson(pack, 'pw-1234')).toEqual({ a: 1, b: '한글' });
    await expect(decryptJson(pack, 'wrong')).rejects.toThrow();
  });
  it('uses a fresh salt each time', async () => {
    const a = await encryptJson({ x: 1 }, 'p'); const b = await encryptJson({ x: 1 }, 'p');
    expect(a.salt).not.toBe(b.salt);
  });
});
