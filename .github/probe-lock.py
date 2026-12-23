# 프로브: 증권발행실적보고서에서 의무보유 확약기간별 배정 표만 잘라 저장한다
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
        if '미확약' in s: out.append({'pre': strip(t[max(0, m.start() - 1500): m.start()])[-160:], 'xml': slim(m[0])[:30000]})
    return out
def one(d):
    if time.time() - T0 > 1500: return
    t = doc(d['no'])
    json.dump({**d, 'tables': pick(t) if t else None}, open(f"out/lock/{d['key']}.json", 'w', encoding='utf-8'), ensure_ascii=False)
os.makedirs('out/lock', exist_ok=True)
raw = json.load(open('repo/data/raw.json', encoding='utf-8')); rows = []
for d in raw['dart']:
    end = str(int(d['registrationFiled'][:4]) + 1) + d['registrationFiled'][4:]
    c = sorted((x for x in raw['results'] if x['corpCode'] == d['corpCode'] and d['registrationFiled'] <= x['filed'] <= end), key=lambda x: x['rceptNo'])
    if c: rows.append({'name': d['name'], 'key': d['rceptNo'], 'no': c[-1]['rceptNo'], 'filed': c[-1]['filed']})
rows.sort(key=lambda d: d['filed'], reverse=True)
with ThreadPoolExecutor(4) as ex: list(ex.map(one, rows))
print(len(rows), len(os.listdir('out/lock')), round(time.time() - T0))
