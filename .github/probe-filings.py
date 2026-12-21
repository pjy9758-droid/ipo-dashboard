# 프로브: 최초 증권신고서 원문(투자위험요소·추정 실적 확인용)과 상장 뒤 사업보고서 원문을 저장한다. 키는 출력·저장하지 않는다.
# 인자: "이름 회사코드 최초접수번호" 여러 개
import io, json, os, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def get(url): return urllib.request.urlopen(url, timeout=90).read()
def doc(no):
    b = get(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}')
    try:
        z = zipfile.ZipFile(io.BytesIO(b)); n = [f for f in z.namelist() if f.startswith(no)] or z.namelist()
        raw = z.read(n[0])
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: return raw.decode(enc)
            except UnicodeDecodeError: pass
    except zipfile.BadZipFile: return None
os.makedirs('out/filings', exist_ok=True)
for line in sys.argv[1:]:
    name, corp, first = line.split()
    t = doc(first)
    if t: open(f'out/filings/{name}-prospectus-{first}.xml', 'w').write(t); print(name, 'prospectus', len(t))
    lst = json.loads(get(f'{API}/list.json?crtfc_key={K}&corp_code={corp}&bgn_de=20250101&end_de=20261231&pblntf_ty=A&page_count=100'))
    annual = [x for x in lst.get('list', []) if x['report_nm'].startswith('사업보고서')]
    open(f'out/filings/{name}-periodic.txt', 'w').write('\n'.join(f"{x['rcept_no']} {x['report_nm']}" for x in lst.get('list', [])))
    if annual:
        no = sorted(annual, key=lambda x: x['rcept_no'])[0]['rcept_no']
        t = doc(no)
        if t: open(f'out/filings/{name}-annual-{no}.xml', 'w').write(t); print(name, 'annual', no, len(t))

# 주요 재무 계정 (단일회사): 실제 실적 대조용
for corp, year in [('01208751', '2025'), ('01208751', '2024')]:
    b = get(f'{API}/fnlttSinglAcnt.json?crtfc_key={K}&corp_code={corp}&bsns_year={year}&reprt_code=11011')
    open(f'out/filings/fnltt-{corp}-{year}.json', 'wb').write(b); print('fnltt', corp, year, len(b))
