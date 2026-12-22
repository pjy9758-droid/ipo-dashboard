# 프로브: 스팩합병 회사의 KIND 예비심사 상세 화면 모양
import os, re, time, urllib.request
os.makedirs('out/kind', exist_ok=True)
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
for n in ('20251112001225', '20161104000026', '20230125000190'):
    u = f'https://kind.krx.co.kr/listinvstg/listinvstgcom.do?method=searchListInvstgCorpDetail&bizProcNo={n}'
    try: b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA, 'Referer': u}), timeout=40).read()
    except Exception as e: b = repr(e).encode()
    open(f'out/kind/{n}.html', 'wb').write(b); time.sleep(2)
