# 프로브: 밸류에이션 배수·할인율을 못 읽은 공모의 신고서에서 공모가 산정 부분만 잘라 저장한다 (원문 plain 텍스트, 파서와 같은 방식)
import io, os, re, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def get(url): return urllib.request.urlopen(url, timeout=90).read()
def doc(no):
    b = get(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}')
    try:
        z = zipfile.ZipFile(io.BytesIO(b)); raw = b''.join(z.read(n) for n in z.namelist())
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: return raw.decode(enc)
            except UnicodeDecodeError: pass
    except zipfile.BadZipFile: return None
os.makedirs('out/val', exist_ok=True)
for line in open('repo/.github/val-targets.tsv', encoding='utf-8'):
    if not line.strip(): continue
    name, *nos = line.split()
    with open(f'out/val/{name}.txt', 'w', encoding='utf-8') as f:
        for no in nos:
            t = doc(no)
            if not t: f.write(f'=== {no}: no zip\n'); continue
            p = re.sub(r'\s+', ' ', re.sub(r'&nbsp;', ' ', re.sub(r'<[^>]+>', ' ', t)))
            m = [x.start() for x in re.finditer(r'공모가\s*산정\s*요약표', p)]
            f.write(f'=== {no} len {len(p)} 요약표 at {m[-3:]}\n')
            if m: f.write(p[m[-1]: m[-1] + 5000] + '\n')
            for kw in ['할인율', '주당 평가가액', '적용 PER', '적용 EV']:
                for x in list(re.finditer(kw, p))[-2:]:
                    f.write(f'--- [{kw}] @{x.start()}\n' + p[max(0, x.start() - 700): x.start() + 700] + '\n')
