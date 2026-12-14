import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IpoRecord, Meta } from './types';

// 빌드 시에만 쓰인다 (정적 내보내기). 저장소의 data/ 폴더를 읽는다
const read = <T,>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), 'data', f), 'utf-8')) as T;
export const loadRecords = (): IpoRecord[] => read<IpoRecord[]>('ipo.json');
export const loadMeta = (): Meta => read<Meta>('meta.json');
