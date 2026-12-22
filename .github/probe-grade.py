# 프로브: 기술특례 회사 신고서에서 전문평가기관 등급이 나오는 문장만 저장한다 (등급 읽는 규칙 확인용)
import io, os, re, json, urllib.request, zipfile, html
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
G = re.compile(r'(?<![A-Za-z0-9+])(AAA|AA|A|BBB|BB|B)(?![A-Za-z0-9])')
def one(a):
    i, name, no = a
    try:
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()))
        raw = z.read(next((f for f in z.namelist() if f.startswith(no)), z.namelist()[0]))
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: t = raw.decode(enc); break
            except UnicodeDecodeError: pass
        t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t)).replace('&cr;', ' '))
    except Exception as e: return i, {'name': name, 'err': type(e).__name__}
    out, last = [], -1000
    for m in G.finditer(t):
        near = t[max(0, m.start() - 260): m.end() + 200]
        if m.start() - last < 260 or '등급' not in t[max(0, m.start() - 40): m.end() + 40] or not re.search('전문\s?평가|기술\s?평가|기술성\s?평가|평가기관', near): continue
        last = m.start(); out.append(near)
        if len(out) >= 14: break
    return i, {'name': name, 'n': len(t), 'hits': out}
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(4) as ex: r = dict(ex.map(one, json.load(open('repo/.github/probe-grade.json'))))
json.dump(r, open('out/grade.json', 'w'), ensure_ascii=False)
print(len(r), '곳, 문장 있음', sum(1 for v in r.values() if v.get('hits')), '실패', sum(1 for v in r.values() if 'err' in v))
