import html, io, os, re, urllib.request, zipfile
K = os.environ['DART_API_KEY']; os.makedirs('out', exist_ok=True)
for name, no in (('unimax', '20171227000184'), ('unimax-result', '20180309000103'), ('rf', '20240902000436'), ('rf-result', '20241127000445')):
    b = urllib.request.urlopen(f'https://opendart.fss.or.kr/api/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()
    z = zipfile.ZipFile(io.BytesIO(b)); t = '\n'.join(z.read(n).decode('utf-8', 'replace') for n in z.namelist())
    t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</(TR|P|TITLE)>', '\n', t))); t = re.sub(r'[ \t]+', ' ', re.sub(r'\s*\n\s*', '\n', t))
    open(f'out/{name}.txt', 'w').write(t[:400000])
