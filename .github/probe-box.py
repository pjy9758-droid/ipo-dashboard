# 프로브: 증권신고서 제2부 '특례상장에 관한 사항' 표의 글자를 회사마다 뽑는다 (트랙 분류 대조용)
import io, os, json, re, zipfile, urllib.request, time
from concurrent.futures import ThreadPoolExecutor
K = os.environ['K']; os.makedirs('out/box', exist_ok=True)
def one(a):
    i, no = a
    for t in range(3):
        try:
            z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'https://opendart.fss.or.kr/api/document.xml?crtfc_key={K}&rcept_no={no}', timeout=120).read()))
            raw = max((z.read(n) for n in z.namelist()), key=len); break
        except Exception as e:
            err = type(e).__name__; time.sleep(2)
    else: return i, 'ERR ' + err
    try: s = raw.decode('utf-8')
    except UnicodeDecodeError: s = raw.decode('cp949', 'replace')
    s = re.sub(r'</T[DHUE]>|</TR>', ' | ', s, flags=re.I); s = re.sub(r'\s+', ' ', re.sub(r'&cr;|&nbsp;', ' ', re.sub(r'<[^>]+>', ' ', s)))
    m = [x.start() for x in re.finditer(r'특례\s?상장\s?(등\s?)?(에\s?관한\s?사항|유형|여부|적용)', s)]
    return i, [s[max(0, x - 60):x + 420] for x in m[:4]]
with ThreadPoolExecutor(4) as ex: out = dict(ex.map(one, json.load(open('repo/.github/box.json'))))
json.dump(out, open('out/box/box.json', 'w'), ensure_ascii=False)
