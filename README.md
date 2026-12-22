# 국내 IPO 현황 대시보드

예비심사 청구부터 상장까지 국내 IPO 진행 현황과 2016년 이후 통계를 보여 주는 정적 사이트입니다.
데이터는 KIND(한국거래소 기업공시채널) 공개 화면과 DART Open API에서 평일 4회(한국시간 07:00, 12:00, 16:00, 19:00), 주말 2회(07:00, 19:00) 자동으로 모읍니다.

주소: https://pjy9758-droid.github.io/ipo-dashboard/

## 데이터 출처

| 정보 | 출처 |
|---|---|
| 예비심사 청구·결과, 상장유형, 시장 | KIND 상장예비심사기업 |
| 신고서 제출일, 수요예측·청약 일정, 확정공모가, 공모금액, 상장예정일 | KIND 공모기업 현황 |
| 첫날 종가 | KIND 공모가 대비 주가 |
| 희망 공모가, 주식 수, 인수인 | DART 증권신고서 주요정보 + 공시 원문 |
| 기관 경쟁률, 의무보유 확약 비율 | DART `[발행조건확정]증권신고서` 원문의 수요예측 결과 표 |
| 일반 청약 경쟁률 | DART `증권발행실적보고서` 원문의 청약 및 배정현황 표 |

자세한 요청 형식과 확인 내용은 [docs/sources.md](docs/sources.md).
KIND는 해외 클라우드 일부에서 접속이 막히므로 수집은 GitHub Actions에서만 돌립니다.

## 처음 설정

1. **API 키 등록**: 저장소 Settings → Secrets and variables → Actions → New repository secret
   - `DART_API_KEY`: DART Open API 인증키 (https://opendart.fss.or.kr 에서 발급)
   - 키는 코드·데이터·로그에 남지 않습니다. 채팅이나 이슈에 붙여 넣지 마세요.
2. **Pages 설정**: Settings → Pages → Build and deployment → Source를 **GitHub Actions**로.
3. **과거 데이터 일괄 수집(1회)**: Actions → `backfill` → Run workflow. 2016년부터 오늘까지 모아 `data/`에 커밋합니다 (수십 분~몇 시간).

## 수동 갱신

Actions → `update` → Run workflow. 최근 2년을 다시 받아 `data/`를 갱신하고 사이트를 다시 배포합니다.
수집 중 출처 하나라도 실패하거나 결과가 이상하면(0건, 20% 넘게 줄어듦 등) 이전 데이터를 그대로 두고 작업이 실패로 끝납니다.

## 개발

```bash
npm ci
npm test          # 테스트
npm run dev       # 개발 서버 (data/*.json 을 읽음)
npx next build    # out/ 에 정적 사이트
```

`npm run collect` / `npm run backfill`은 `DART_API_KEY` 환경 변수가 필요하고, KIND 접속이 되는 곳(GitHub Actions)에서만 동작합니다.

## 알려진 한계

- 2016년 무렵 일부 공시는 기관·일반 청약을 합친 표만 있어 일반 청약 경쟁률이 비어 있습니다.
- 공시 원문의 표 모양이 다른 회사는 경쟁률·확약 비율을 읽지 못할 수 있고, 그때 화면에는 `—`로 나옵니다.
- KRX Open API는 쓰지 않습니다 (API별 이용신청 필요, 상장 후 주가는 KIND로 대체).
