# 프로브: 이름으로 DART 회사번호를 찾고, 2025-06~오늘 공시 목록(회사명·법인구분·보고서명)을 저장한다. 인자: 회사명 ...
import io, json, os, sys, urllib.request, zipfile, re, datetime
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def get(url): return urllib.request.urlopen(url, timeout=120).read()
z = zipfile.ZipFile(io.BytesIO(get(f'{API}/corpCode.xml?crtfc_key={K}')))
xml = z.read(z.namelist()[0]).decode('utf-8')
os.makedirs('out/dartnames', exist_ok=True)
today = datetime.date.today().strftime('%Y%m%d')
for name in sys.argv[1:]:
    lines = []
    for m in re.finditer(r'<list>(.*?)</list>', xml, re.S):
        nm = re.search(r'<corp_name>(.*?)</corp_name>', m.group(1)).group(1).strip()
        if name.replace(' ', '') not in nm.replace(' ', ''): continue
        corp = re.search(r'<corp_code>(\d+)</corp_code>', m.group(1)).group(1)
        stock = (re.search(r'<stock_code>(.*?)</stock_code>', m.group(1)) or [None, ''])[1].strip()
        lines.append(f'# corp {corp} {nm} stock={stock}')
        for bgn, end in (('20250601', '20251231'), ('20260101', today)):
            lst = json.loads(get(f'{API}/list.json?crtfc_key={K}&corp_code={corp}&bgn_de={bgn}&end_de={end}&page_count=100'))
            for x in sorted(lst.get('list', []), key=lambda x: x['rcept_no']):
                lines.append(f"{x['rcept_no']} {x['rcept_dt']} cls={x['corp_cls']} {x['corp_name']} | {x['report_nm']}")
    open(f'out/dartnames/{name}.txt', 'w').write('\n'.join(lines) or 'no corp found')
