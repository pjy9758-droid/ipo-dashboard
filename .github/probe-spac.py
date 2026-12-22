# 프로브: 스팩합병 회사의 합병 증권신고서(mgRs)와 합병 결정(cmpMgDecsn) 응답 모양 확인
import io, os, json, re, zipfile, urllib.request, time
K = os.environ['K']
def get(p, q):
    time.sleep(0.2)
    return urllib.request.urlopen(f'https://opendart.fss.or.kr/api/{p}?crtfc_key={K}&{q}', timeout=60).read()
os.makedirs('out/spac', exist_ok=True)
names = ['우정바이오', '우정비에스씨', '이노인스트루먼트', '세미티에스', '휴럼', '엑셈', '카페24', '피엔에이치테크', '원텍', '하이딥', '셀바이오휴먼텍', '코스텍시스', '라온텍', '사피엔반도체', '블랙야크아이앤씨', '비스토스']
z = zipfile.ZipFile(io.BytesIO(get('corpCode.xml', '')))
x = z.read(z.namelist()[0]).decode('utf-8')
corps = [(c, n.strip(), s.strip()) for c, n, s in re.findall(r'<corp_code>(\d+)</corp_code>\s*<corp_name>(.*?)</corp_name>.*?<stock_code>(.*?)</stock_code>', x, re.S)]
out = {}
for nm in names:
    for c, n, s in [t for t in corps if t[1] == nm]:
        e = {'stock': s}
        for ep in ('mgRs', 'cmpMgDecsn'):
            try: e[ep] = json.loads(get(ep + '.json', f'corp_code={c}&bgn_de=20150101&end_de=20261231'))
            except Exception as ex: e[ep] = str(ex)[:80]
        try:
            l = json.loads(get('list.json', f'corp_code={c}&bgn_de=20150101&end_de=20261231&page_count=100'))
            e['list'] = [(t['rcept_dt'], t['report_nm'], t['rcept_no'], t['corp_name']) for t in l.get('list', []) if re.search('합병|증권신고|발행실적|투자설명', t['report_nm'])]
        except Exception as ex: e['list'] = str(ex)[:80]
        out[f'{nm} {c}'] = e
open('out/spac/a.json', 'w').write(json.dumps(out, ensure_ascii=False, indent=1))
