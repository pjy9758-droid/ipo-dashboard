// 1회 실행: 2016-01-01부터 오늘까지 전부 받는다 (npm run backfill). 이전 data/raw.json은 무시하지 않고 캐시로 쓴다
import { runCollect, fileDeps } from './run';

process.exitCode = await runCollect(fileDeps('2016-01-01'));
