# 확정된 데이터 출처 (2026-12-14 실제 응답으로 확인)

확인 방법: GitHub Actions(`probe-sources` 워크플로)에서 실제로 요청하고, 응답을 `probe-data` 브랜치에 저장해 읽었다.
Claude의 작업 환경(클라우드 컨테이너)에서는 KIND가 403으로 막히지만, **GitHub Actions(미국 서버)에서는 열린다.** 그래서 수집은 Actions에서만 돌린다.

## 정보 → 출처

| 정보 | 출처 | 요청 | 필드 |
|---|---|---|---|
| 예비심사 청구일, 결과확정일, 심사결과, 상장유형, 시장, 상장주선인 | **KIND 예비심사기업** | `POST /listinvstg/listinvstgcom.do` (아래) | 표 열: 회사명(시장은 `<img alt>`: 유가증권/코스닥/코넥스), 상장유형, 청구일, 결과확정일, 심사결과, 상장주선인. 행 `onclick="fnDetailView('<bizProcNo>')"` |
| 예비심사 상세 (상장예정주식수, 공모예정주식수, 업종, 감사인) | KIND 예비심사 상세 | `GET /listinvstg/listinvstgcom.do?method=searchListInvstgCorpDetail&bizProcNo=…` | 텍스트 |
| 신고서제출일, 수요예측일정, 청약일정, 납입일, 확정공모가, 공모금액(백만원), 상장예정일, 상장주선인 | **KIND 공모기업** | `POST /listinvstg/pubofrprogcom.do` (아래) | 표 열 순서 그대로. 일정은 `시작<br/> ~ 끝` |
| 공모가, 시초가·첫날 종가와 등락률, 1개월·3개월·6개월·1년 주가 | **KIND 공모가 대비 주가** | `POST /listinvstg/pubprcCmpStkprcByIssue.do` (조회 기간 최대 3년) | 열: 회사명, 주관사, 상장일, 공모가, (수정)공모가, 시가, 등락률, 종가, 등락률, 1개월 주가·등락률 … 1년, 최근거래일 |
| 희망 공모가(증권신고서), 주식 수, 인수인, 청약일, 납입일 | **DART 증권신고서 주요정보(지분증권)** | `GET /api/estkRs.json?corp_code&bgn_de&end_de` | `일반사항.sbd`(청약기일 "YYYY년 MM월 DD일 ~ …"), `pymd`(납입일), `증권의종류.stkcnt`·`slprc`(모집가액)·`slta`(모집총액), `인수인정보.actnmn`(인수인)·`udtcnt` |
| 증권신고서 목록 (회사 고유번호 찾기) | DART 공시검색 | `GET /api/list.json?pblntf_detail_ty=C001&bgn_de&end_de&page_count=100` | `corp_code`, `corp_name`, `report_nm`, `rcept_no`, `rcept_dt` |
| 기관 수요예측 경쟁률, 의무보유확약 비율, 일반청약 경쟁률 | **미확정** | KIND 공모기업 상세는 프레임만 반환(내용 없음). △ DART `[발행조건확정]` 정정신고서·증권발행실적보고서 원문(`/api/document.xml`)에서 추출 예정 | 추가 확인 필요 |
| 시세 (상장 후 주가) | KRX Open API 일별매매정보 | `GET https://data-dbg.krx.co.kr/svc/apis/sto/stk_bydd_trd?basDd=` 헤더 `AUTH_KEY` | **현재 401 "Unauthorized API Call"**: 키는 있으나 API별 이용신청이 필요한 것으로 보임(△). KIND 공모가 대비 주가로 대부분 대체 가능 |

👌 KRX Open API 공식 서비스 목록(openapi.krx.co.kr → 서비스 목록)에는 지수·주식 시세·종목기본정보·ETF·채권·파생·일반상품만 있고, **예비심사·수요예측 데이터는 없다.**

## KIND 요청 형식

공통: `Content-Type: application/x-www-form-urlencoded`, 브라우저 User-Agent, `Referer` = 같은 주소. 요청 사이 최소 1초(현재 2초).

예비심사기업:
```
method=searchListInvstgCorpSub  forward=listinvstgcom_sub
currentPageSize=100  pageIndex=1  orderMode=2  orderStat=D  marketType=(빈값=전체, 1=유가, 2=코스닥)
listTypeArrStr=01|02|03|04|05|06|07|   (01 신규상장, 02 이전상장, 03|04|05 재상장, 06 스팩 존속합병, 07 스팩 소멸합병)
invstgRsltArrStr=01|02|03|04|05|08|07|06|  (01 청구서접수, 02 심사승인, 03 심사미승인, 04 심사철회, 05 공모철회, 08 상장철회, 07 승인효력기간만료, 06 상장승인)
fromDate=YYYY-MM-DD  toDate=YYYY-MM-DD  (청구일 기준)  searchCorpName=
```
공모기업: `method=searchPubofrProgComSub forward=pubofrprogcom_sub orderMode=1 orderStat=D` + 기간(신고서제출일 기준), 페이지 크기 동일.
공모가 대비 주가: `method=pubprcCmpStkprcByIssueSub forward=pubprcCmpStkprcByIssue_sub` + 기간(상장일 기준, 3년 이내).

전체 건수: 응답의 `전체 <em>N</em>건`. N > 100이면 `pageIndex`를 늘린다.

2016년 조회도 동작함 (2016-01-01~06-30 예비심사 64건 확인).

## 상장유형 구분 (필터용)

KIND 상장유형 문자열 → 우리 분류:
- `신규상장` → 회사명에 스팩/기업인수목적이면 `spac`, 리츠/부동산투자회사면 `reit`, 아니면 `general`
- `이전상장` → `transfer`
- `스팩 존속합병`, `스팩 소멸합병` → `spac_merger`
- `재상장` → `general` (Claude 판단, 필터 항목 추가는 사용자 확인 필요)

## 이용 조건

- `kind.krx.co.kr/robots.txt`는 웹 방화벽 차단 페이지를 반환해 확인하지 못했다.
- 하루 2회, 요청 간격 2초, 필요한 페이지만 요청한다.
