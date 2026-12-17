import { describe, it, expect } from 'vitest';
import { sectorOf, SECTORS } from '@/lib/sector';

describe('sectorOf (표준산업분류 코드 → 섹터)', () => {
  it.each([
    ['21210', '바이오·헬스케어'],   // 완제 의약품
    ['27112', '바이오·헬스케어'],   // 의료용 기기
    ['70113', '바이오·헬스케어'],   // 의학·약학 연구개발
    ['26111', '반도체'],            // 메모리 반도체
    ['29271', '반도체'],            // 반도체 제조용 기계
    ['28202', '2차전지'],           // 축전지
    ['20423', '소비재·유통'],       // 화장품
    ['20119', '화학·소재'],
    ['26429', '전자·전기장비'],
    ['28123', '전자·전기장비'],
    ['58221', 'IT·소프트웨어'],     // 시스템 소프트웨어
    ['58211', 'IT·소프트웨어'],     // 게임 소프트웨어
    ['62010', 'IT·소프트웨어'],
    ['29299', '기계·운송장비'],
    ['31311', '기계·운송장비'],     // 항공기
    ['59111', '콘텐츠·미디어'],
    ['64992', '금융'],
    ['41221', '기타'],
  ])('%s → %s', (code, sector) => expect(sectorOf(code)).toBe(sector));
  it('no code → undefined; every result is a listed sector', () => {
    expect(sectorOf(undefined)).toBeUndefined();
    expect(SECTORS).toContain(sectorOf('10101'));
  });
});
