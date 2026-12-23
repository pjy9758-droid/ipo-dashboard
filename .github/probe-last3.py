import io, json, os, re, urllib.request, zipfile
import xml.etree.ElementTree as ET
K = os.environ['DART_API_KEY']; U = 'https://opendart.fss.or.kr/api/'
get = lambda p, q: urllib.request.urlopen(f'{U}{p}?crtfc_key={K}&{q}', timeout=60).read()
api = lambda p, q: json.loads(get(p + '.json', q))
x = ET.fromstring(zipfile.ZipFile(io.BytesIO(get('corpCode.xml', ''))).read('CORPCODE.xml'))
out = {}
for c in x.iter('list'):
    code, name, st = (c.findtext(t).strip() for t in ('corp_code', 'corp_name', 'stock_code'))
    if re.search('유니맥스|휴센텍|유진에이씨피씨|RF시스템즈|알에프시스템즈', name) or st in ('474610', '215090', '250930') or code == '01620713':
        q = f'corp_code={code}&bgn_de=20150701&end_de=20261223'
        docs = [[d['rcept_dt'], d['report_nm'].strip(), d['rcept_no'], d['flr_nm']] for t in 'BC' for d in (api('list', q + f'&pblntf_ty={t}&page_count=100').get('list') or [])]
        out[f'{name} {code} {st}'] = {'docs': docs, 'mg': api('mgRs', q), 'dec': api('cmpMgDecsn', q)}
os.makedirs('out', exist_ok=True); json.dump(out, open('out/last3.json', 'w'), ensure_ascii=False, indent=1)
