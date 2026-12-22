# 프로브: 트랙 문장이 규정 문구나 안내뿐인 회사의 증권신고서에서 '당사 … 특례/요건' 문장 주변을 본문 그대로 받는다
import io, os, json, re, zipfile, urllib.request, time
K = os.environ['K']; os.makedirs('out/track', exist_ok=True)
for name, no in json.load(open('repo/.github/track.json')):
    time.sleep(0.2)
    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'https://opendart.fss.or.kr/api/document.xml?crtfc_key={K}&rcept_no={no}', timeout=120).read()))
    raw = max((z.read(n) for n in z.namelist()), key=len)
    try: t = raw.decode('utf-8')
    except UnicodeDecodeError: t = raw.decode('cp949', 'replace')
    t = re.sub(r'\s+', ' ', re.sub(r'&cr;|&nbsp;', ' ', re.sub(r'<[^>]+>', ' ', t)))
    keep = [s for s in re.split(r'(?<=[다음])\s?\.(?=\s|$|[가-힣])', t) if re.search('특례|기술\s?성장|미실현|사업\s?모델|성장성', s)]
    open(f'out/track/{name}.txt', 'w').write('. '.join(keep))
