import { describe, it, expect } from 'vitest';
import { updateTechGrades, GRADES_V } from '../../collector/sources/tech-grade';
import { rec } from '../helpers/record';
const OK = '전문평가기관 2개 기관(이크레더블, 나이스디앤비)으로부터 기술평가를 받아 각각 A, BBB 등급을 통보받았습니다.';

describe('기술평가 등급 모으기', () => {
  it('reads only special-track companies not read yet, up to the limit, and keeps what is known', async () => {
    const asked: string[] = [], doc = async (n: string) => { asked.push(n); return n === 'n3' ? '<P>등급 이야기 없음</P>' : `<P>${OK}</P>`; };
    const rs = [rec({ id: 'old', corpCode: 'c1', track: 'tech' }), rec({ id: 'gen', corpCode: 'c2', track: 'general' }), rec({ id: 'none', corpCode: 'c3', track: 'tech' }), rec({ id: 'new', corpCode: 'c4', track: 'growth' }), rec({ id: 'nofile', corpCode: 'c9', track: 'tech' }), rec({ id: 'later', corpCode: 'c5', track: 'tech' })];
    const out = await updateTechGrades(rs, { v: GRADES_V, byId: { old: { g: ['A', 'A'] } } }, c => (c === 'c9' ? undefined : `n${c.slice(1)}`), doc, 2);
    expect(asked).toEqual(['n3', 'n4']);
    expect(out.byId).toEqual({ old: { g: ['A', 'A'] }, none: { none: true }, new: { g: ['A', 'BBB'], a: ['이크레더블', '나이스디앤비'], o: true } });
  });
  it('grades checked by hand in the filing win, and are never asked for again', async () => {
    const asked: string[] = []; const out = await updateTechGrades([rec({ id: 'h', corpCode: 'c1', track: 'tech' })], { v: GRADES_V, byId: { h: { none: true } } }, () => 'n1', async n => { asked.push(n); return ''; }, 5, { h: { g: ['A', 'A'] } });
    expect(out.byId).toEqual({ h: { g: ['A', 'A'] } }); expect(asked).toEqual([]);
  });
  it('a document that cannot be fetched is tried again next time', async () => {
    const out = await updateTechGrades([rec({ id: 'x', corpCode: 'c1', track: 'tech' })], { v: GRADES_V, byId: {} }, () => 'n1', async () => { throw new Error('down'); }, 5);
    expect(out.byId).toEqual({});
  });
});
