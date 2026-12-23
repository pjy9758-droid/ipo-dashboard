# 프로브: 합병 신고서를 못 찾은 스팩합병 회사와 KIND 상세 화면
import io, os, json, re, zipfile, urllib.request, time
K = os.environ['K']; os.makedirs('out/miss', exist_ok=True); os.makedirs('out/kind', exist_ok=True)
def raw(u, h={}): time.sleep(0.2); return urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=30).read()
def get(p, q):
    try: return json.loads(raw(f'https://opendart.fss.or.kr/api/{p}.json?crtfc_key={K}&{q}'))
    except Exception as e: return {'status': type(e).__name__}
z = zipfile.ZipFile(io.BytesIO(raw(f'https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key={K}'))); x = z.read(z.namelist()[0]).decode('utf-8')
corps = [(c, n.strip(), s.strip()) for c, n, s in re.findall(r'<corp_code>(\d+)</corp_code>\s*<corp_name>(.*?)</corp_name>.*?<stock_code>(.*?)</stock_code>', x, re.S)]
out = {}
for nm in ['휴마시스', '유니맥스정보시스템', '유니맥스', '러셀', '예선테크', '알에프시스템즈']:
    for c, n, s in [t for t in corps if t[1] == nm]:
        l = get('list', f'corp_code={c}&bgn_de=20160101&end_de=20261231&pblntf_ty=C&page_count=100'); b = get('list', f'corp_code={c}&bgn_de=20160101&end_de=20261231&pblntf_ty=B&page_count=100')
        out[f'{nm} {c} {s}'] = {'C': [(t['rcept_dt'], t['report_nm'], t['rcept_no']) for t in l.get('list', [])][-12:], 'B': [(t['rcept_dt'], t['report_nm'], t['rcept_no']) for t in b.get('list', []) if '합병' in t['report_nm']], 'mg': get('mgRs', f'corp_code={c}&bgn_de=20150701&end_de=20261231'), 'dec': get('cmpMgDecsn', f'corp_code={c}&bgn_de=20150701&end_de=20261231')}
json.dump(out, open('out/miss/miss.json', 'w'), ensure_ascii=False, indent=1)
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
for n in ('20251112001225', '20161104000026'):
    u = f'https://kind.krx.co.kr/listinvstg/listinvstgcom.do?method=searchListInvstgCorpDetail&bizProcNo={n}'
    try: d = raw(u, {'User-Agent': UA, 'Referer': u})
    except Exception as e: d = repr(e).encode()
    open(f'out/kind/{n}.html', 'wb').write(d)
