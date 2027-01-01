/** 상장한 회사의 신주모집·구주매출 주식수(data/offer-split.json)와 인수수수료(data/offer-fees.json)를 최종 투자설명서에서 읽어 쌓는다 (DART·거래소 무료 API, AI 없음) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { SplitFile } from '../src/lib/offer-split';
import { todayKst } from '../src/lib/dates';
import { loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import type { DartOffering } from './sources/types';
import { filingsFor, offeringOf } from './sources/float';
import { fetchText } from './http';
import { fillFirstDay, updateSplits } from './sources/offer-split';
import { updateFees } from './sources/offer-fee';
import { updateValuations } from './sources/valuation-final';
import type { FeeFile } from '../src/lib/offer-fee';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 신주·구주 건너뜀'); process.exit(0); }
const file = 'data/offer-split.json', json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const dart = json('data/raw.json').dart as DartOffering[], disc = json('data/disclosures.json');
const prev: SplitFile = existsSync(file) ? json(file).byId : {};
const filings = (r: IpoRecord) => { const d = offeringOf(r, dart); return filingsFor(r, disc[r.id] ?? [], [d?.rceptNo, d?.bandRceptNo].filter((x): x is string => !!x), d?.registrationFiled).filings.filter(no => !r.dates.listing || no.slice(0, 8) <= r.dates.listing.replace(/-/g, '')); };
const recs = withCorpFill(json('data/ipo.json') as IpoRecord[], loadCorpFill()), KRX = process.env.KRX_API_KEY;
const read = await updateSplits(recs, prev, filings, n => fetchDocument(n, KEY), todayKst(), Number(process.env.SPLIT_LIMIT ?? 10));
const day = async (m: string, d: string): Promise<Record<string, number>> => {
  if (!KRX || (m !== 'KOSPI' && m !== 'KOSDAQ')) return {};
  const x = JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/sto/${m === 'KOSPI' ? 'stk' : 'ksq'}_bydd_trd?basDd=${d.replace(/-/g, '')}`, { minIntervalMs: 200, init: { headers: { AUTH_KEY: KRX } } })) as { OutBlock_1?: { ISU_NM: string; LIST_SHRS: string }[] };
  return Object.fromEntries((x.OutBlock_1 ?? []).map(v => [v.ISU_NM, Number(v.LIST_SHRS.replace(/,/g, ''))]));
};
const out = await fillFirstDay(recs, read, day, todayKst());
writeFileSync(file, JSON.stringify({ v: 1, byId: Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`신주·구주: ${Object.values(out).filter(x => 'f' in x).length}곳 (읽지 못한 곳 ${Object.values(out).filter(x => 'none' in x).length}곳)`);

// 인수수수료: 첫 채우기는 FEE_LIMIT과 FEE_PART(몇 번째/몇 조각)로 나눠 돌릴 수 있다
const feeFile = 'data/offer-fees.json', feePrev: FeeFile = existsSync(feeFile) ? json(feeFile).byId : {}, [part, parts] = (process.env.FEE_PART ?? '0/1').split('/').map(Number);
const { applyFinal } = await import('../src/lib/final-terms'), { cleanRecords } = await import('../src/lib/clean');
const feeRecs = cleanRecords(applyFinal(recs, existsSync('data/final-terms.json') ? json('data/final-terms.json').byId : {})).filter((_, i) => i % parts === part);
const fees = await updateFees(feeRecs, feePrev, filings, n => fetchDocument(n, KEY), todayKst(), Number(process.env.FEE_LIMIT ?? 10));
writeFileSync(feeFile, JSON.stringify({ v: 1, byId: Object.fromEntries(Object.entries(fees).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`인수수수료: ${Object.values(fees).filter(x => 'list' in x).length}곳 (읽지 못한 곳 ${Object.values(fees).filter(x => 'none' in x).length}곳)`);

// 평가가액, 할인율, 적용 배수: 정정으로 바뀔 수 있어 공모 중인 회사는 새 신고서마다 다시 읽는다
const valFile = 'data/valuations.json', vals = await updateValuations(feeRecs, existsSync(valFile) ? json(valFile).byId : {}, filings, n => fetchDocument(n, KEY), todayKst());
writeFileSync(valFile, JSON.stringify({ v: 1, byId: Object.fromEntries(Object.entries(vals).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`평가 내용: ${Object.values(vals).filter(x => x.p).length}곳`);
