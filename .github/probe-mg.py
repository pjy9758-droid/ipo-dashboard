# 프로브: 합병 증권신고서를 낸 회사 전부 (2015~) 와 합병 일반사항
import os, json, re, time, urllib.request, datetime as dt
K = os.environ['K']; os.makedirs('out/mg', exist_ok=True)
def get(p, q):
    for t in range(3):
        try:
            time.sleep(0.12); return json.loads(urllib.request.urlopen(f'https://opendart.fss.or.kr/api/{p}.json?crtfc_key={K}&{q}', timeout=60).read())
        except Exception: time.sleep(2)
    return {'status': 'ERR'}
corps, d, log = {}, dt.date(2015, 7, 1), []
while d < dt.date.today():
    e = min(d + dt.timedelta(days=85), dt.date.today()); page = 1
    while True:
        j = get('list', f'bgn_de={d:%Y%m%d}&end_de={e:%Y%m%d}&pblntf_detail_ty=C004&page_no={page}&page_count=100')
        for x in j.get('list', []): corps.setdefault(x['corp_code'], x['corp_name'])
        if page == 1: log.append([f'{d:%Y%m%d}', j.get('status'), j.get('total_count')])
        if page >= int(j.get('total_page', 1) or 1): break
        page += 1
    d = e + dt.timedelta(days=1)
out = {}
for c, n in corps.items(): out[c] = {'name': n, 'mg': get('mgRs', f'corp_code={c}&bgn_de=20150701&end_de=20261231')}
json.dump({'log': log, 'corps': out}, open('out/mg/mg.json', 'w'), ensure_ascii=False)
