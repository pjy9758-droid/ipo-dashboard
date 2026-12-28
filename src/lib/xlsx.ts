/** 외부 라이브러리 없이 엑셀 파일(xlsx)을 만든다: 시트 XML 몇 개를 zip으로 묶은 것 */
export type Cell = string | number | null | undefined;
export type Kind = 'text' | 'int' | 'num' | 'pct' | 'date';
/** 칸: 이름, 값의 종류, 너비(글자 수). 비율은 0.123, 날짜는 2026-12-23 으로 넣는다 */
export type Col = [title: string, kind?: Kind, width?: number];
export interface Sheet { name: string; cols: Col[]; rows: Cell[][] }

const STYLE: Record<Kind, number> = { text: 0, int: 2, num: 3, pct: 4, date: 5 };
const WIDTH: Record<Kind, number> = { text: 16, int: 12, num: 12, pct: 12, date: 11 };
// 엑셀이 읽지 못하는 제어 문자는 버린다
const esc = (x: string) => x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** 엑셀 날짜: 1899-12-30부터 센 날 */
const serial = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);
/** 시트 이름에 못 쓰는 글자를 빼고 31자까지 */
const sheetName = (x: string) => x.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31);

function cell(v: Cell, kind: Kind, ref: string): string {
  if (v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return '';
  if (typeof v === 'number') return `<c r="${ref}" s="${STYLE[kind]}"><v>${v}</v></c>`;
  if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return `<c r="${ref}" s="${STYLE.date}"><v>${serial(v)}</v></c>`;
  return `<c r="${ref}"${kind === 'text' ? '' : ' s="6"'} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const decimals = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** 값은 끝자리까지 담고 보이는 것은 소수점 첫째 자리까지. 숫자 칸은 보이는 글자 중 가장 긴 것이 들어가는 너비로 (좁으면 엑셀이 ####로 가린다) */
function width(rows: Cell[][], i: number, kind: Kind, w = WIDTH[kind]): number {
  if (kind === 'text' || kind === 'date') return w;
  let n = w; for (const r of rows) { const v = r[i]; if (typeof v === 'number' && Number.isFinite(v)) n = Math.max(n, decimals.format(kind === 'pct' ? v * 100 : v).length + 3); }
  return n;
}

function sheetXml({ cols, rows }: Sheet): string {
  const last = colName(cols.length - 1);
  return `${HEAD}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${cols.map(([, k = 'text', w], i) => `<col min="${i + 1}" max="${i + 1}" width="${width(rows, i, k, w)}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData><row r="1">${cols.map(([t], i) => `<c r="${colName(i)}1" s="1" t="inlineStr"><is><t>${esc(t)}</t></is></c>`).join('')}</row>`
    + rows.map((r, y) => `<row r="${y + 2}">${cols.map(([, k = 'text'], x) => cell(r[x], k, `${colName(x)}${y + 2}`)).join('')}</row>`).join('')
    + `</sheetData><autoFilter ref="A1:${last}${rows.length + 1}"/></worksheet>`;
}

/** 엑셀 파일을 이루는 글 파일들 */
export function xlsxParts(sheets: Sheet[]): Record<string, string> {
  const ids = sheets.map((_, i) => i + 1);
  return {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ids.map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets.map((x, i) => `<sheet name="${esc(sheetName(x.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ids.map(i => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId${ids.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="yy\\.mm\\.dd"/></numFmts>`
      + '<fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font></fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF0F3"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + `<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>${[3, 164, 165, 166].map(n => `<xf numFmtId="${n}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(sheets.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(x)])),
  };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

async function deflate(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;   // 옛 브라우저는 줄이지 않고 담는다
  const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter();
  void w.write(b); void w.close();
  const out: Uint8Array[] = [], r = cs.readable.getReader();
  for (let x = await r.read(); !x.done; x = await r.read()) out.push(x.value);
  return concat(out);
}
function concat(xs: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(xs.reduce((a, x) => a + x.length, 0)); let at = 0;
  for (const x of xs) { out.set(x, at); at += x.length; }
  return out;
}

export async function buildXlsx(sheets: Sheet[]): Promise<Uint8Array<ArrayBuffer>> {
  const enc = new TextEncoder(), body: Uint8Array[] = [], dir: Uint8Array[] = []; let at = 0, n = 0;
  for (const [path, text] of Object.entries(xlsxParts(sheets))) {
    const name = enc.encode(path), raw = Uint8Array.from(enc.encode(text)), small = await deflate(raw), data = small ?? raw;
    // 앞머리와 목차가 같이 쓰는 26바이트: 버전, 표시(UTF-8), 압축 방식, 시각(1980-01-01), 검사값, 크기, 이름 길이
    const meta = new DataView(new ArrayBuffer(26));
    meta.setUint16(0, 20, true); meta.setUint16(2, 0x800, true); meta.setUint16(4, small ? 8 : 0, true); meta.setUint16(8, 0x21, true);
    meta.setUint32(10, crc32(raw), true); meta.setUint32(14, data.length, true); meta.setUint32(18, raw.length, true); meta.setUint16(22, name.length, true);
    const m = new Uint8Array(meta.buffer), tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, at, true);
    const local = concat([Uint8Array.of(0x50, 0x4b, 3, 4), m, name, data]);
    body.push(local); dir.push(concat([Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), m, new Uint8Array(tail.buffer), name]));
    at += local.length; n++;
  }
  const d = concat(dir), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, n, true); end.setUint16(10, n, true); end.setUint32(12, d.length, true); end.setUint32(16, at, true);
  return concat([...body, d, new Uint8Array(end.buffer)]);
}

/** 파일로 내려받기 */
export async function saveXlsx(file: string, sheets: Sheet[]): Promise<void> {
  const url = URL.createObjectURL(new Blob([await buildXlsx(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = `${file}.xlsx`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
