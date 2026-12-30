/** 상장한 회사의 마지막 값(배정, 청약·납입일, 인수금액, 확정 뒤 정정)을 data/final-terms.json 에 쌓는다 (DART 무료 API, AI 없음) */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { FinalFile } from '../src/lib/final-terms';
import type { IpoRecord } from '../src/lib/types';
import { addDays, todayKst } from '../src/lib/dates';
import { itemsOf } from './final-docs';
import { loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import { lateFix, oddDemand, rereadDoc, shortAllotment, updateFinalTerms } from './sources/final-terms';
import { offeringOf } from './sources/float';
import type { DartDemandResult, DartOffering } from './sources/types';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 최종 조건 건너뜀'); process.exit(0); }
const file = 'data/final-terms.json', json = (p: string) => JSON.parse(readFileSync(p, 'utf-8')), today = todayKst();
const raw = json('data/raw.json') as { dart: DartOffering[]; results: DartDemandResult[] };
// 수요예측 결과가 아닌 것이 발행실적보고서다
const issues = raw.results.filter(x => x.finalPrice === undefined && x.bids === undefined && x.institutionalCompetition === undefined && (x as { resFix?: number }).resFix === undefined);
const prev: FinalFile = existsSync(file) ? json(file).byId : {};
const recs = withCorpFill(json('data/ipo.json') as IpoRecord[], loadCorpFill()).filter(r => r.corpCode && r.listingType !== 'spac_merger' && ((r.dates.listing && r.dates.listing <= today) || shortAllotment(r)));
const out = await updateFinalTerms(recs, prev, r => {
  const terms = offeringOf(r, raw.dart)?.bandRceptNo, li = r.dates.listing, full = rereadDoc(r, itemsOf(r.id), terms);
  const allot = shortAllotment(r) ? [...new Set([full, terms])].filter((x): x is string => !!x) : undefined;
  if (!li || li > today) return { allot };   // 상장 전에는 빠진 배정만
  return { allot, issue: issues.find(x => x.corpCode === r.corpCode && x.filed <= addDays(li, 5) && x.filed >= addDays(li, -60))?.rceptNo, late: lateFix(itemsOf(r.id), terms, li), demand: oddDemand(r) ? full : undefined };
}, n => fetchDocument(n, KEY), Number(process.env.FINAL_LIMIT ?? 30));
writeFileSync(file, `{"byId":{\n${Object.entries(out).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
const n = (k: string) => Object.values(out).filter(x => k in x).length;
console.log(`최종 조건: 발행실적보고서 ${n('i')}곳(배정 ${n('a')}곳), 확정 뒤 정정 ${n('l')}곳, 수요예측일 재확인 ${n('k')}곳, 빠진 배정 ${n('g')}곳`);
