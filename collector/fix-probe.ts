import { execSync } from 'node:child_process'; import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('out', { recursive: true });
const log = execSync('npx tsx collector/sample-audit.ts', { env: { ...process.env, SAMPLE_N: '100' }, maxBuffer: 1 << 28 }).toString(); writeFileSync('out/log.txt', log); copyFileSync('data/sample-audit.json', 'out/sample-audit.json');
