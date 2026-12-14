# 국내 IPO 현황 대시보드 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DART Open API, KRX Open API, KIND 공개 웹 페이지에서 IPO 데이터를 하루 2회 모아 예비심사부터 상장까지의 현황과 2016년 이후 통계를 보여주는 공개 정적 사이트를 만든다.

**Architecture:** 수집기(TypeScript, Node)가 GitHub Actions에서 실행되어 세 출처를 읽고 기업 단위 `IpoRecord[]`로 합쳐 `data/*.json`에 저장·커밋한다. Next.js 정적 내보내기가 이 JSON을 빌드 시 읽어 페이지를 만들고, 필터(시장·상장유형·기간)에 따른 통계는 브라우저에서 같은 순수 함수로 계산한다. GitHub Pages에 배포한다.

**Tech Stack:** Node 22, TypeScript, Next.js(App Router, `output: 'export'`), Vitest, cheerio(KIND HTML 파싱), CSS Modules + Pretendard, 차트는 단순 막대라 직접 그림(필요 시 Recharts), GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-14-ipo-dashboard-design.md`

## Global Constraints

- 데이터 출처: DART Open API, KRX Open API, 두 API에 없는 정보는 KIND 공개 웹 페이지. 토스증권 사용 안 함.
- 갱신: 하루 2회, 한국시간 07:00, 19:00 (cron `0 22 * * *`, `0 10 * * *` UTC).
- 통계 기간: 2016년 1월부터.
- 상장 유형 필터: 스팩, 리츠, 이전상장, 스팩합병을 각각 켜고 끌 수 있음. 파이프라인·통계·기업 목록이 같은 필터를 따름.
- 저장소: `pjy9758-droid/ipo-dashboard` (공개), GitHub Pages 기본 주소 → Next.js `basePath: '/ipo-dashboard'`.
- API 키(`DART_API_KEY`, `KRX_API_KEY`)는 GitHub Actions 비밀값으로만 사용. 코드·데이터 파일·로그에 키를 남기지 않음.
- 화면 맨 위에 마지막 갱신 시각 항상 표시.
- 수집 실패 시 이전 데이터 유지, 작업은 실패(exit code 1)로 끝남.
- 출처 간 매칭 안 된 항목은 `data/unmatched.json`에 남김.
- 날짜는 모두 한국시간 기준 `YYYY-MM-DD` 문자열.
- KIND 요청 사이에 최소 1초 간격.

## Review Focus

1. **아직 값이 없는 항목** (수요예측 전이라 경쟁률 없음, 공모가 미확정): 통계에서 0으로 세지 않고 제외, 화면에는 `—` 표시. → Task 4, Task 8 테스트.
2. **철회 후 재청구한 같은 회사**: 청구일이 다르면 별개 기록으로 남아야 하며 하나로 합쳐지면 안 됨. → Task 6 테스트.
3. **출처마다 다른 회사명 표기** (`㈜`, `주식회사`, 공백, `(주)`, 영문 대소문자): 같은 회사로 매칭. → Task 6 테스트.
4. **KIND 화면 구조 변경 / 빈 결과**: 행이 0개거나 필수 열이 없으면 예외, 이전 데이터 유지. → Task 5, Task 7 테스트.
5. **한국시간 날짜 경계**: Actions는 UTC로 돌아가므로 "오늘"과 단계 판정은 KST 기준. 예: UTC 2026-12-14T22:30 은 KST 2026-12-15. → Task 3 테스트.

---

## File Structure

```
ipo-dashboard/
  package.json, tsconfig.json, next.config.ts, vitest.config.ts
  src/lib/
    types.ts          도메인 타입 (IpoRecord 등)
    dates.ts          KST 날짜 유틸
    stage.ts          기록 → 현재 단계 판정
    stats.ts          필터·통계 순수 함수 (수집기와 화면이 공유)
    data.ts           빌드 시 data/*.json 읽기
  collector/
    http.ts           재시도·간격 있는 fetch
    normalize.ts      회사명 정규화, 상장유형 분류
    sources/dart.ts   DART API → DartOffering[]
    sources/krx.ts    KRX API → KrxListing[], 시세
    sources/kind.ts   KIND HTML → KindPreReview[], KindOfferResult[]
    merge.ts          출처 합치기 → IpoRecord[] + unmatched
    validate.ts       수집 결과 이상 여부 검사
    run.ts            정기 수집 진입점
    backfill.ts       2016년~ 일괄 수집 진입점 (1회)
  tests/fixtures/     Task 2에서 저장한 실제 응답
  tests/**            Vitest 테스트
  src/app/
    layout.tsx, page.tsx (메인 대시보드)
    company/[id]/page.tsx (기업 상세)
  src/components/
    FilterBar.tsx, Pipeline.tsx, StatsPanel.tsx, CompanyTable.tsx, LastUpdated.tsx
  data/ipo.json, data/meta.json, data/unmatched.json
  .github/workflows/update.yml
```

---

### Task 1: 프로젝트 뼈대와 도메인 타입

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`, `src/lib/types.ts`, `src/lib/dates.ts`, `data/ipo.json`(`[]`), `data/meta.json`, `data/unmatched.json`(`[]`)
- Test: `tests/lib/dates.test.ts`

**Interfaces:**
- Produces (`src/lib/types.ts`):
```ts
export type Market = 'KOSPI' | 'KOSDAQ' | 'KONEX';
export type ListingType = 'general' | 'spac' | 'reit' | 'transfer' | 'spac_merger';
export type Stage = 'pre_review' | 'approved' | 'filed' | 'demand_forecast'
  | 'subscription' | 'listing_scheduled' | 'listed' | 'rejected' | 'withdrawn';
export type ReviewOutcome = 'approved' | 'rejected' | 'withdrawn';
export interface IpoRecord {
  id: string;                    // Task 6 makeRecordId
  name: string; market: Market; listingType: ListingType;
  corpCode?: string; stockCode?: string;
  dates: { preReviewFiled?: string; reviewResult?: string; registrationFiled?: string;
    demandForecastStart?: string; demandForecastEnd?: string;
    subscriptionStart?: string; subscriptionEnd?: string; listing?: string };
  reviewOutcome?: ReviewOutcome;
  offer: { priceBandLow?: number; priceBandHigh?: number; finalPrice?: number;
    shares?: number; amountKrw?: number; underwriters: string[] };
  results: { institutionalCompetition?: number; retailCompetition?: number; lockupRatio?: number };
  prices: { firstDayClose?: number };
  links: { dart?: string; kind?: string };
}
export interface Meta { updatedAt: string; sources: Record<'dart'|'krx'|'kind', { ok: boolean; count: number; error?: string }> }
export interface Filter { markets: Market[]; types: ListingType[]; from: string; to: string }
```
- Produces (`src/lib/dates.ts`): `todayKst(now?: Date): string`, `toKstDate(iso: string): string`, `daysBetween(a: string, b: string): number`, `normalizeDate(raw: string): string` (입력 `2026.12.14`, `20261214`, `2026-12-14` → `2026-12-14`)

- [ ] **Step 1:** `git init`, Next.js·TypeScript·Vitest·cheerio·pretendard 설치, `next.config.ts`에 `output: 'export'`, `basePath: '/ipo-dashboard'`, `images: { unoptimized: true }`. 설계 문서와 이 계획을 첫 커밋에 포함.
- [ ] **Step 2: 실패하는 테스트 작성** `tests/lib/dates.test.ts`
```ts
expect(todayKst(new Date('2026-12-14T22:30:00Z'))).toBe('2026-12-15');
expect(todayKst(new Date('2026-12-14T14:59:00Z'))).toBe('2026-12-14');
expect(normalizeDate('2026.12.14')).toBe('2026-12-14');
expect(normalizeDate('20261214')).toBe('2026-12-14');
expect(daysBetween('2026-01-01', '2026-03-01')).toBe(59);
```
- [ ] **Step 3:** `npx vitest run tests/lib/dates.test.ts` → FAIL
- [ ] **Step 4:** `src/lib/types.ts`, `src/lib/dates.ts` 구현 (Intl `timeZone: 'Asia/Seoul'` 사용)
- [ ] **Step 5:** `npx vitest run` → PASS, `npx next build` → 빈 페이지로 성공
- [ ] **Step 6:** 커밋 `chore: scaffold project and domain types`

---

### Task 2: 실제 출처 확인과 테스트용 응답 저장 (네트워크 필요)

**선행 조건:** 작업 환경에서 `opendart.fss.or.kr`, `openapi.krx.co.kr`(및 KRX API 실제 호출 주소), `kind.krx.co.kr` 접속 허용. 사용자에게 받은 키는 환경 변수로만 사용.

**Files:**
- Create: `docs/sources.md`, `tests/fixtures/dart/*.json`, `tests/fixtures/krx/*.json`, `tests/fixtures/kind/*.html`

- [ ] **Step 1:** KRX Open API 서비스 목록에서 (a) 상장예비심사 청구·결과 (b) 수요예측·청약 경쟁률·확약 비율 (c) 일별 시세 (d) 신규상장 종목 정보 제공 여부 확인. 있는 것은 KRX, 없는 것은 KIND 페이지로 결정.
- [ ] **Step 2:** DART: `list.json`(발행공시 `pblntf_ty=C`)과 증권신고서 지분증권 주요정보 API의 파라미터, 응답 필드, 조회 기간 제한, 호출 한도 확인. △ 기간 제한이 있으면 수집 창 크기를 기록.
- [ ] **Step 3:** KIND: 예비심사 청구·결과 목록 페이지, 공모 결과(경쟁률·확약) 페이지의 요청 주소·파라미터·표 구조 확인. 2016년 과거 조회가 되는지 확인. 이용 조건(robots.txt, 이용약관) 확인 후 `docs/sources.md`에 기록.
- [ ] **Step 4:** 각 출처에서 실제 응답을 2개 이상(정상, 결과 없음) 저장. 키·개인정보가 응답에 없는지 확인 후 `tests/fixtures/`에 저장.
- [ ] **Step 5:** `docs/sources.md`에 설계 문서 5.1.1 표의 확정본(정보 → 출처 → 주소 → 필드명)과 스팩·리츠·이전상장·스팩합병을 구분할 수 있는 필드를 기록.
- [ ] **Step 6:** 사용자에게 확정된 출처 표를 보고. KRX·KIND 어디에도 없는 항목이 있으면 여기서 멈추고 결정을 받는다.
- [ ] **Step 7:** 커밋 `docs: record confirmed data sources and fixtures`

---

### Task 3: 단계 판정

**Files:**
- Create: `src/lib/stage.ts`
- Test: `tests/lib/stage.test.ts`

**Interfaces:**
- Consumes: `IpoRecord`, `Stage` (Task 1), `todayKst`
- Produces: `currentStage(r: IpoRecord, today: string): Stage`

규칙 (위에서부터 처음 맞는 것): `reviewOutcome==='withdrawn'` → withdrawn, `'rejected'` → rejected, `listing <= today` → listed, `subscriptionEnd < today` 또는 (`listing` 있고 `> today`) → listing_scheduled, `subscriptionStart <= today` → subscription, `demandForecastStart <= today` → demand_forecast, `registrationFiled` → filed, `reviewOutcome==='approved'` → approved, 그 외 → pre_review.

- [ ] **Step 1: 실패하는 테스트** — 각 규칙 하나씩 + 경계값:
```ts
expect(currentStage(rec({ dates: { listing: '2026-12-14' } }), '2026-12-14')).toBe('listed');
expect(currentStage(rec({ dates: { subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15' } }), '2026-12-15')).toBe('subscription');
expect(currentStage(rec({ reviewOutcome: 'withdrawn', dates: { registrationFiled: '2026-11-01' } }), '2026-12-14')).toBe('withdrawn');
expect(currentStage(rec({}), '2026-12-14')).toBe('pre_review');
```
- [ ] **Step 2:** `npx vitest run tests/lib/stage.test.ts` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** 커밋 `feat: derive IPO stage from record dates`

---

### Task 4: 필터와 통계 함수

**Files:**
- Create: `src/lib/stats.ts`
- Test: `tests/lib/stats.test.ts`

**Interfaces:**
- Consumes: `IpoRecord`, `Filter`, `currentStage`, `daysBetween`
- Produces:
```ts
applyFilter(records: IpoRecord[], f: Filter): IpoRecord[]   // 기간은 preReviewFiled ?? registrationFiled ?? listing 기준
pipelineCounts(records: IpoRecord[], today: string): Record<Stage, number>
monthlyFilingsAndApprovals(records: IpoRecord[]): { month: string; market: Market; filed: number; approved: number }[]
avgReviewDays(records: IpoRecord[]): number | null           // preReviewFiled~reviewResult, 둘 다 있는 것만
outcomeRates(records: IpoRecord[]): { approved: number; rejected: number; withdrawn: number } // 결과 있는 것 기준 비율 0~1
avgInstitutionalCompetition(records: IpoRecord[]): number | null
aboveBandRatio(records: IpoRecord[]): number | null           // finalPrice >= priceBandHigh 비율
totalOfferAmount(records: IpoRecord[]): number
avgFirstDayReturn(records: IpoRecord[]): number | null        // firstDayClose / finalPrice - 1
```
값이 없는 기록은 해당 통계에서 제외하고, 대상이 0건이면 `null`.

- [ ] **Step 1: 실패하는 테스트** (Review Focus 1 포함):
```ts
// 경쟁률 없는 기록은 평균에서 제외
expect(avgInstitutionalCompetition([c(1000), c(500), c(undefined)])).toBe(750);
expect(avgInstitutionalCompetition([c(undefined)])).toBeNull();
// 스팩 필터 끄면 제외
expect(applyFilter([spac, general], { ...all, types: ['general'] })).toEqual([general]);
// 밴드 상단 이상
expect(aboveBandRatio([band(10000, 12000, 12000), band(10000, 12000, 11000)])).toBe(0.5);
expect(avgFirstDayReturn([ret(10000, 20000)])).toBe(1);
expect(outcomeRates([o('approved'), o('approved'), o('withdrawn'), o(undefined)])).toEqual({ approved: 2/3, rejected: 0, withdrawn: 1/3 });
```
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** 커밋 `feat: filter and statistics functions`

---

### Task 5: 출처별 수집기 (DART, KRX, KIND)

**Files:**
- Create: `collector/http.ts`, `collector/sources/dart.ts`, `collector/sources/krx.ts`, `collector/sources/kind.ts`
- Test: `tests/collector/dart.test.ts`, `tests/collector/krx.test.ts`, `tests/collector/kind.test.ts`

**Interfaces:**
- Consumes: Task 2의 `docs/sources.md`(주소·필드명), fixtures, `normalizeDate`
- Produces:
```ts
// http.ts
fetchText(url: string, opts?: { minIntervalMs?: number; retries?: number }): Promise<string> // 기본 retries 3, 지수 백오프
// dart.ts
export interface DartOffering { corpCode: string; name: string; rceptNo: string; registrationFiled: string;
  priceBandLow?: number; priceBandHigh?: number; finalPrice?: number; shares?: number;
  underwriters: string[]; subscriptionStart?: string; subscriptionEnd?: string; demandForecastStart?: string; demandForecastEnd?: string }
parseDartOfferings(json: unknown): DartOffering[]
fetchDartOfferings(from: string, to: string, key: string): Promise<DartOffering[]>
// krx.ts
export interface KrxListing { stockCode: string; name: string; market: Market; listing: string; securityKind?: string }
parseKrxListings(json: unknown): KrxListing[]
fetchKrxListings(from: string, to: string, key: string): Promise<KrxListing[]>
fetchKrxClose(stockCode: string, date: string, key: string): Promise<number | undefined>
// kind.ts (Task 2에서 KRX API로 확보된 항목은 이 파일 대신 krx.ts에 같은 반환형으로 구현)
export interface KindPreReview { name: string; market: Market; preReviewFiled: string; reviewResult?: string; outcome?: ReviewOutcome; kindUrl?: string; typeHint?: string }
export interface KindOfferResult { name: string; institutionalCompetition?: number; retailCompetition?: number; lockupRatio?: number }
parseKindPreReviews(html: string): KindPreReview[]   // 필수 열이 없으면 throw new Error('KIND layout changed: ...')
parseKindOfferResults(html: string): KindOfferResult[]
fetchKindPreReviews(from: string, to: string): Promise<KindPreReview[]>   // 요청 간격 1000ms
fetchKindOfferResults(from: string, to: string): Promise<KindOfferResult[]>
```
- 파싱 함수는 순수 함수, 네트워크 함수는 얇게. 테스트는 파싱 함수만, fixtures로.
- 숫자 파싱: `1,234.56:1` → 1234.56, `12,000원` → 12000, `-`·빈칸 → undefined.

- [ ] **Step 1: 실패하는 테스트** — 출처마다: fixture 파싱 결과 건수와 첫 행 필드값(Task 2에서 저장한 fixture의 실제 값으로 작성), 결과 없음 fixture → `[]`, KIND는 열 하나를 지운 HTML → `toThrow('KIND layout changed')` (Review Focus 4).
- [ ] **Step 2:** `npx vitest run tests/collector` → FAIL
- [ ] **Step 3:** `http.ts`, 세 출처 구현. 키는 쿼리에 넣되 오류 메시지·로그에는 주소에서 키를 지우고 출력.
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** 커밋 `feat: DART, KRX, KIND collectors`

---

### Task 6: 회사명 정규화, 상장유형 분류, 출처 합치기

**Files:**
- Create: `collector/normalize.ts`, `collector/merge.ts`
- Test: `tests/collector/normalize.test.ts`, `tests/collector/merge.test.ts`

**Interfaces:**
- Consumes: `DartOffering`, `KrxListing`, `KindPreReview`, `KindOfferResult`, `IpoRecord`
- Produces:
```ts
normalizeName(name: string): string
classifyListingType(name: string, hint?: string): ListingType
makeRecordId(key: string, firstDate: string): string   // `${key}-${YYYYMMDD}`; key = corpCode ?? 'n' + sha1(normalizeName).slice(0,8)
mergeSources(input: { preReviews: KindPreReview[]; offerings: DartOffering[]; listings: KrxListing[];
  results: KindOfferResult[]; closes: Record<string, number> }): { records: IpoRecord[]; unmatched: { source: string; name: string; date: string }[] }
```
- 매칭: 정규화한 이름이 같고, 날짜 순서가 맞는 것(예심청구일 ≤ 신고서 제출일 ≤ 상장일, 청구 후 2년 이내). 같은 이름의 예심 청구가 여러 번이면 각 신고서는 그 직전 청구에 붙는다.
- 분류: 이름에 `스팩` 또는 `기업인수목적` → spac; `리츠`·`REIT`·`부동산투자회사` → reit; hint에 이전상장 → transfer; hint에 스팩합병 → spac_merger; 그 외 general. (Task 2에서 확인한 구분 필드가 있으면 그 필드를 우선 사용)

- [ ] **Step 1: 실패하는 테스트** (Review Focus 2, 3):
```ts
expect(normalizeName('㈜에이비씨 ')).toBe(normalizeName('주식회사 에이비씨'));
expect(normalizeName('(주)ABC')).toBe(normalizeName('abc'));
expect(classifyListingType('엔에이치스팩30호')).toBe('spac');
expect(classifyListingType('제이알글로벌리츠')).toBe('reit');
// 철회 후 재청구 → 기록 2개, 신고서는 두 번째 청구에 붙음
const { records } = mergeSources({ preReviews: [pr('에이비씨','2024-03-01','withdrawn'), pr('에이비씨','2025-06-01','approved')],
  offerings: [off('에이비씨','2025-09-01')], listings: [], results: [], closes: {} });
expect(records).toHaveLength(2);
expect(records.find(r => r.dates.preReviewFiled === '2025-06-01')!.dates.registrationFiled).toBe('2025-09-01');
// 매칭 안 된 상장 → unmatched에 남음
```
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** 커밋 `feat: normalize names and merge sources into records`

---

### Task 7: 수집 실행, 검증, 일괄 수집

**Files:**
- Create: `collector/validate.ts`, `collector/run.ts`, `collector/backfill.ts`
- Modify: `package.json` (scripts `collect`, `backfill`)
- Test: `tests/collector/validate.test.ts`, `tests/collector/run.test.ts`

**Interfaces:**
- Consumes: Task 5 fetch 함수들, `mergeSources`, `Meta`
- Produces:
```ts
validateRecords(next: IpoRecord[], prev: IpoRecord[]): void  // throw if next.length===0 && prev.length>0, 또는 next.length < prev.length * 0.8
runCollect(deps: { fetchers; readPrev(): IpoRecord[]; write(files: { ipo; meta; unmatched }): void; now(): Date }): Promise<void>
```
- `run.ts`: 최근 2년 창을 다시 수집해 이전 데이터 중 그 창 밖 기록과 합침 → 검증 → 통과 시에만 `data/*.json` 쓰기. 출처 하나라도 실패하면 이전 파일 그대로, `process.exitCode = 1`.
- `backfill.ts`: 2016-01-01부터 오늘까지 Task 2에서 확인한 창 크기로 나눠 수집, 같은 `mergeSources` 사용. 1회 수동 실행.
- `npm run collect` = `tsx collector/run.ts`, `npm run backfill` = `tsx collector/backfill.ts`

- [ ] **Step 1: 실패하는 테스트** (Review Focus 4):
```ts
expect(() => validateRecords([], [r1])).toThrow();
// fetcher 하나가 throw → write 호출 안 됨, exitCode 1
// 정상 → write 호출, meta.updatedAt = now() ISO, sources.kind.count = 건수
```
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현 (deps 주입으로 네트워크 없이 테스트)
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** 실제 키로 `npm run backfill` 1회 실행. `data/ipo.json` 건수와 `data/unmatched.json` 건수를 사용자에게 보고. 2016~2025 연도별 상장 건수를 KRX 공식 통계 또는 언론 보도와 비교해 차이를 보고.
- [ ] **Step 6:** 커밋 `feat: collect runner with validation and backfill` (+ 수집된 `data/*.json`)

---

### Task 8: 메인 대시보드 화면

**Files:**
- Create: `src/lib/data.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/FilterBar.tsx`, `src/components/Pipeline.tsx`, `src/components/StatsPanel.tsx`, `src/components/CompanyTable.tsx`, `src/components/LastUpdated.tsx`
- Test: `tests/components/dashboard.test.tsx` (Vitest + Testing Library, jsdom)

**Interfaces:**
- Consumes: `applyFilter`, `pipelineCounts`, 통계 함수들, `currentStage`, `todayKst`
- Produces: `loadRecords(): IpoRecord[]`, `loadMeta(): Meta` (빌드 시 `data/` 읽기)

화면 구성 (설계 문서 5.2, 확정 시안 배치로 표현):
- 맨 위 `LastUpdated`: `마지막 갱신: YYYY-MM-DD HH:mm (KST)`, 출처 중 `ok:false`가 있으면 "일부 출처 수집 실패" 경고.
- `FilterBar`: 시장 3개, 상장유형 5개(일반·스팩·리츠·이전상장·스팩합병) 체크박스, 기간(기본 2016-01 ~ 오늘). 필터 상태는 URL 쿼리에 저장.
- `Pipeline`: 예비심사 중 → 승인 → 신고서 제출 → 수요예측 → 청약 → 상장예정, 이번 달 미승인·철회 건수.
- `Headline`: 한 문장 요약 생성 `makeHeadline(counts, upcoming): string` (진행 중 수요예측·청약이 있으면 건수 문장, 없으면 가장 가까운 다음 일정 문장)
- `WeekSchedule`: 오늘(KST)부터 그 주 금요일까지 날짜별 일정(수요예측·청약·납입·상장)
- `StatsPanel`: 오른쪽 "올해 IPO 시장" 숫자 목록 + 본문 아래 월별 청구/승인 추이(시장별), 평균 심사 소요일, 승인·미승인·철회율, 평균 기관 경쟁률, 밴드 상단 이상 비율, 공모금액 합계, 첫날 평균 수익률. `null`은 `—`.
- `CompanyTable`: 단계별 탭, 행 클릭 → `/company/{id}`.

- [ ] **Step 1: 실패하는 테스트**:
```ts
// 스팩 체크 해제 → 파이프라인 숫자와 표에서 스팩 사라짐
// 경쟁률 없는 기록만 있을 때 평균 경쟁률 칸이 '—'
// meta.sources.kind.ok=false → '일부 출처 수집 실패' 표시
```
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현. 배치와 시각 스타일은 **`docs/design-reference/확정시안.png`·`확정시안.html`과 README의 "디자인 결정"**을 따른다 (사용자 승인). 기성 디자인 시스템 없이 CSS Modules + CSS 변수, 글꼴 Pretendard(npm). 한 문장 요약 → 파이프라인 가로 흐름 → 2단(목록 + 이번 주 일정·시장 숫자) → 해석 제목 차트. 강조 `#c8283e`, 상승 `#f04452`.
- [ ] **Step 4:** → PASS, `npx next build` 성공
- [ ] **Step 5:** 개발 서버에서 화면 캡처해 사용자에게 공유
- [ ] **Step 6:** 커밋 `feat: main IPO dashboard`

---

### Task 9: 기업 상세 페이지

**Files:**
- Create: `src/app/company/[id]/page.tsx`
- Test: `tests/components/company.test.tsx`

**Interfaces:**
- Consumes: `loadRecords`, `currentStage`
- Produces: `generateStaticParams()` → 모든 `record.id`

배치·스타일: `docs/design-reference/README.md`.

내용 (설계 문서 5.2): 단계별 일정, 공모 개요(밴드·확정가·주식수·공모금액·주관사·시장), 수요예측·청약 결과(경쟁률·확약 비율), 상장 후 주가(공모가 대비 수익률), DART·KIND 원문 링크. 값 없는 칸은 `—`.

- [ ] **Step 1: 실패하는 테스트**: 모든 필드 있는 기록 → 수익률 `+100.0%` 표시, 값 없는 기록 → `—`, 링크 `href`가 기록의 `links.dart`.
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS, `npx next build`로 `out/company/*` 생성 확인
- [ ] **Step 5:** 커밋 `feat: company detail page`

---

### Task 10: 자동 갱신과 배포

**Files:**
- Create: `.github/workflows/update.yml`, `README.md`

**Interfaces:**
- Consumes: `npm run collect`, `npx next build`

워크플로:
- 트리거: `schedule` (`0 22 * * *`, `0 10 * * *`), `workflow_dispatch`, `push` to `main`.
- 작업 1 collect (schedule·dispatch만): `npm ci` → `npm run collect` (env `DART_API_KEY`, `KRX_API_KEY` from secrets) → `data/` 변경 시 커밋·푸시. 실패하면 워크플로 실패로 끝나고 배포 안 함.
- 작업 2 deploy: `npm ci` → `npx vitest run` → `npx next build` → `actions/upload-pages-artifact` (`out/`) → `actions/deploy-pages`.
- 권한: `contents: write`, `pages: write`, `id-token: write`.

- [ ] **Step 1:** 워크플로와 README(키 등록 방법, 수동 실행 방법, 일괄 수집 방법) 작성
- [ ] **Step 2:** 저장소 `pjy9758-droid/ipo-dashboard`(공개) 생성·푸시. 사용자가 Settings → Secrets에 `DART_API_KEY`, `KRX_API_KEY` 등록, Settings → Pages에서 소스를 GitHub Actions로 설정.
- [ ] **Step 3:** `workflow_dispatch`로 1회 실행 → 성공, `https://pjy9758-droid.github.io/ipo-dashboard/` 접속해 갱신 시각 확인
- [ ] **Step 4:** 로그에 키가 찍히지 않았는지 확인
- [ ] **Step 5:** 커밋 `ci: scheduled collection and GitHub Pages deploy`
