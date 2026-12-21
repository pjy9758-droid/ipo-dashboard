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
        a = re.search(r'>\s*(III|Ⅲ)\.\s*투자위험요소\s*<', t)
        if not a: continue
        seg = t[a.start(): a.start() + 400000]
        lines = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', l)).strip() for l in re.split(r'</(?:P|TR|TD|TH|TABLE|TITLE)>', seg, flags=re.I)]
        i0 = next((i for i, l in enumerate(lines) if re.match(r'^1\.\s*사업\s*위험', l)), 0)
        out += ['  ' + l[:400] for l in lines[i0:i0 + 40] if l]
    open(f'out/heads/{name}.txt', 'w').write('\n'.join(out))
