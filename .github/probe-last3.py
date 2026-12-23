import html, io, os, re, urllib.request, zipfile
K = os.environ['DART_API_KEY']; os.makedirs('out', exist_ok=True)
for name, no in [('unimax-20171227000125', '20171227000125'), ('unimax-20171215000080', '20171215000080'), ('unimax-20171201000255', '20171201000255'), ('unimax-20171109000018', '20171109000018'), ('unimax-20170911000001', '20170911000001'), ('unimax-20180309000103', '20180309000103'), ('unimax-20171227000185', '20171227000185'), ('unimax-20171227000184', '20171227000184'), ('unimax-20171218000106', '20171218000106'), ('rf-20241127000445', '20241127000445'), ('rf-20241030000268', '20241030000268'), ('rf-20240902000440', '20240902000440'), ('rf-20240902000436', '20240902000436'), ('rf-20240826000227', '20240826000227'), ('rf-20240731000705', '20240731000705'), ('rf-20240712000519', '20240712000519'), ('rf-20240723000352', '20240723000352')]:
    b = urllib.request.urlopen(f'https://opendart.fss.or.kr/api/document.xml?crtfc_key={K}&rcept_no={no}', timeout=90).read()
    if b[:2] != b'PK': open(f'out/{name}.err', 'wb').write(b[:300].replace(K.encode(), b'')); continue
    z = zipfile.ZipFile(io.BytesIO(b)); t = '\n'.join(z.read(n).decode('utf-8', 'replace') for n in z.namelist())
    t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</(TR|P|TITLE)>', '\n', t))); t = re.sub(r'[ \t]+', ' ', re.sub(r'\s*\n\s*', '\n', t))
    open(f'out/{name}.txt', 'w').write(t[:400000])
