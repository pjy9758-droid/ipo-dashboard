# 프로브: 모든 일반 상장 회사 신고서에서 자기 트랙을 밝히는 문장을 저장한다
import io, os, re, json, time, urllib.request, zipfile, html
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
W = re.compile(r'기술\s?성장|기술\s?특례|특례\s?상장|성장성\s?(특례|추천)|추천한|사업\s?모델|이익\s?미실현|혁신\s?기술\s?기업|기술\s?평가\s?특례')
SELF = re.compile(r'당사|동사')
def text(no):
    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()))
    raw = z.read(next((f for f in z.namelist() if f.startswith(no)), z.namelist()[0]))
    for enc in ('utf-8', 'euc-kr', 'cp949'):
        try: t = raw.decode(enc); break
        except UnicodeDecodeError: pass
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t)).replace('&cr;', ' '))
def one(a):
    i, name, no = a; t = None
    for k in range(3):
        try: t = text(no); break
        except Exception as e: err = type(e).__name__; time.sleep(5 * (k + 1))
    if t is None: return i, {'name': name, 'no': no, 'err': err}
    out = {}
    for x in re.split(r'(?<=다)\s?\.\s?|(?<=음)\s?\.\s', t):   # 문장
        m = W.search(x)
        if not m: continue
        x = x[max(0, m.start() - 220):m.end() + 260].strip()
        if SELF.search(x): out[x] = out.get(x, 0) + 1
    out = sorted(out.items(), key=lambda a: -a[1])[:60]
    return i, {'name': name, 'no': no, 'n': len(t), 'hits': out}
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(5) as ex: r = dict(ex.map(one, json.load(open('repo/.github/probe-track.json'))))
json.dump(r, open('out/track.json', 'w'), ensure_ascii=False)
print(len(r), '곳', sum(1 for v in r.values() if v.get('hits')), '실패', [v for v in r.values() if 'err' in v])
