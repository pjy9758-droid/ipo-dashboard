# 프로브: 기관경쟁률을 못 읽은 공모의 발행조건확정 문서(없으면 투자설명서)에서 수요예측 부분만 잘라 저장한다
import io, json, os, re, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def get(url): return urllib.request.urlopen(url, timeout=60).read()
def doc(no):
    b = get(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}')
    try:
        z = zipfile.ZipFile(io.BytesIO(b)); n = [f for f in z.namelist() if f.startswith(no)] or z.namelist()
        raw = z.read(n[0])
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: return raw.decode(enc)
            except UnicodeDecodeError: pass
    except zipfile.BadZipFile: return None
samples = [l.split() for l in sys.argv[1:]]
os.makedirs('out/docs', exist_ok=True)
for name, corp, band, start in samples:
    lst = json.loads(get(f'{API}/list.json?crtfc_key={K}&corp_code={corp}&bgn_de={start}&end_de={int(start)+20000}&pblntf_ty=C&page_count=100'))
    rows = sorted(lst.get('list', []), key=lambda x: x['rcept_no'])
    cands = [band] + [x['rcept_no'] for x in rows if '투자설명서' in x['report_nm'] and x['rcept_no'] >= band]
    with open(f'out/docs/{name}.txt', 'w') as f:
        f.write('\n'.join(f"{x['rcept_no']} {x['report_nm']}" for x in rows) + '\n')
        for no in cands[:2]:
            t = doc(no)
            if not t: f.write(f'\n=== {no}: no zip\n'); continue
            txt = re.sub(r'[ \t]+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'</(TR|P|TABLE)>', '\n', t, flags=re.I)))
            txt = re.sub(r'\n\s*\n+', '\n', txt)
            for kw in ['수요예측 참여', '수요예측 결과', '경쟁률', '확약기간별', '의무보유']:
                for m in list(re.finditer(kw, txt))[:2]:
                    f.write(f'\n=== {no} [{kw}] @{m.start()}\n' + txt[max(0, m.start() - 300): m.start() + 1800] + '\n')
            break
    print(name, os.path.getsize(f'out/docs/{name}.txt'))

# 원문 그대로 저장 (테스트 자료용): PROBE_RAW="번호 번호 ..."
for no in os.environ.get('PROBE_RAW', '').split():
    t = doc(no)
    if t:
        open(f'out/docs/raw-{no}.xml', 'w').write(t); print('raw', no, len(t))
    else: print('raw', no, 'no zip')
