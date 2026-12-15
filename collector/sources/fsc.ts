import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import type { PressRelease } from '../../src/lib/types';
import { isIpoTopic } from '../../src/lib/policy-filter';

const BASE = 'https://www.fsc.go.kr';
/** 금융위 보도자료 목록(검색 결과 포함) 한 쪽을 읽는다 */
export function parseFscPress(html: string): PressRelease[] {
  const $ = cheerio.load(html);
  const rows = $('div.subject > a[href^="/no010101/"]');
  if (!rows.length) throw new Error('fsc layout changed');
  const out: PressRelease[] = [];
  rows.each((_, a) => {
    const cont = $(a).closest('div.cont').parent();
    const id = ($(a).attr('href') ?? '').match(/\/no010101\/(\d+)/)?.[1];
    const title = ($(a).attr('title') ?? $(a).text()).replace(/\s+/g, ' ').trim();
    const date = cont.find('div.day').first().text().trim();
    if (!id || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const files = cont.find('div.file-list > a[href^="/comm/getFile"]').map((__, f) => ({
      name: ($(f).attr('title') ?? $(f).text()).trim(), url: BASE + ($(f).attr('href') ?? '') })).get();
    out.push({ org: '금융위', title, url: `${BASE}/no010101/${id}`, date, files });
  });
  return out;
}

/** 최근 3년 자료만 (예전 제도 자료는 뺀다) */
export function recentOnly<T extends { date: string }>(xs: T[], today: string): T[] {
  const from = `${Number(today.slice(0, 4)) - 3}${today.slice(4, 10)}`;
  return xs.filter(x => x.date >= from);
}

const KEYWORDS = ['상장', '공모', 'IPO', '증권신고서', '기업공개', '코너스톤', '수요예측'];
/** 제목 검색으로 IPO 관련 금융위 보도자료를 모은다 (최신순) */
export async function fetchFscPress(limit = 30): Promise<PressRelease[]> {
  const seen = new Map<string, PressRelease>();
  for (const kw of KEYWORDS) {
    const q = new URLSearchParams({ srchCtgry: '', curPage: '1', srchKey: 'sj', srchText: kw, srchBeginDt: '', srchEndDt: '' });
    const html = await fetchText(`${BASE}/no010101?${q}`, { minIntervalMs: 1500 });
    for (const x of parseFscPress(html)) if (isIpoTopic(x.title)) seen.set(x.url, x);
  }
  return recentOnly([...seen.values()], new Date().toISOString().slice(0, 10)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}
