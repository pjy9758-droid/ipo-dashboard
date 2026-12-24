// 같은 서버에서 노드 방식으로 DART·구글 뉴스·KIND를 잰다. 키는 출력하지 않는다
const K = process.env.DART_API_KEY, B = 'https://opendart.fss.or.kr/api'; const T0 = Date.now();
const one = async (u, init) => { const t = Date.now(); try { const r = await fetch(u, { ...init, signal: AbortSignal.timeout(20000) }); const h = Date.now() - t; const n = (await r.arrayBuffer()).byteLength; return `${h}/${Date.now() - t}ms(${r.status},${n})`; } catch (e) { return `실패 ${Date.now() - t}ms ${e.cause?.code ?? e.name} ${(e.cause?.errors ?? []).map(x => x.code + ' ' + x.address).join(' ')}`; } };
const run = async (name, n, f, init) => { const o = []; for (let i = 0; i < n && Date.now() - T0 < 100000; i++) o.push(await one(f(i), init)); console.log(`${name}: ${o.join(' | ')}`); };
console.log(`노드 ${process.version}`);
await run('DART 목록', 5, i => `${B}/list.json?crtfc_key=${K}&bgn_de=20261001&end_de=20261224&pblntf_ty=C&page_no=${i + 1}&page_count=100`);
await run('DART 회사번호 압축', 1, () => `${B}/corpCode.xml?crtfc_key=${K}`);
await run('DART 원문', 3, () => `${B}/document.xml?crtfc_key=${K}&rcept_no=20261019000001`);
await run('DART 회사 공시', 4, i => `${B}/list.json?crtfc_key=${K}&corp_code=${['00126380', '00164779', '00401731', '00258801'][i]}&bgn_de=20251224&end_de=20261224&page_count=30`);
await run('구글 뉴스', 5, i => `https://news.google.com/rss/search?q=${encodeURIComponent(`"${['제논', '바이다', '피지티', '무신사', '아델'][i]}" when:180d`)}&hl=ko&gl=KR&ceid=KR:ko`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
