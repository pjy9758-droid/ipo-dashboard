import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCorpList, decodeKind } from '../../collector/sources/corp-list';

const html = decodeKind(readFileSync('tests/fixtures/kind/corp-list.html'));

describe('parseCorpList (KIND 상장법인목록)', () => {
  const list = parseCorpList(html);
  it('reads name, market, code, industry and main products; drops KONEX and SPACs', () => {
    expect(list.find(c => c.name === '다비오')).toEqual({ name: '다비오', market: 'KOSDAQ', code: '0012G0', industry: '소프트웨어 개발 및 공급업', products: '다출처 데이터 융합 기반 AI데이터 인텔리전스 플랫폼', listed: '2026-12-18' });
    expect(list.find(c => c.name === '삼성전자')?.market).toBe('KOSPI');
    expect(list.some(c => c.name === '미라셀')).toBe(false);
    expect(list.some(c => c.name.includes('스팩'))).toBe(false);
  });
  it('fails loudly when the layout changes', () => {
    expect(() => parseCorpList('<html>blocked</html>')).toThrow('corp list layout changed');
  });
});
