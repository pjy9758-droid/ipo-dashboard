# 프로브: 신고서에서 유통가능물량·매각제한 표와 그 앞 제목, 관련 문장만 잘라 저장한다 (원문 표의 칸 합침 정보는 남긴다)
import io, json, os, re, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'; T0 = time.time()
def doc(no):
    for i in range(3):
        try:
            b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()
            z = zipfile.ZipFile(io.BytesIO(b)); raw = b''.join(z.read(n) for n in z.namelist())
            for enc in ('utf-8', 'euc-kr', 'cp949'):
                try: return raw.decode(enc)
                except UnicodeDecodeError: pass
            return raw.decode('utf-8', 'replace')
        except zipfile.BadZipFile: return None
        except Exception: time.sleep(2 * (i + 1))
    return None
strip = lambda s: re.sub(r'\s+', ' ', re.sub(r'&nbsp;|&#160;|&cr;', ' ', re.sub(r'<[^>]+>', ' ', s))).strip()
def slim(t):
    t = re.sub(r'<(T[DHUER]|TABLE)\b([^>]*)>', lambda m: '<' + m[1] + ''.join(f' {a.upper()}={v}' for a, v in re.findall(r'\b(rowspan|colspan)\s*=\s*"?(\d+)', m[2], re.I) if v != '1') + '>', t, flags=re.I)
    t = re.sub(r'</?(?!/?(?:T[DHUER]|TABLE)\b)[A-Za-z][^>]*>', '', t)
    return re.sub(r'\s+', ' ', t)
KEY = re.compile(r'유통\s*가능|유통\s*제한|매각\s*제한|보호\s*예수|의무\s*보유')
def pick(t):
    out = []
    for m in re.finditer(r'<TABLE\b.*?</TABLE>', t, re.S | re.I):
        s = strip(m[0])
        if KEY.search(s) and len(re.findall(r'\d{1,3}(?:,\d{3})+', s)) >= 4 and len(s) < 60000:
            out.append({'pre': strip(t[max(0, m.start() - 1500): m.start()])[-250:], 'xml': slim(m[0])[:90000]})
    p = strip(t)
    sent = [p[max(0, x.start() - 160): x.end() + 160] for x in re.finditer(r'유통\s*가능\s*(?:주식|물량)', p) if re.search(r'\d{1,3}(?:,\d{3})+\s*주', p[max(0, x.start() - 160): x.end() + 160])]
    return {'tables': out[-40:], 'sent': sent[-6:]}
ROWS = re.compile(r'<TR\b', re.I)
good = lambda t: len(ROWS.findall(t['xml'])) >= 6 and re.search(r'유통\s*가능', strip(t['xml'])) and re.search(r'(제한|예수|보유|예탁)', strip(t['xml'])) and re.search(r'합\s*계|총\s*계', strip(t['xml']))
def filings(d):
    """이 공모의 신고서·투자설명서를 새 것부터"""
    y = d['filed'].replace('-', ''); end = str(int(y[:4]) + 1) + y[4:]
    for i in range(3):
        try:
            j = json.load(urllib.request.urlopen(f"{API}/list.json?crtfc_key={K}&corp_code={d['corp']}&bgn_de={y}&end_de={end}&pblntf_ty=C&page_count=100", timeout=60))
            return [x['rcept_no'] for x in sorted(j.get('list', []), key=lambda x: x['rcept_no'], reverse=True) if re.search(r'증권신고서|투자설명서', x['report_nm']) and '합병' not in x['report_nm']]
        except Exception: time.sleep(2 * (i + 1))
    return []
def one(d):
    if time.time() - T0 > 3300: return
    res = {'name': d['name'], 'filed': d['filed'], 'seen': []}
    for no in (filings(d) or [d['key']])[:7]:
        t = doc(no)
        if not t: continue
        r = pick(t); r['tables'] = [x for x in r['tables'] if good(x)]; res['seen'].append(no)
        if r['tables']: res.update(r, no=no); break
    json.dump(res, open(f"out/float/{d['key']}.json", 'w', encoding='utf-8'), ensure_ascii=False)
os.makedirs('out/float', exist_ok=True)
rows = json.load(open('repo/.github/float-miss.json', encoding='utf-8'))
with ThreadPoolExecutor(6) as ex: list(ex.map(one, rows))
print(len(rows), len(os.listdir('out/float')), round(time.time() - T0))
