# 프로브: 최근 상장사의 첫 증권신고서(없으면 발행조건확정 문서)에서 주관사 신주인수권 문장을 찾아 요약만 저장한다
import io, os, re, urllib.request, zipfile, time
K = os.environ['K']; API = 'https://opendart.fss.or.kr/api'
def doc(no):
    b = urllib.request.urlopen(f'{API}/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()
    try:
        z = zipfile.ZipFile(io.BytesIO(b)); n = [f for f in z.namelist() if f.startswith(no)] or z.namelist()
        raw = z.read(n[0])
        for enc in ('utf-8', 'euc-kr', 'cp949'):
            try: return raw.decode(enc)
            except UnicodeDecodeError: pass
    except zipfile.BadZipFile: return None
os.makedirs('out', exist_ok=True)
with open('out/warrants.txt', 'w') as f:
    for line in open('repo/.github/warrant-targets.tsv'):
        name, first, band, found = line.rstrip('\n').split('\t')
        hits = []
        for no in [first, band]:
            if not no: continue
            try: t = doc(no)
            except Exception as e: f.write(f'{name}\t{no}\tERR {type(e).__name__}\n'); continue
            time.sleep(0.3)
            if not t: continue
            s = re.sub(r'\s+', '', re.sub(r'<[^>]+>', ' ', t))
            for m in re.finditer('신주인수권', s):
                w = s[max(0, m.start() - 150): m.start() + 250]
                if re.search('주관|상장주선인|인수인', w) and re.search('부여|행사가능', w) and not re.search('신주인수권부사채|BW', w):
                    hits.append((no, w))
            if hits: break
        f.write(f'## {name}\tparser={found}\thits={len(hits)}\n')
        for no, w in hits[:2]: f.write(f'   {no} {w}\n')
        if name in os.environ.get('FOCUS', '').split():
            for m in list(re.finditer('대표주관회사가취득|대표주관회사의신주인수권|신주인수권의내용', s))[:3]:
                f.write(f'   FULL {s[max(0, m.start() - 200): m.start() + 1500]}\n')
print(open('out/warrants.txt').read()[:3000])
