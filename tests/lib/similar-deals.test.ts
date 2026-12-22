import { describe, it, expect } from 'vitest';
import { settleSimilar } from '@/lib/similar-deals';
import { rec } from '../helpers/record';
import type { AiPeers } from '@/lib/ai-peers';
const L = (id: string, name: string, o = {}) => rec({ id, name, dates: { listing: '2023-01-02' }, ...o });
const P = (o: Partial<AiPeers>) => ({ rcept: '1', at: '2026-12-20', model: 'm', method: '', multiple: '', peers: [], excluded: [], similar: [], ...o }) as AiPeers;
const S = (id: string, name: string) => ({ id, name, reason: `${name} 이유` });

describe('settleSimilar: 비슷한 IPO 딜 정리', () => {
  it('filing peers with a deal record come first, marked, then the AI picks without repeats', () => {
    const rs = [L('a', '더블유씨피'), L('b', '이닉스'), L('me', '대진첨단소재')];
    const out = settleSimilar('me', P({ peers: ['Doximity, Inc.', '㈜더블유씨피', '대진첨단소재'], similar: [S('b', '이닉스'), S('a', '더블유씨피')] }), rs);
    expect(out.similar).toEqual([{ id: 'a', name: '더블유씨피', reason: '더블유씨피 이유', filing: true }, S('b', '이닉스')]);
  });
  it('a filing peer the AI did not pick is added with no reason; one not listed yet is not a deal', () => {
    const rs = [L('a', '새빗켐'), L('u', '미상장사', { dates: { preReviewFiled: '2026-01-01' } })];
    expect(settleSimilar('me', P({ peers: ['새빗켐', '미상장사'] }), rs).similar).toEqual([{ id: 'a', name: '새빗켐', reason: '', filing: true }]);
  });
  it('drops picks that share only the way of doing business, not the goods or the customers', () => {
    const rs = [L('bp', '바로팜'), L('m', '미트박스'), L('d', '딜리셔스'), L('b', '블루엠텍')];
    expect(settleSimilar('bp', P({ similar: [S('b', '블루엠텍'), S('m', '미트박스'), S('d', '딜리셔스')] }), rs).similar.map(x => x.name)).toEqual(['블루엠텍']);
    expect(settleSimilar('bp', P({ peers: ['미트박스'], similar: [S('m', '미트박스')] }), rs).similar.map(x => x.name)).toEqual(['미트박스']);   // 신고서가 고른 곳은 지우지 않는다
  });
  it('a renamed company is found by its former name and shown once under its present name', () => {
    const rs = [L('new', '나인앤컴퍼니', { formerNames: ['공구우먼'] })];
    expect(settleSimilar('me', P({ similar: [S('old1', '공구우먼'), S('old2', '나인앤컴퍼니')] }), rs).similar).toEqual([{ id: 'new', name: '나인앤컴퍼니', reason: '공구우먼 이유' }]);
  });
});
