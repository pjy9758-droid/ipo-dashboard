# 프로브: 상장 첫날 거래소에 올라온 상장주식수(그 전 거래일에 없던 종목만)와, DART 번호를 몰라 못 읽은 회사의 신고서 (AI 없음)
import io, json, os, re, sys, time, threading, zipfile, urllib.request, datetime as D, xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'repo/.github')
recs = [r for r in json.load(open('repo/data/ipo.json')) if r['listingType'] in ('general', 'transfer') and r['offer'].get('amountKrw') and '2016' <= r['dates'].get('listing', '') <= D.date.today().isoformat()]
EP = {'KOSPI': 'stk_bydd_trd', 'KOSDAQ': 'ksq_bydd_trd'}; cache = {}; lock = threading.Lock()
def day(m, d):
    if (m, d) in cache: return cache[m, d]
    q = urllib.request.Request(f'https://data-dbg.krx.co.kr/svc/apis/sto/{EP[m]}?basDd={d:%Y%m%d}', headers={'AUTH_KEY': os.environ['KRX_API_KEY']})
    for i in range(4):
        try: rows = json.loads(urllib.request.urlopen(q, timeout=40).read()).get('OutBlock_1', []); break
        except Exception:
            if i == 3: raise
            time.sleep(4 * (i + 1))
    time.sleep(.15); out = {x['ISU_CD']: [x['ISU_NM'], x['TDD_CLSPRC'], x['LIST_SHRS']] for x in rows}
    with lock: cache[m, d] = out
    return out
def new(k):
    m, s = k; d = D.date.fromisoformat(s)
    try:
        now = day(m, d); p = d
        for _ in range(12):
            p -= D.timedelta(days=1)
            if p.weekday() < 5 and day(m, p): break
        old = day(m, p); return f'{m} {s}', {c: v for c, v in now.items() if c not in old}
    except Exception as e: return f'{m} {s}', {'err': type(e).__name__}
os.makedirs('out', exist_ok=True)
with ThreadPoolExecutor(4) as ex: got = dict(ex.map(new, sorted({(r['market'], r['dates']['listing']) for r in recs if r['market'] in EP})))
json.dump(got, open('out/shares.json', 'w'), ensure_ascii=False); print('날짜', len(got), 'err', sum('err' in v for v in got.values()), '조회', len(cache))
src = open('repo/.github/probe-split.py').read(); ns = {}; exec(src[:src.index('recs = [')], ns)
z = zipfile.ZipFile(io.BytesIO(ns['get'](f"{ns['API']}/corpCode.xml?crtfc_key={ns['K']}"))); C = [(e.findtext('corp_code'), e.findtext('corp_name'), (e.findtext('stock_code') or '').strip()) for e in ET.fromstring(z.read(z.namelist()[0]))]
ALT = {'골든센츄리': ['골든센츄리'], 'SNK': ['에스앤케이', 'SNK'], '오렌지라이프': ['오렌지라이프', '아이엔지생명', 'ING생명'], 'LB루셈': ['LB루셈', '엘비루셈'], 'NPX': ['NPX', '엔피엑스']}; o = {}
for r in recs:
    if r['name'] not in ALT: continue
    L = r['dates']['listing']; codes = [c for c, v in got.get(f"{r['market']} {L}", {}).items() if c != 'err']
    cs = [c for c in C if (c[2] and c[2] in codes) or any(a in c[1] for a in ALT[r['name']])]; hit = {'corps': cs[:12]}
    for cc, nm, _ in cs[:12]:
        a = (D.date.fromisoformat(L) - D.timedelta(days=400)).strftime('%Y%m%d'); rows = json.loads(ns['get'](f"{ns['API']}/list.json?crtfc_key={ns['K']}&corp_code={cc}&bgn_de={a}&end_de={L.replace('-', '')}&pblntf_ty=C&page_count=100")).get('list', [])
        pro = [x for x in rows if '투자설명서' in x['report_nm']] or [x for x in rows if '증권신고서' in x['report_nm']]
        if pro: x = max(pro, key=lambda x: x['rcept_no']); t = ns['doc'](x['rcept_no']); hit.update(name=r['name'], pro={'no': x['rcept_no'], 'nm': x['report_nm'], 'corp': cc, 'cut': ns['cut'](ns['text'](t)) if t else None}); break
    o[r['id']] = hit
json.dump(o, open('out/five.json', 'w'), ensure_ascii=False); print({k: v.get('pro', {}).get('nm') for k, v in o.items()})
