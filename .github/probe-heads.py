# 프로브: 문서 원문의 파일 목록과 큰 제목(장) 줄을 저장한다 (위험요소 장 모양 확인용)
import io, os, re, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
os.makedirs('out/heads', exist_ok=True)
for arg in sys.argv[1:]:
    name, no = arg.split()
    b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=60).read()
    out = []
    try:
        z = zipfile.ZipFile(io.BytesIO(b))
    except Exception:
        open(f'out/heads/{name}.txt', 'w').write(b[:500].decode('utf-8', 'replace')); continue
    for f in z.namelist():
        raw = z.read(f)
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: t = raw.decode(enc); break
            except UnicodeDecodeError: pass
        out.append(f'== {f} ({len(t)}자)')
        for m in re.finditer(r'>([^<>]{0,6}(투자위험|위험요소|위험\s*요소|인수인의\s*의견|핵심투자)[^<>]{0,40})<', t):
            out.append(f'  @{m.start()} {m.group(1)!r}')
            if len(out) > 80: break
    open(f'out/heads/{name}.txt', 'w').write('\n'.join(out))
