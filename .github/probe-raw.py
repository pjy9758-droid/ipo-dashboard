# 프로브: 문서 원문(XML)에서 키워드 주변을 그대로 잘라 저장한다 (표 구조 확인용)
import io, os, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
os.makedirs('out/raw', exist_ok=True)
for arg in sys.argv[1:]:
    name, no, kw = arg.split(None, 2)
    b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=60).read()
    z = zipfile.ZipFile(io.BytesIO(b)); n = [f for f in z.namelist() if f.startswith(no)] or z.namelist()
    raw = z.read(n[0])
    for enc in ('utf-8', 'euc-kr', 'cp949'):
        try: t = raw.decode(enc); break
        except UnicodeDecodeError: pass
    i = next((x for x in ((t.rfind if os.environ.get('LAST') else t.find)(k) for k in kw.split('|')) if x >= 0), -1)   # 앞에서부터 처음 나오는 키워드
    open(f'out/raw/{name}.xml', 'w').write(t[max(0, i - int(os.environ.get("BEFORE", "2000"))): i + int(os.environ.get("SPAN", "30000"))] if i >= 0 else 'not found')
