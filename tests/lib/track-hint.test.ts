import { describe, it, expect } from 'vitest';
import { trackFromHeadlines, withTrackHints } from '@/lib/track-hint';
import { trackLabel } from '@/lib/format';
import { rec } from '../helpers/record';

const n = (title: string) => ({ title, url: 'https://n/' + title, published: '2026-12-01T00:00:00.000Z' });

describe('trackFromHeadlines', () => {
  it('reads the track a headline names for the company', () => {
    expect(trackFromHeadlines('원프레딕트', [n('원프레딕트, 기술특례로 코스닥 상장 예비심사 청구')])).toBe('tech');
    expect(trackFromHeadlines('메를로랩', [n('메를로랩, 기술성장기업 특례 상장 추진')])).toBe('tech');
    expect(trackFromHeadlines('가나', [n('가나, 성장성 추천 특례로 상장 도전')])).toBe('growth');
    expect(trackFromHeadlines('가나', [n('가나, 이익미실현 요건으로 상장 청구')])).toBe('unprofitable');
    expect(trackFromHeadlines('가나', [n('가나, 사업모델 특례 상장 추진')])).toBe('bizmodel');
  });
  it('ignores headlines about other companies or with no track word', () => {
    expect(trackFromHeadlines('가나', [n('다라, 기술특례 상장 청구')])).toBeUndefined();
    expect(trackFromHeadlines('가나', [n('가나, 코스닥 예비심사 청구')])).toBeUndefined();
  });
});

describe('withTrackHints', () => {
  it('adds a hint only where the filing gives no track, and the label says it came from news', () => {
    const rs = [rec({ id: 'a', name: '원프레딕트' }), rec({ id: 'b', name: '덕양', track: 'general' })];
    const out = withTrackHints(rs, { a: [n('원프레딕트, 기술특례 상장 예비심사 청구')], b: [n('덕양, 기술특례 상장')] });
    expect(out[0].trackHint).toBe('tech');
    expect(trackLabel(out[0])).toBe('기술특례(기사)');
    expect(out[1].trackHint).toBeUndefined();
    expect(trackLabel(out[1])).toBe('일반');
  });
});
