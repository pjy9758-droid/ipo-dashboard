# 프로브: 고유번호 없는 상장사를 DART 회사 목록(이름)과 증권신고서 목록에서 찾아 본다
import io, json, os, time, urllib.parse, urllib.request, zipfile, re
from datetime import date, timedelta
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
os.makedirs('out/corp', exist_ok=True)
names = json.load(open('repo/.github/probe-names.json'))
z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'{API}/corpCode.xml?crtfc_key={K}', timeout=120).read()))
x = z.read(z.namelist()[0]).decode('utf-8')
corps = re.findall(r'<corp_code>(\d+)</corp_code>\s*<corp_name>([^<]*)</corp_name>\s*(?:<corp_eng_name>[^<]*</corp_eng_name>\s*)?<stock_code>([^<]*)</stock_code>', x)
norm = lambda s: re.sub(r'\(주\)|㈜|주식회사|\s', '', s)
byname = {}
for c, n, s in corps: byname.setdefault(norm(n), []).append([c, n, s.strip()])
out = {'corps': len(corps), 'names': []}
for it in names: out['names'].append({**it, 'byName': byname.get(norm(it['name']), [])})
# 증권신고서(지분증권) 목록: 3달씩
fil = []
d = date(2015, 10, 1)
while d < date(2026, 1, 1):
    e = min(d + timedelta(days=89), date(2025, 12, 31)); page = 1
    while True:
        q = urllib.parse.urlencode({'crtfc_key': K, 'bgn_de': d.strftime('%Y%m%d'), 'end_de': e.strftime('%Y%m%d'), 'pblntf_detail_ty': 'C001', 'page_no': page, 'page_count': 100})
        j = json.loads(urllib.request.urlopen(f'{API}/list.json?{q}', timeout=60).read())
        for it in j.get('list', []): fil.append([it['corp_code'], it['corp_name'], it['rcept_no'], it['report_nm'], it.get('stock_code', '')])
        if page >= int(j.get('total_page') or 1): break
        page += 1; time.sleep(0.3)
    d = e + timedelta(days=1); time.sleep(0.3)
out['filings'] = len(fil)
json.dump(out, open('out/corp/names.json', 'w'), ensure_ascii=False)
json.dump(fil, open('out/corp/filings.json', 'w'), ensure_ascii=False)
