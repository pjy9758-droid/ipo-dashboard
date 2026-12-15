"""프로브: KIND 공모가 대비 주가 화면에서 이름으로 찾아 공모가·(수정)공모가·첫날·최근 가격 행을 출력한다. 인자: 시작일 끝일 이름..."""
import os, re, subprocess, sys
K = 'https://kind.krx.co.kr/listinvstg/pubprcCmpStkprcByIssue.do'
os.makedirs('out/prc', exist_ok=True)
frm, to, names = sys.argv[1], sys.argv[2], sys.argv[3:]
for i, n in enumerate(names):
    f = f'out/prc/{i}.html'
    form = {'method': 'pubprcCmpStkprcByIssueSub', 'forward': 'pubprcCmpStkprcByIssue_sub', 'marketType': '',
            'searchCorpName': n, 'fromDate': frm, 'toDate': to, 'currentPageSize': '100', 'pageIndex': '1'}
    args = []
    for k, v in form.items(): args += ['--data-urlencode', f'{k}={v}']
    r = subprocess.run(['curl', '-sS', '-m', '60', '-A', 'Mozilla/5.0', '-e', K, '-o', f, '-w', '%{http_code}'] + args + [K], capture_output=True, text=True)
    h = open(f, encoding='utf-8', errors='replace').read()
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', h, re.S):
        c = [re.sub(r'<[^>]+>|\s+', ' ', x).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
        if len(c) > 10: print(r.stdout, '|'.join(c[:9]), '| 최근', c[-2], c[-1])
