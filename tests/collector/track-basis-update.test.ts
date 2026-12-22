import { describe, it, expect } from 'vitest';
import { updateTrackBasis, TRACK_V } from '../../collector/sources/track-basis';
import { rec } from '../helpers/record';

describe('트랙 근거 모으기', () => {
  it('reads every general listing with a filing once, up to the limit; a failed fetch is tried again', async () => {
    const asked: string[] = [], doc = async (n: string) => { asked.push(n); if (n === 'n3') throw new Error('down'); return n === 'n2' ? '<P>특례 이야기 없음.</P>' : '<P>당사는 코스닥시장 상장요건 중 기술성장특례를 <B>적용</B> 받아 상장예비심사 승인을 득하였습니다.</P>'; };
    const rs = [rec({ id: 'old', corpCode: 'c1' }), rec({ id: 'gen', corpCode: 'c2', track: 'general' }), rec({ id: 'down', corpCode: 'c3' }), rec({ id: 'spac', corpCode: 'c8', listingType: 'spac' }), rec({ id: 'tech', corpCode: 'c4' }), rec({ id: 'later', corpCode: 'c5' })];
    const out = await updateTrackBasis(rs, { v: TRACK_V, byId: { old: { none: true } } }, c => `n${c.slice(1)}`, doc, 3);
    expect(asked).toEqual(['n2', 'n3', 'n4']);
    expect(out.byId).toEqual({ old: { none: true }, gen: { none: true }, tech: { t: 'tech', q: '당사는 코스닥시장 상장요건 중 기술성장특례를 적용 받아 상장예비심사 승인을 득하였습니다.' } });
  });
});
