"""프로브: 신고서에서 트랙(기술특례 등)을 가리키는 문장만 잘라 저장한다. 인자: 이름:접수번호 ..."""
import io, os, re, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def doc(no):
    b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()
    try:
        z = zipfile.ZipFile(io.BytesIO(b)); n = [f for f in z.namelist() if f.startswith(no)] or z.namelist()
        raw = z.read(n[0])
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: return raw.decode(enc)
            except UnicodeDecodeError: pass
    except zipfile.BadZipFile: return None
os.makedirs('out/track', exist_ok=True)
for arg in sys.argv[1:]:
    name, no = arg.split(':')
    t = doc(no) or ''
    open(f'out/track/{name}.xml', 'w').write(t)
    txt = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t))
    seen = set(); out = [f'{name} {no} len={len(txt)}']
    for m in re.finditer(r'기술\s*성장|기술\s*특례|기술\s*평가|기술성\s*평가|전문\s*평가기관|특례\s*상장|상장\s*특례|성장성|이익\s*미실현|제\s*2[0-9]\s*조의?\s*\d*', txt):
        s = txt[max(0, m.start() - 120): m.end() + 160]
        k = s[100:200]
        if k in seen: continue
        seen.add(k); out.append('  ' + s)
        if len(out) > 40: break
    open(f'out/track/{name}.txt', 'w').write('\n'.join(out) + '\n')
    print(out[0], len(out) - 1)
