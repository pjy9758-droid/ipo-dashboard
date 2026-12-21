# 프로브: 추정 실적을 못 읽은 신고서에서 추정 손익 표가 어떤 말로 쓰였는지 찾는다
import io, json, os, re, sys, urllib.request, zipfile
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
os.makedirs('out/est', exist_ok=True)
pats = [r'추정\s*손익\s*계산서', r'(추정|예상)\s*(손익|재무|포괄|실적|매출|요약)', r'20\d\d\s*년?\s*\(\s*(E|F|예상|추정)\s*\)', r'20\d\dE\b']
summary = []
for rid, no in json.load(open(sys.argv[1])):
    try:
        b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=60).read()
        z = zipfile.ZipFile(io.BytesIO(b)); files = []
        text = ''
        for n in z.namelist():
            raw = z.read(n)
            for enc in ('utf-8', 'euc-kr', 'cp949'):
                try: t = raw.decode(enc); break
                except UnicodeDecodeError: t = ''
            t = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t))
            files.append([n, len(t)]); text += f'\n[[{n}]] ' + t
        open(f'out/est/{rid}.txt', 'w').write(text)
        hits = {}
        for p in pats:
            ms = list(re.finditer(p, text))
            hits[p] = [len(ms)] + [text[max(0, m.start() - 150): m.start() + 350] for m in ms[:4]]
        summary.append({'id': rid, 'no': no, 'files': files, 'counts': {p: h[0] for p, h in hits.items()}})
        json.dump(hits, open(f'out/est/{rid}.json', 'w'), ensure_ascii=False, indent=0)
    except Exception as e:
        summary.append({'id': rid, 'no': no, 'error': str(e)[:200]})
json.dump(summary, open('out/est/summary.json', 'w'), ensure_ascii=False, indent=0)
