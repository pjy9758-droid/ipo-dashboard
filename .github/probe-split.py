# 프로브: 공모가 있는 상장사의 신주모집·구주매출·상장예정주식 부분을 최종 투자설명서(없으면 증권신고서)와 발행실적보고서에서 잘라 저장한다
import io, json, os, re, urllib.request, zipfile, time, datetime as D
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def get(u):
    for i in range(4):
        try: return urllib.request.urlopen(u, timeout=60).read()
        except Exception:
            if i == 3: raise
            time.sleep(3 * (i + 1))
def doc(no):
    b = get(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}')
    try: z = zipfile.ZipFile(io.BytesIO(b))
    except zipfile.BadZipFile: return None
    n = [f for f in z.namelist() if f.startswith(no)] or z.namelist(); raw = z.read(n[0])
    for enc in ('utf-8', 'cp949'):
        try: return raw.decode(enc)
        except UnicodeDecodeError: pass
    return raw.decode('cp949', 'replace')
def text(x):
    x = re.sub(r'</T[DHUE]>', ' | ', x, flags=re.I); x = re.sub(r'</(TR|P|TITLE)>', ' ¶ ', x, flags=re.I)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x).replace('&nbsp;', ' ').replace('&cr;', ' ').replace('&amp;', '&'))
KW = [r'구주\s*매출', r'신주\s*모집', r'상장\s*예정\s*(?:주식|보통주)', r'공모\s*후\s*(?:발행|상장|총)', r'매출\s*(?:주식|할|대상)', r'모집\s*\(?매출\)?\s*(?:주식|총액)', r'주식의?\s*총수']
def cut(t):
    spans = []
    for k in KW:
        for m in list(re.finditer(k, t))[:7]: spans.append((max(0, m.start() - 160), m.start() + 330))
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1]: out[-1][1] = max(b, out[-1][1])
        else: out.append([a, b])
    return [t[a:b] for a, b in out][:22]
recs = [r for r in json.load(open('repo/data/ipo.json')) if r['listingType'] in ('general', 'transfer') and r['offer'].get('amountKrw') and '2016' <= r['dates'].get('listing', '') <= D.date.today().isoformat()]
corp = {}
for d in json.load(open('repo/data/raw.json'))['dart']: corp[d['name']] = d['corpCode']
def one(r):
    c = r.get('corpCode') or corp.get(r['name']); L = r['dates']['listing'].replace('-', '')
    if not c: return r['id'], {'name': r['name'], 'err': 'no corp'}
    try:
        a = (D.date.fromisoformat(r['dates']['listing']) - D.timedelta(days=400)).strftime('%Y%m%d'); z = (D.date.fromisoformat(r['dates']['listing']) + D.timedelta(days=20)).strftime('%Y%m%d')
        rows = []
        for ty in ('C', 'D'):
            rows += json.loads(get(f'{API}/list.json?crtfc_key={K}&corp_code={c}&bgn_de={a}&end_de={z}&pblntf_ty={ty}&page_count=100')).get('list', [])
        rows = sorted({x['rcept_no']: x for x in rows}.values(), key=lambda x: x['rcept_no'])
        last = lambda pat: ([x for x in rows if re.search(pat, x['report_nm']) and x['rcept_no'][:8] <= L] or [None])[-1]
        res = ([x for x in rows if '발행실적' in x['report_nm']] or [None])[0]
        pro = last('투자설명서') or last(r'증권신고서\(지분증권\)')
        o = {'name': r['name'], 'docs': [[x['rcept_no'], x['report_nm']] for x in rows][-14:]}
        for k, x in (('pro', pro), ('res', res)):
            if x:
                t = doc(x['rcept_no']); o[k] = {'no': x['rcept_no'], 'nm': x['report_nm'], 'cut': cut(text(t)) if t else None}
        return r['id'], o
    except Exception as e: return r['id'], {'name': r['name'], 'err': type(e).__name__}
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(5) as ex: out = dict(ex.map(one, recs))
json.dump(out, open('out/split.json', 'w'), ensure_ascii=False)
print(len(out), 'err', sum('err' in v for v in out.values()), 'pro', sum(bool(v.get('pro')) for v in out.values()), 'res', sum(bool(v.get('res')) for v in out.values()))
