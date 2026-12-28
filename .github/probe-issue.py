# 프로브: 발행실적보고서의 인수·배정·조달 표와, 배정이 빠진 회사의 투자설명서 배정 문단을 잘라 저장한다 (AI 없음)
import io, json, os, re, html, urllib.request, zipfile, time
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
    x = re.sub(r'\s+', ' ', x); x = re.sub(r'</T[DHUE]>', '|', x, flags=re.I); x = re.sub(r'</(TR|P|TITLE)>', '\n', x, flags=re.I)
    x = html.unescape(re.sub(r'<[^>]+>', '', x)).replace('&cr;', ' ')
    return re.sub(r'\n[\s|]*\n+', '\n', re.sub(r'[ \t\xa0]+', ' ', x))
raw = json.load(open('repo/data/raw.json'))
def issue(r):
    try:
        t = doc(r['rceptNo'])
        if not t: return r['corpCode'], {'name': r['name'], 'err': 'none'}
        t = text(t); i = t.find('발행 개요'); i = i if i >= 0 else t.find('발행개요'); j = t.find('배정방식별', i); f = t.find('실제 조달금액')
        return r['corpCode'], {'name': r['name'], 'no': r['rceptNo'], 'head': t[max(i, 0):(j if 0 < j < i + 9000 else i + 5000)], 'fund': t[max(f - 150, 0):f + 700] if f > 0 else ''}
    except Exception as e: return r['corpCode'], {'name': r['name'], 'err': type(e).__name__}
def alloc(o):
    try:
        t = text(doc(o.get('bandRceptNo') or o['rceptNo']) or '')
        c = [t[max(0, m.start() - 160):m.end() + 140] for m in re.finditer(r'공모\s*주식\S{0,3}\s*(?:총\s*수\S{0,3}\s*)?(?:대비\s*)?\(?[\d.]+\s*%', t)]
        return o['name'], {'no': o.get('bandRceptNo'), 'cut': c[:14], 'n': len(c)}
    except Exception as e: return o['name'], {'err': type(e).__name__}
def bad(o):
    a = o.get('allotment') or {}
    return bool(a) and (not a.get('retail') or not a.get('institution') or a['institution']['pct'][1] < 50)
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(5) as ex:
    A = dict(ex.map(issue, [r for r in raw['results'] if 'retailCompetition' in r]))
    B = dict(ex.map(alloc, [o for o in raw['dart'] if bad(o)]))
json.dump(A, open('out/issue.json', 'w'), ensure_ascii=False); json.dump(B, open('out/alloc.json', 'w'), ensure_ascii=False)
print(len(A), sum('err' in v for v in A.values()), len(B), sum('err' in v for v in B.values()))
