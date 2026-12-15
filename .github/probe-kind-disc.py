"""KIND 상세검색 화면의 폼 칸을 읽고, 제목에 '상장예비심사'가 들어간 공시를 찾아 저장한다."""
import re, subprocess, sys, datetime, html
K = 'https://kind.krx.co.kr'
UA = 'Mozilla/5.0'
def curl(args, out):
    r = subprocess.run(['curl', '-sS', '-m', '60', '-A', UA, '-c', 'jar', '-b', 'jar', '-o', out, '-w', '%{http_code} %{size_download}'] + args, capture_output=True, text=True)
    print(out, r.stdout, r.stderr.strip()[:200])
curl([f'{K}/disclosure/details.do?method=searchDetailsMain'], 'disc-main.html')
h = open('disc-main.html', encoding='utf-8', errors='replace').read()
form = re.search(r'<form[^>]*id="searchForm"[^>]*>(.*?)</form>', h, re.S) or re.search(r'<form[^>]*>(.*?)</form>', h, re.S)
fields = {}
for m in re.finditer(r'<input[^>]*>', form.group(1) if form else h):
    t = m.group(0); n = re.search(r'name="([^"]+)"', t); v = re.search(r'value="([^"]*)"', t)
    ty = re.search(r'type="([^"]+)"', t)
    if n and (not ty or ty.group(1) in ('hidden', 'text')): fields.setdefault(n.group(1), html.unescape(v.group(1)) if v else '')
print('fields', sorted(fields))
print('methods', sorted(set(re.findall(r"method=(\w+)", h)))[:40])
print('js', re.findall(r"(searchDetailsSub[^;]{0,200})", h)[:3])
today = datetime.date.today()
fields.update({'method': 'searchDetailsSub', 'currentPageSize': '100', 'pageIndex': '1', 'orderMode': '1', 'orderStat': 'D',
  'forward': 'details_sub', 'reportNm': sys.argv[1], 'reportNmTemp': sys.argv[1],
  'fromDate': str(today - datetime.timedelta(days=120)), 'toDate': str(today)})
args = []
for k, v in fields.items(): args += ['--data-urlencode', f'{k}={v}']
curl(['-e', f'{K}/disclosure/details.do?method=searchDetailsMain'] + args + [f'{K}/disclosure/details.do'], 'disc-sub.html')
s = open('disc-sub.html', encoding='utf-8', errors='replace').read()
rows = re.findall(r'<tr[^>]*>(.*?)</tr>', s, re.S)
for r in rows[:40]:
    print('ROW', re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', r)).strip()[:200], re.findall(r"openDisclsViewer\('(\d+)'", r)[:1])
