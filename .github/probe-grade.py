# 프로브: 등급을 못 읽은 기술특례 회사 신고서에서 기술평가 이야기가 나오는 대목을 모두 저장한다 (원문 대조용)
import io, os, re, json, urllib.request, zipfile, html
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
W = re.compile(r'기술\s?성?\s?평가|전문\s?평가\s?기관|사업\s?모델\s?평가|평가\s?등급|성장성\s?추천|이익\s?미실현|테슬라|특례\s?상장|상장\s?특례')
def one(a):
    i, name, no, tr = a
    try:
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()))
        raw = z.read(next((f for f in z.namelist() if f.startswith(no)), z.namelist()[0]))
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: t = raw.decode(enc); break
            except UnicodeDecodeError: pass
        t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t)).replace('&cr;', ' '))
    except Exception as e: return i, {'name': name, 'err': type(e).__name__}
    out, end = [], -1
    for m in W.finditer(t):
        if m.start() < end: continue
        a0 = max(0, m.start() - 200); end = m.end() + 450; out.append(t[a0:end])
        if len(out) >= 40: break
    return i, {'name': name, 'track': tr, 'no': no, 'n': len(t), 'hits': out}
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(6) as ex: r = dict(ex.map(one, json.load(open('repo/.github/probe-grade.json'))))
json.dump(r, open('out/grade.json', 'w'), ensure_ascii=False)
print(len(r), '곳', sum(1 for v in r.values() if v.get('hits')), '실패', [v for v in r.values() if 'err' in v])
