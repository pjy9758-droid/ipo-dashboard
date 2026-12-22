import type { IpoRecord } from '../../src/lib/types';
import { trackBasis, type TrackBases } from '../../src/lib/track-basis';

/** 읽는 규칙이 바뀌면 올린다: 다음 실행에서 처음부터 다시 읽는다 */
export const TRACK_V = 1;
export type TrackFile = { v: number; byId: TrackBases };

/** 아직 안 읽은 회사의 증권신고서에서 '당사는 ~특례를 적용받아' 문장을 찾아 쌓는다. 읽었지만 없으면 none */
export async function updateTrackBasis(records: IpoRecord[], prev: TrackFile, first: (corp: string) => string | undefined, doc: (rcept: string) => Promise<string | undefined>, limit: number): Promise<TrackFile> {
  const byId: TrackBases = prev.v === TRACK_V ? { ...prev.byId } : {};
  let n = 0;
  for (const r of records) {
    if (n >= limit) break;
    const no = r.listingType === 'general' && !byId[r.id] && r.corpCode ? first(r.corpCode) : undefined;
    if (!no) continue;
    n++;
    try { const xml = await doc(no); if (xml) byId[r.id] = trackBasis(xml.replace(/<[^>]+>/g, ' ').replace(/&cr;|&nbsp;/g, ' ')) ?? { none: true }; } catch (e) { console.log(`트랙 근거 ${r.name}: ${String(e).slice(0, 100)}`); }
  }
  return { v: TRACK_V, byId };
}
