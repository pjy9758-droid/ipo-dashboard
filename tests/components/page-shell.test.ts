import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

// 메뉴를 옮겨 다녀도 제목 위치·크기가 같게: 모든 목록 페이지가 같은 틀을 쓴다
const PAGES = ['brokers', 'calendar', 'disclosures', 'holdings', 'league', 'listings', 'overhang', 'policy', 'queue', 'stats', 'weekly'];
describe('same page frame on every menu page', () => {
  for (const p of PAGES) {
    it(`${p}: width 1440, top 48px, title in the shared page size`, () => {
      const css = readFileSync(`src/components/${p}.module.css`, 'utf-8');
      expect(css).toMatch(/^\.wrap \{ max-width: 1440px; margin: 0 auto; padding: 48px 48px /m);
      expect(css).toMatch(/^\.head h1 \{ font-size: var\(--t-page\); line-height: 1\.32;/m);
    });
  }
  it('listings puts its view switch under the title, not above it', () => {
    const src = readFileSync('src/components/ListingsBoard.tsx', 'utf-8');
    expect(src.indexOf('className={s.head}')).toBeLessThan(src.indexOf('className={s.views}'));
  });
});

describe('page titles stay on one line', () => {
  const BOARDS = ['AdminBoard', 'CalendarBoard', 'DealsBoard', 'WeeklyBoard', 'OverhangBoard', 'BrokerBoard', 'ListingsBoard', 'HoldingsBoard',
    'QueueBoard', 'CompeteBoard', 'PolicyBoard', 'StatsBoard', 'CompanyDetail', 'DisclosureSearch', 'LeagueBoard', 'Dashboard'];
  for (const b of BOARDS) {
    it(`${b}: every title uses FitLine (shrinks instead of wrapping)`, () => {
      const src = readFileSync(`src/components/${b}.tsx`, 'utf-8');
      expect(src).not.toMatch(/<h1[\s>]/);
      expect(src).toMatch(/<FitLine/);
    });
  }
});

describe('page subtitles stay on one line', () => {
  const SUBS = ['QueueBoard', 'ListingsBoard', 'StatsBoard', 'BrokerBoard', 'PolicyBoard', 'DealsBoard', 'HoldingsBoard', 'WeeklyBoard', 'DisclosureSearch', 'CompeteBoard'];
  for (const b of SUBS) {
    it(`${b}: the line under the title is a FitLine paragraph`, () => {
      expect(readFileSync(`src/components/${b}.tsx`, 'utf-8')).toMatch(/<FitLine as="p"/);
    });
  }
});

describe('company names never break mid-word on phones', () => {
  it('the name link in list tables stays on one line (the market tag moves to the next line instead)', () => {
    const css = readFileSync('src/components/listings.module.css', 'utf-8');
    expect(css).toMatch(/\.table td\.name a \{ white-space: nowrap; \}/);
    expect(css).not.toMatch(/td\.name \{[^}]*overflow-wrap: anywhere/);
  });
});

describe('섹터별·테마별 표 정렬', () => {
  it('headers sit on one baseline and the number columns are centred under their headers', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf-8');
    expect(css).toMatch(/\.fixed th \{ vertical-align: bottom; \}/);
    expect(css).toMatch(/\.fixed th\.secTh, \.fixed td\.heat \{ text-align: center !important; \}/);
  });
});

describe('표 머리글은 사이트 전체에서 아랫줄 정렬', () => {
  it('globals set table headers to the bottom and modules that set middle on th override it back', () => {
    expect(readFileSync('src/app/globals.css', 'utf-8')).toMatch(/thead th \{ vertical-align: bottom; \}/);
    for (const m of ['brokers', 'overhang', 'weekly', 'holdings'])
      expect(readFileSync(`src/components/${m}.module.css`, 'utf-8'), m).toMatch(/\.table thead th \{ vertical-align: bottom; \}/);
  });
});

describe('홈 목록 단계 칸', () => {
  it('the stage badge sits in the middle of its column, under the centred 단계 header', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.pill \{ justify-self: center;/);
    expect(css).toMatch(/\.listhead > \.c \{ text-align: center; \}/);
  });
});


describe('주소 공유 미리보기 (카카오톡·문자 등)', () => {
  it('has an Open Graph image with the logo, a description and a home-screen icon', () => {
    const layout = readFileSync('src/app/layout.tsx', 'utf-8');
    expect(layout).toMatch(/metadataBase: new URL\('https:\/\/ipoipoipo\.com'\)/);
    expect(layout).toMatch(/openGraph: \{/);
    expect(layout).toMatch(/\/og\.png/);
    expect(layout).toMatch(/twitter: \{ card: 'summary_large_image'/);
    expect(existsSync('public/og.png')).toBe(true);
    expect(existsSync('src/app/icon.png')).toBe(true);
    expect(existsSync('src/app/apple-icon.png')).toBe(true);
  });
  it('the share card text under the image is short (search description stays long)', () => {
    const layout = readFileSync('src/app/layout.tsx', 'utf-8');
    const share = layout.match(/const SHARE_DESC = '([^']*)'/)?.[1] ?? '';
    expect(share.length).toBeGreaterThan(0);
    expect(share.length).toBeLessThanOrEqual(30);
    expect(share).toContain('분석');   // 사이트의 중심은 분석
    expect(layout).toMatch(/og\.png\?v=3/);
    expect(layout).toMatch(/openGraph: \{[^}]*description: SHARE_DESC/);
    expect(layout).toMatch(/twitter: \{[^}]*description: SHARE_DESC/);
    expect(layout).toMatch(/^  description: DESC,/m);
  });
});

describe('덜 템플릿스러운 공통 모양', () => {
  const globals = readFileSync('src/app/globals.css', 'utf-8');
  it('single-choice toggles are underlined text tabs, multi-select toggles carry a check box, selects are underlined', () => {
    expect(globals).toMatch(/button\[aria-pressed\]:not\(\[data-check\]\)/);
    // 여러 개 고르기는 '글자 + 밑줄' (B안): 고른 것은 빨간 밑줄, 체크 상자 없음, 굵기는 같아서 눌러도 폭이 안 바뀜
    expect(globals).not.toMatch(/button\[data-check\]::before/);
    expect(globals).toMatch(/button\[data-check\]\[aria-pressed="true"\]\s*\{[^}]*border-bottom-color:\s*var\(--accent\)/);
    expect(globals).not.toMatch(/button\[data-check\]\[aria-pressed="(true|false)"\]\s*\{[^}]*font-weight/);
    expect(globals).toMatch(/select:not\(\[multiple\]\)/);
  });
  it('multi-select market/type toggles mark themselves data-check', () => {
    for (const f of ['Dashboard', 'DealsBoard', 'ListingsBoard']) {
      const src = readFileSync(`src/components/${f}.tsx`, 'utf-8');
      expect(src, f).toMatch(/data-check/);
    }
  });
  it('the AI summary is a left-ruled block, not a grey rounded box', () => {
    const css = readFileSync('src/components/company.module.css', 'utf-8');
    const ai = css.match(/\.ai \{[^}]*\}/g)!.at(-1)!;
    expect(ai).toMatch(/border-left: 3px solid var\(--accent\)/);
    expect(ai).toMatch(/border-radius: 0/);
  });
});

describe('고른 게 없으면 전체인 필터', () => {
  it('does not grey out unchecked filter toggles', () => {
    expect(readFileSync('src/app/globals.css', 'utf-8')).toMatch(/button\[data-check="filter"\]\[aria-pressed="false"\] \{ color: var\(--g500\)/);
  });
});

describe('쉼표로 바꾸다 어색해진 이름표가 없음', () => {
  it('company and list labels read naturally', () => {
    const company = readFileSync('src/components/CompanyDetail.tsx', 'utf-8');
    for (const l of ['기관 배정', '일반 배정', '우리사주 배정', '신주·구주', '납입·환불']) expect(company).toContain(`<dt>${l}</dt>`);
    expect(company).not.toMatch(/<dt>[^<]*, [^<]*<\/dt>/);
  });
});

describe('상장 리스트 표 머리 정렬', () => {
  it('sort buttons follow the column alignment and keep the arrow on the label line', () => {
    const css = readFileSync('src/components/listings.module.css', 'utf-8');
    expect(css).toMatch(/\.r \.sortBtn \{[^}]*text-align: right/);
    const src = readFileSync('src/components/ListingsBoard.tsx', 'utf-8');
    expect(src).toContain("'\\u00a0↓'");
  });
});

describe('예비심사 순위 표 (휴대폰)', () => {
  it('tints the newer year columns, separates the two years and drops the per-number underline', () => {
    const css = readFileSync('src/components/brokers.module.css', 'utf-8');
    const phone = css.slice(css.lastIndexOf('/* 휴대폰 가독성'));
    expect(phone).toMatch(/:nth-child\(8\)[^{]*\{[^}]*background: var\(--g50\)/);
    expect(phone).toMatch(/border-left: 1px solid var\(--g200\)/);
    expect(phone).toMatch(/\.countBtn \{ text-decoration: none/);
  });
});

describe('통계 기간 탭과 범례 간격', () => {
  it('leaves room between the unit tabs and the colour legend', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf-8');
    expect(css).toMatch(/\.filter \+ \* \{ margin-top: 16px/);
  });
});

describe('home week: today is marked inside its own box', () => {
  it('marks today with a red date only: no line, no background, no shift', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    const last = css.slice(css.lastIndexOf('/* 오늘 날짜는 빨간 글씨만'));
    expect(last).toMatch(/\.weekTop \.day\.today[^{]*\{[^}]*box-shadow:\s*none/);
    const tail = css.slice(css.lastIndexOf('/* 오늘 칸:'));
    expect(tail).toMatch(/\.weekTop \.today \.d,\s*\.weekTop \.today \.d small\s*\{[^}]*color:\s*var\(--accent\)/);
    expect(tail).not.toMatch(/accent-weak/);
  });
});


describe('filter toggles use the page text size', () => {
  it('check toggles inherit the font at 15px instead of the browser button default', () => {
    const g = readFileSync('src/app/globals.css', 'utf-8');
    expect(g).toMatch(/button\[data-check\]\s*\{[^}]*font:\s*inherit[^}]*font-size:\s*var\(--t-body\)/);
  });
});

describe('경쟁력 표는 촘촘하게', () => {
  it('sector/theme table rows use small vertical padding and tight lines', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf-8');
    const tail = css.slice(css.lastIndexOf('/* 경쟁력 표 촘촘하게'));
    expect(tail).toMatch(/\.fixed td\s*\{[^}]*padding:\s*5px 8px/);
    expect(tail).toMatch(/\.fixed td\.heat\s*\{[^}]*line-height:\s*1\.15/);
  });
});

describe('select boxes use the page text size', () => {
  it('selects inherit the font at 15px (low specificity so page classes still win)', () => {
    const g = readFileSync('src/app/globals.css', 'utf-8');
    expect(g).toMatch(/:where\(select:not\(\[multiple\]\)\)\s*\{[^}]*font:\s*inherit[^}]*font-size:\s*var\(--t-body\)/);
  });
});

describe('상장 리스트 보기 탭 크기', () => {
  it('상장 / 미승인·철회 tabs are 16px', () => {
    const css = readFileSync('src/components/listings.module.css', 'utf-8');
    expect(css.slice(css.lastIndexOf('/* 보기 탭 글자'))).toMatch(/\.views button\s*\{[^}]*font-size:\s*var\(--t-item\)/);
  });
});

describe('심사 목록: 업종 칸 간격', () => {
  it('업종 starts with a gap after 매출·순이익 in header and rows', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.rvList \.indCol\s*\{[^}]*padding-left:\s*28px/);
  });
});

describe('홈 필터도 B안만', () => {
  it('home chips draw no check box of their own', () => {
    expect(readFileSync('src/components/dashboard.module.css', 'utf-8')).not.toMatch(/\.chip(\.off)?::before/);
  });
});

describe('월별 청구·승인 그래프는 붉은 톤', () => {
  it('approval bars use the site red, not green', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    expect(css).toMatch(/\.pApproved\s*\{[^}]*background:\s*var\(--accent\)/);
  });
});

describe('섹터별 표는 화면 너비를 꽉 채운다', () => {
  it('the sector table fills the width and its sector columns share the space', () => {
    const src = readFileSync('src/components/CompeteBoard.tsx', 'utf8');
    expect(src).toContain('${s.fixed} ${s.narrow} ${s.fill}');
    expect(src).toMatch(/sector\.sectors\.map\(x => <col key=\{x\} data-sector="" \/>\)/);
    const css = readFileSync('src/components/stats.module.css', 'utf8');
    expect(css).toMatch(/\.table\.fixed\.narrow\.fill\s*\{\s*width:\s*100%/);
  });
});

describe('예비심사 승인율 표도 화면 너비를 꽉 채운다', () => {
  it('the approval table spans the width and the 구성 bar column takes the extra space', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf8');
    expect(css).toMatch(/\.table\.rateNarrow\s*\{\s*width:\s*100%/);
    expect(css).toMatch(/\.rateNarrow td:has\(> \.mix\)[^{]*\{[^}]*width:\s*auto/);
    expect(css).toMatch(/\.rateNarrow \.mix\s*\{[^}]*width:\s*100%/);
  });
});

describe('홈 뉴스 두 칸의 제목 높이', () => {
  it('the two news boxes side by side start at the same height', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    expect(css).toMatch(/\.bottom \.news \+ \.news\s*\{\s*margin-top:\s*0/);
  });
});

describe('시장 숫자 칸 수는 화면 폭을 따른다', () => {
  it('the phone rule for .factGrid comes after its base rule', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    const base = css.indexOf('.factGrid { display: grid'), phone = css.lastIndexOf('.factGrid { grid-template-columns: repeat(2');
    expect(base).toBeGreaterThan(-1);
    expect(phone).toBeGreaterThan(base);
  });
});

describe('리그테이블 최근 대표주관 칸', () => {
  it('keeps a gap after 인수수수료 instead of sitting right next to it', () => {
    const css = readFileSync('src/components/league.module.css', 'utf8');
    expect(css).toMatch(/\.recent\s*\{[^}]*padding-left:\s*(2[4-9]|3\d)px/);
  });
});

describe('통계 머리글은 짧게', () => {
  it('title and subtitle share one row and the page starts higher', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf8');
    const tail = css.slice(css.lastIndexOf('/* 통계 머리글 줄이기'));
    expect(tail).toMatch(/\.head\s*\{[^}]*display:\s*flex/);
    expect(tail).toMatch(/\.wrap\s*\{[^}]*padding-top:\s*(2\d|3[0-2])px/);
  });
});

describe('투자위험 표 머리 칸', () => {
  it('header cells stay on one line', () => {
    expect(readFileSync('src/components/risks.module.css', 'utf8')).toMatch(/\.t th\s*\{[^}]*white-space:\s*nowrap/);
  });
});

describe('휴대폰 딜 목록 칸 폭', () => {
  it('fixes the company column width on phones so it does not take the spare room', () => {
    const css = readFileSync('src/components/deals.module.css', 'utf8');
    const tail = css.slice(css.lastIndexOf('/* 휴대폰 딜 목록'));
    expect(tail).toMatch(/table-layout:\s*fixed/);
    expect(tail).toMatch(/td:nth-child\(1\)\s*\{[^}]*width:\s*3\d%/);
  });
});

describe('주관사 표 머리 글자와 숫자 정렬', () => {
  it('the sort arrow floats outside the label so header text lines up with the numbers', () => {
    const css = readFileSync('src/components/brokers.module.css', 'utf8');
    const tail = css.slice(css.lastIndexOf('/* 정렬 화살표'));
    expect(tail).toMatch(/\.arrow\s*\{[^}]*position:\s*absolute/);
  });
});

describe('홈: 탭 줄 오른쪽 필터 드롭다운', () => {
  it('sits on the tab row, marks a changed dropdown red, and hides on phones like before', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.tabRow\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.dd > button\[data-changed\]\s*\{[^}]*var\(--accent\)/);
    expect(css).toMatch(/\.drops,[^{]*\{ display: none !important; \}/);
  });
});

describe('휴대폰 메타 줄과 메뉴', () => {
  it('meta items may wrap on phones, and the top menu gap is narrow enough for all seven groups', () => {
    const meta = readFileSync('src/components/metaline.module.css', 'utf-8');
    expect(meta).toMatch(/@media \(max-width: 640px\)[^@]*\.meta > span\s*\{[^}]*white-space:\s*normal/);
    const nav = readFileSync('src/components/sitenav.module.css', 'utf-8');
    expect(nav).toMatch(/@media \(max-width: 640px\)[^@]*\.links\s*\{[^}]*gap:\s*10px/);
    const co = readFileSync('src/components/company.module.css', 'utf-8');
    expect(co).toMatch(/@media \(max-width: 640px\)[^@]*\.dl\s*\{[^}]*grid-template-columns:\s*minmax\(96px, max-content\) minmax\(0, 1fr\)/);
  });
});

describe('심사 대기 현황 글씨 크기', () => {
  it('company names use the name step and their market/underwriter line the label step', () => {
    const css = readFileSync('src/components/queue.module.css', 'utf-8');
    expect(css).toMatch(/\.who a\s*\{[^}]*font-size:\s*var\(--t-item\)/);
    expect(css).toMatch(/\.who small\s*\{[^}]*font-size:\s*var\(--t-label\)/);
    expect(css).toMatch(/\.list em\s*\{[^}]*font-size:\s*var\(--t-body\)/);
  });
});

describe('달력 색은 차분하게 (C안: 회색 계열 + 중요한 것만 색)', () => {
  it('most events are grey; 청약 red, 상장 dark, 수요예측 pale navy; no left stripe', () => {
    const css = readFileSync('src/components/calendar.module.css', 'utf-8');
    expect(css).toMatch(/\.bar\s*\{[^}]*background:\s*var\(--t\)[^}]*color:\s*var\(--c\)/);
    expect(css).not.toMatch(/inset 3px 0 0/);
    expect(css).toMatch(/\.subscription\s*\{[^}]*--t:\s*#c8283e/);
    expect(css).toMatch(/\.listing\s*\{[^}]*--t:\s*#333d4b/);
    expect(css).toMatch(/\.demand\s*\{[^}]*--t:\s*#e4e9f0/);
    for (const k of ['filing', 'unlock', 'expiry']) expect(css).toMatch(new RegExp(`\\.${k}\\s*\\{[^}]*--t:\\s*var\\(--g100\\)`));
    expect(css).toMatch(/\.bar span\s*\{[^}]*white-space:\s*nowrap/);
  });
});

describe('홈 드롭다운 안 선택지 (C안)', () => {
  it('chosen options show a check on the right instead of any underline', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.ddMenu\[data-list\] button\[data-check\]\s*\{[^}]*border:\s*0\s*!important/);
  });
});

describe('메뉴·제목 글씨 크기는 한곳에서 정한다', () => {
  const css = (f: string) => readFileSync(`src/components/${f}`, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
  const files = readdirSync('src/components').filter(f => f.endsWith('.module.css'));
  const rules = (f: string) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), size: m[2].match(/font-size:\s*([^;]+)/)?.[1].trim() })).filter(r => r.size);
  it('globals.css holds the steps, smaller on phones', () => {
    const g = readFileSync('src/app/globals.css', 'utf-8');
    expect(g).toMatch(/:root \{ --t-num: 40px; --t-page: 28px; --t-sec: 20px; --t-item: 16px; --t-menu: 16px; --t-body: 15px; --t-label: 14px; --t-help: 13px; --t-note: 13px; --t-tag: 11px; \}/);
    expect(g).toMatch(/@media \(max-width: 960px\) \{ :root \{ --t-menu: 15px; --t-page: 22px; --t-sec: 18px; --t-item: 15px; \} \}/);
  });
  it('no page sets its own size for a heading', () => {
    const own: string[] = [];
    for (const f of files) for (const r of rules(f)) {
      if (f === 'sitefooter.module.css' || /\.grp h3/.test(r.sel)) continue;      // 유의사항, 위험 분류 꼬리표는 제목이 아니라 라벨
      const last = r.sel.split(',').map(x => x.trim()).filter(x => /(\bh[123]|\.h2|\.asideTitle|\.focus b)$/.test(x));
      if (/^var\(--t-num\)$/.test(r.size!) && r.sel === '.hero h1') continue;   // 메인 맨 위 문장만 PC에서 40px (사용자 결정, 2026-12-26)
      if (last.length && !/^var\(--t-(page|sec|item)\)$/.test(r.size!)) own.push(`${f} ${r.sel} ${r.size}`);
    }
    expect(own).toEqual([]);
  });
  it('the top menu and the tab row under it share one size', () => {
    const nav = rules('sitenav.module.css');
    for (const sel of ['.nav a', '.tabs a']) expect(nav.filter(r => r.sel === sel).map(r => r.size)).toEqual(['var(--t-menu)']);
  });
});

describe('통계 상장 유형 고르기: 휴대폰에서도 한 줄', () => {
  it('does not wrap on a phone, and drops the visible label to make room', () => {
    const css = readFileSync('src/components/stats.module.css', 'utf8');
    const phone = css.slice(css.indexOf('/* 상장 유형 고르기: 휴대폰'));
    expect(phone).toMatch(/\.typePick\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(phone).toMatch(/\.typeLab\s*\{[^}]*display:\s*none/);
  });
});

describe('홈: 휴대폰에서는 계산기가 맨 아래', () => {
  it('on a phone the calculator is ordered after everything else on the home page', () => {
    const css = readFileSync('src/components/homeextras.module.css', 'utf8');
    const phone = css.slice(css.indexOf('/* 휴대폰 순서'));
    expect(phone).toMatch(/\.page\[class\]\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/);
    expect(phone).toMatch(/\.stack,\s*\.stack \.row\s*\{[^}]*display:\s*contents/);
    expect(phone).toMatch(/\.stack \[data-testid='allot'\]\s*\{[^}]*order:\s*1/);
    expect(readFileSync('src/components/Dashboard.tsx', 'utf8')).toContain('className={`${s.main} ${x.page}`}');
  });
});

describe('작은 옛날 모니터(1024 폭)에서도 옆으로 밀리지 않게', () => {
  const css = (f: string) => readFileSync(`src/components/${f}`, 'utf-8');
  it('the top menu tightens and the search box can shrink', () => {
    expect(css('sitenav.module.css')).toMatch(/@media \(min-width: 961px\) and \(max-width: 1199px\) \{ \.nav \{ gap: 20px; \} \.searchDesk \{ min-width: 0; flex: 0 1 260px; \}/);
    expect(css('searchbox.module.css')).toMatch(/@media \(min-width: 961px\) and \(max-width: 1199px\) \{ \.wrap \{ flex-shrink: 1; min-width: 0; \}/);
  });
  it('broker tables fit in 928px (1024 minus the page margins)', () => {
    expect(css('brokers.module.css')).toMatch(/@media \(min-width: 961px\) and \(max-width: 1199px\) \{ \.table \{ min-width: 0; \}/);
    const cols = css('league.module.css').match(/@media \(min-width: 961px\) and \(max-width: 1199px\) \{ \.listhead, \.row \{ grid-template-columns: ([^;]+); gap: (\d+)px/)!;
    const px = [...cols[1].matchAll(/(\d+)px/g)].map(m => Number(m[1]));
    expect(px.reduce((a, b) => a + b, 0) + Number(cols[2]) * 6).toBeLessThanOrEqual(928);
  });
});

describe('관리자: 나란한 두 표', () => {
  it('the short device table keeps its own row height instead of stretching to the page table', () => {
    expect(readFileSync('src/components/admin.module.css', 'utf-8')).toMatch(/\.two\s*\{[^}]*align-items:\s*start/);
  });
});

describe('유사 딜 목록은 1280에서도 오른쪽이 잘리지 않는다', () => {
  it('lets the business column shrink on ordinary laptops', () => {
    expect(readFileSync('src/components/deals.module.css', 'utf-8')).toMatch(/@media \(min-width: 1200px\) and \(max-width: 1340px\) \{ \.dealT td\.biz \{ min-width: 2[01]\dpx/);
  });
});

describe('기업 상세 폭', () => {
  it('is as wide as the other pages, with three info columns on a wide PC', () => {
    const css = readFileSync('src/components/company.module.css', 'utf-8');
    expect(css).toMatch(/\.wrap \{ max-width: 1440px;/);
    expect(css).toMatch(/@media \(min-width: 1200px\) \{[^@]*\.grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  });
});

describe('청약 배정 계산기: 잘리거나 쪼개지지 않게', () => {
  it('keeps the share count on one line, and gives the company picker a full row on narrow PCs', () => {
    const css = readFileSync('src/components/homeextras.module.css', 'utf8');
    expect(css).toMatch(/\.result b \{[^}]*white-space: nowrap/);
    expect(css).toMatch(/@media \(min-width: 641px\) and \(max-width: 1200px\) \{ \.form label:first-child \{ grid-column: 1 \/ -1; \} \}/);
  });
});

describe('태블릿 너비의 심사 표', () => {
  it('gives the date column room for the approval expiry, so it is neither cut off nor split', () => {
    const m = readFileSync('src/components/dashboard.module.css', 'utf-8').match(/@media \(min-width: 641px\) and \(max-width: 960px\) \{ \.listhead\.rvList, \.rvList \.row \{ grid-template-columns: 24px minmax\(0, 1fr\) (?:\d+px|minmax\(\d+px, 1fr\)) (\d+)px/);
    expect(Number(m![1])).toBeGreaterThanOrEqual(120);
  });
});

describe('좁은 PC 화면(폰에서 PC 화면 보기 포함)의 상장 목록', () => {
  it('keeps the bid bar, the general subscription rate and the return since the offer beside the track; nothing gives way, the financials included', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/@media \(max-width: 960px\) \{ \.bidCol, \.retCol \{ display: none !important; \} \}/); expect(css).not.toMatch(/max-width: 1240px\) \{ \.bidCol/);
    const mid = css.match(/@media \(min-width: 961px\) and \(max-width: 1240px\) \{\n([\s\S]*?)\n\}/)![1];
    expect(mid).not.toMatch(/display: none/); expect(css).not.toMatch(/1440px\) \{ \.rvList \.finCol/);
    const x = readFileSync('src/components/CompanyRows.tsx', 'utf-8'); expect(x.match(/\$\{s\.col\} \$\{s\.retCol\}`\} data-testid="return"/g)).toHaveLength(2);
  });
});

describe('오버행 휴대폰의 남은 날', () => {
  it('D-10 stays on one line', () => {
    expect(readFileSync('src/components/overhang.module.css', 'utf-8')).toMatch(/\.when span \{[^}]*white-space: nowrap;[^}]*display: inline-block;/);
  });
});

describe('작은 휴대폰(320~390)에서 화면이 옆으로 밀리지 않게', () => {
  const css = (f: string) => readFileSync(`src/${f}`, 'utf-8');
  it('company facts wrap inside their cell when a value is wider than it: grades, web addresses, date ranges', () => {
    const c = css('components/company.module.css');
    expect(c).toMatch(/max-width: 640px\) \{\n  \.dl dd b, \.dl dd span \{[^}]*display: inline-block;[^}]*max-width: 100%;[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/);
    expect(c).toMatch(/\.dl dd \.gradeLine \{ display: block; white-space: normal;/);
    expect(c).toMatch(/\.amend span \{ display: block; white-space: normal; \}/);
  });
  it('the band heading on the listings page takes two lines when it has to', () => { expect(css('components/listings.module.css')).toMatch(/max-width: 360px\) \{ \.mixHead \{ flex-wrap: wrap; \} \}/); });
  it('titles are free to wrap on phones until the script has fitted them', () => {
    expect(css('components/FitLine.tsx')).not.toMatch(/style=\{\{ whiteSpace/); expect(css('app/globals.css')).toMatch(/@media \(min-width: 641px\) \{ \[data-fit='line'\] \{ white-space: nowrap; \} \}/);
  });
  it('the five stage tabs on the home page do not run into each other', () => { expect(css('components/dashboard.module.css')).toMatch(/@media \(max-width: 360px\) \{ \.tabs \{ gap: 6px; \} \.tabs button \{ font-size: 11px/); });
  it('at 320 the track is written in full instead of cut with dots', () => { expect(css('components/dashboard.module.css')).toMatch(/@media \(max-width: 340px\) \{[^@]*\.nm > span \{ white-space: normal;/); });
  it('the menu and the listings table fit a 320 screen, and a price date drops to the next line', () => {
    expect(css('components/sitenav.module.css')).toMatch(/@media \(max-width: 340px\) \{ \.links \{ gap: 6px; \}/);
    expect(css('components/listings.module.css')).toMatch(/@media \(max-width: 360px\) \{ \.table\.table td, \.table\.table th/);
    expect(css('components/company.module.css')).toMatch(/\.keyfacts dd small \{ display: inline-block; \}/);
  });
  it('a long SPAC name breaks before 스팩, not in the middle', () => { expect(css('components/CompanyDetail.tsx')).toMatch(/className=\{s\.spacName\}>\{breakName\(/); });
});

describe('회색 글씨는 읽힌다', () => {
  const g = readFileSync('src/app/globals.css', 'utf-8');
  const hex = (n: string) => g.match(new RegExp(`--${n}:(#[0-9a-f]{6})`))![1];
  const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const cr = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  it('text greys reach 4.5:1 on white, the pale grey and the pale red backgrounds', () => { for (const n of ['g500', 'g600']) for (const bg of ['#ffffff', hex('g50'), hex('g100'), '#fdeef0']) expect(cr(hex(n), bg)).toBeGreaterThanOrEqual(4.5); });
  it('no text uses the paler greys', () => { for (const f of readdirSync('src/components').filter(x => x.endsWith('.css') && !/^shiba/.test(x))) expect(readFileSync(`src/components/${f}`, 'utf-8')).not.toMatch(/[ {;]color: var\(--g400\)/); expect(g).not.toMatch(/[ {;]color: var\(--g400\)/); });
});

describe('모든 화면: 흰 바탕에 떠 있는 부드러운 회색 상자', () => {
  const read = (f: string) => readFileSync(`src/components/${f}.module.css`, 'utf-8'), g = readFileSync('src/app/globals.css', 'utf-8');
  const css = read('dashboard'), co = read('company');
  it('one set of tokens holds the ground, the box and its soft edge; phones get a smaller side margin', () => {
    expect(g).toMatch(/--ground: #fff; --box: #f6f7f9; --box-r: 24px; --box-gap: 22px; --box-side: -24px; --box-pad: 22px 24px;/);
    expect(g).toMatch(/@media \(max-width: 960px\) \{ :root \{ --box-r: 22px; --box-gap: 16px; --box-side: -12px; --box-pad: 20px 12px; --box-shade: [^;]+; \} \}/);
    expect(g).not.toMatch(/body:has/); expect(g).toMatch(/:is\(\[data-box\], \[data-boxes\]\) \{ --cell: var\(--box\); --g50: #[0-9a-f]{6}; --g100: #[0-9a-f]{6}; --g200: #[0-9a-f]{6}; \}/);
    for (const f of ['Dashboard', 'CompanyDetail']) expect(readFileSync(`src/components/${f}.tsx`, 'utf-8')).toContain('data-boxes=""');
  });
  it('the edge melts: no line, a wide shadow that falls below the box and never reaches the box above it', () => {
    const all = [...g.matchAll(/--box-shade: ([^;]+);/g)].map(m => m[1]), gaps = [22, 16]; expect(all).toHaveLength(2);
    all.forEach((e, i) => { const parts = [...e.matchAll(/0 (\d+)px (\d+)px (?:(-\d+)px )?rgba\(25, 31, 50/g)]; expect(parts.length).toBe(3); for (const [, y, blur, spread] of parts) expect(+blur + +(spread ?? 0) - +y, e).toBeLessThanOrEqual(gaps[i]); });
  });
  it('every box on both pages uses the tokens', () => {
    for (const [f, n] of [['dashboard', 3], ['homepricing', 1], ['homeextras', 1], ['company', 1]] as const) expect((read(f).match(/border-radius: var\(--box-r\); background: var\(--box-fill\); box-shadow: var\(--box-shade\);/g) ?? []).length, f).toBe(n);
    expect(css).toMatch(/\.listhead \{[^}]*background: var\(--cell, #fff\);/);
  });
  it('every other page marks its blocks with data-box, and one rule draws them', () => {
    expect(g).toMatch(/\[data-box\]\[data-box\] \{ margin: var\(--box-gap\) var\(--box-side\) 0; padding: var\(--box-pad\); border: 0; border-radius: var\(--box-r\); background: var\(--box-fill\); box-shadow: var\(--box-shade\); \}/);
    expect(g).toMatch(/@media print \{ \[data-box\]\[data-box\][^}]*box-shadow: none/);
    const boards = readdirSync('src/components').filter(f => /Board\.tsx$/.test(f)).concat('DisclosureSearch.tsx', 'PerformanceSection.tsx', 'YearCompare.tsx');
    expect(boards.filter(f => !/data-box=""/.test(readFileSync(`src/components/${f}`, 'utf-8')) )).toEqual([]);
  });
  it('boxes side by side keep the same gap as stacked ones', () => {
    expect(g).toMatch(/\[data-boxrow\]\[data-boxrow\] \{ gap: var\(--box-gap\); margin: var\(--box-gap\) var\(--box-side\) 0; \} \[data-boxrow\] > \[data-box\]\[data-box\] \{ margin: 0; \}/);
    for (const f of ['Risks', 'Deals', 'Policy']) expect(readFileSync(`src/components/${f}Board.tsx`, 'utf-8'), f).toContain('data-boxrow=""');
  });
  it('sticky heads and first columns inside a box take its colour, not white', () => {
    for (const [f, re] of [['brokers', /\.table thead \{[^}]*background: var\(--cell, #fff\)/], ['league', /\.listhead \{[^}]*background: var\(--cell, #fff\)/], ['listings', /\.table thead th \{ position: sticky[^}]*background: var\(--cell, #fff\)/], ['calendar', /\.dow \{[^}]*background: var\(--cell, #fff\)/], ['stats', /\.wide th:first-child[^}]*background: var\(--cell, #fff\)/], ['risks', /first-child \{ position: sticky[^}]*background: var\(--cell, #fff\)/]] as const) expect(read(f), f).toMatch(re);
  });
  it('the red bar stays inside the summary box only', () => { expect(co).toMatch(/\.boxes > \.ai:not\(\.noBar\)::before, \.boxes > \.summary::before \{[^}]*background: var\(--accent\)/); });
});

describe('메인 맨 위 문장', () => {
  const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
  it('the bar that follows the scroll hides what passes under it from edge to edge, without clipping the filter menus', () => {
    expect(css).toMatch(/\.heroTop::before \{[^}]*z-index: -1; background: var\(--ground\); box-shadow: 0 0 0 100vmax var\(--ground\); clip-path: inset\(0 -100vmax\); \}/);
    expect(css).not.toMatch(/\.heroTop \{[^}]*(clip-path|overflow)/);
  });
  it('is 40px on PC only; phones keep their size', () => { expect(css).toMatch(/@media \(min-width: 961px\) \{[^@]*\.hero h1 \{ font-size: var\(--t-num\);/); });
});

it('휴대폰 메뉴는 보이는 모양은 그대로 두고 누르는 자리만 44px 가까이 넓힌다', () => {
  const css = readFileSync('src/components/sitenav.module.css', 'utf-8');
  expect(css).toMatch(/@media \(max-width: 960px\) \{\s*\.links \{ margin-top: -8px; padding-top: 12px; overflow-y: hidden; \}\s*\.links a::before \{[^}]*inset: -12px -5px;/);
  expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.tabs a \{ position: relative; \}\s*\.tabs a::before \{[^}]*inset: -6px -9px 0;/);
});

it('목록의 순위 숫자는 두 자리여도 한 줄로', () => { expect(readFileSync('src/components/dashboard.module.css', 'utf-8')).toMatch(/\.rank \{[^}]*white-space: nowrap;/); });

it('휴대폰의 상장 유형 고르기는 양 끝으로 벌리지 않고 왼쪽부터 붙인다 (사용자 결정, 2026-12-26)', () => {
  for (const [f, c] of [['stats', 'typePick'], ['league', 'types'], ['brokers', 'types'], ['listings', 'typeRow']] as const) {
    const css = readFileSync(`src/components/${f}.module.css`, 'utf-8'), rules = [...css.matchAll(new RegExp(`\\.${c} \\{([^}]*)\\}`, 'g'))].map(m => m[1]).join(' ');
    expect(rules, f).not.toContain('space-between'); expect(rules, f).toContain('gap: var(--type-gap)');
  }
  expect(readFileSync('src/app/globals.css', 'utf-8')).toMatch(/--type-gap: clamp\(3px, calc\(\(100vw - 320px\) \* \.07 \+ 3px\), 8px\);/);
});

it('심사 청구 순위의 두 줄 머리 사이로 아랫줄이 비치지 않고, 폰의 월별 막대 아래에 빈자리가 없다', () => {
  expect(readFileSync('src/components/brokers.module.css', 'utf-8')).toMatch(/\.table \{[^}]*border-collapse: separate; border-spacing: 0;/);
  expect(readFileSync('src/components/listings.module.css', 'utf-8')).toMatch(/@media \(max-width: 720px\) \{ \.bars \{ gap: 3px; height: 118px; \} \.barCol \{ grid-template-rows: 18px 1fr 18px; \}/);
});

describe('신고서 제출 탭의 칸 너비', () => {
  it('공모금액 범위(1,984~2,436억)와 사업모델 특례가 잘리지 않을 만큼 넓다', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8'), last = (sel: string) => css.split(sel).slice(1).map(x => x.match(/grid-template-columns: ([^;]+);/)![1]);
    const px = (cols: string) => cols.match(/\d+px/g)!.map(x => parseInt(x)), wide = px(last('.listhead.flList, .list.flList .row')[0]), narrow = px(last('.listhead.ffList.flList, .list.ffList.flList .row')[0]);
    expect(wide.at(-1)).toBeGreaterThanOrEqual(150); expect(narrow.at(-1)).toBeGreaterThanOrEqual(132); expect(narrow[2]).toBeGreaterThanOrEqual(65);
  });
});

describe('수요예측·청약 탭의 칸 너비 (가짜 자료로 확인, 2026-12-27)', () => {
  const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
  it('칸을 똑같이 나누지 않고 내용 길이만큼 나눈다: 넓은 화면까지 폭마다 칸 수가 맞는다', () => {
    const cols = (k: string) => css.split(`.listhead.${k}, .list.${k} .row {`).slice(1).map(x => x.match(/grid-template-columns: ([^;]+);/)![1].match(/minmax|var\(--(no|tr)\)/g)!.length);
    expect(cols('dfList')).toEqual([12, 13, 14]); expect(cols('sbList')).toEqual([13, 14, 16]);   // 961~1400, 1401~1440, 1441~
  });
});

describe('상자 그림자의 길이', () => {
  it('윗상자의 그림자가 아랫상자에 닿지 않는다: 내려오는 끝이 상자 사이 간격을 넘지 않는다 (사용자 결정, 2026-12-28)', () => {
    const g = readFileSync('src/app/globals.css', 'utf-8'), num = (k: string) => [...g.matchAll(new RegExp(`--${k}: ([^;]+);`, 'g'))].map(m => m[1]), gaps = num('box-gap').map(parseFloat), all = num('box-shade');
    expect(gaps).toEqual([22, 16]); expect(all).toHaveLength(2);
    all.forEach((e, i) => { for (const part of e.split(/,(?![^(]*\))/)) { const [y, blur, spread = 0] = part.match(/-?\d+(?=px)/g)!.map(Number); expect(y + blur + spread, part).toBeLessThanOrEqual(gaps[i]); } });
  });
});

describe('고르기 단추의 글씨 크기는 어느 화면이나 본문과 같다 (사용자 요청, 2026-12-28)', () => {
  it('브라우저 기본 크기(13.3px)로 남는 단추가 없다', () => { expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/:where\(button\[aria-pressed\]:not\(\[data-check\]\)\) \{ font: inherit; font-size: var\(--t-body\); font-weight: 600; \}/); });
});

describe('다른 화면의 표 스타일에 기대는 칸', () => {
  it("td.이름만으로 정한 규칙이 없다: 표의 '.table td'와 힘이 같아, 빌드 순서에 따라 줄바꿈이 꺼져 표가 상자를 뚫었다", () => {
    const bad = readdirSync('src/components').filter(f => f.endsWith('.module.css')).flatMap(f => readFileSync(`src/components/${f}`, 'utf-8').split('\n').filter(l => /(^|,\s*)t[dh]\.[\w-]+\s*[,{]/.test(l)).map(l => `${f}: ${l.slice(0, 60)}`));
    expect(bad).toEqual([]);
  });
});

describe('잘리던 두 화면', () => {
  it('보유 물량은 1280에서 비고 칸을 좁히고, 주간 리포트의 긴 회사 이름은 줄을 넘긴다', () => {
    expect(readFileSync('src/components/holdings.module.css', 'utf-8')).toMatch(/min-width: 961px\) and \(max-width: 1439px\) \{[^\n]*\.memo \{ min-width: 140px; \}/);
    expect(readFileSync('src/components/weekly.module.css', 'utf-8')).toMatch(/\.next li a \{[^}]*overflow-wrap: anywhere/);
  });
});

describe('굴러가는 숫자의 높이', () => {
  it('멈춰 있으면 진짜 글자를 보인다: 띠를 소수 px로 옮기면 자리마다 높이가 어긋났다', () => {
    const css = readFileSync('src/components/rollnumber.module.css', 'utf-8');
    expect(css).toMatch(/--gap: min\(1, max\(var\(--d\) - var\(--e\), var\(--e\) - var\(--d\)\) \* 1000\)/);   // 두 값은 구르는 동안에만 다르다
    expect(css).toMatch(/\.d::before \{[^}]*opacity: var\(--gap\)/);
    expect(css).not.toMatch(/text-fill-color: transparent/);
  });
});

describe('메인의 IPO 뉴스와 정책 뉴스', () => {
  const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
  it('두 상자는 너비와 높이가 같다', () => { const b = css.match(/^\.bottom \{[^}]*\}/m)![0]; expect(b).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))'); expect(b).toContain('align-items: stretch'); });
  it('언론사와 날짜는 한 줄이다: 모든 span을 block으로 만드는 규칙이 없다', () => { expect(css).not.toMatch(/^\.news span \{/m); expect(css).toMatch(/^\.news li > span \{ display: flex;/m); });
});

describe('굴러가는 숫자가 가짜 스크롤을 만들지 않는다', () => {
  it('숫자띠는 overflow: clip으로 자른다 (clip-path는 눈에만 안 보일 뿐 스크롤 길이에 들어간다)', () => { const css = readFileSync('src/components/rollnumber.module.css', 'utf-8'); expect(css).toContain('overflow: clip'); expect(css).not.toContain('clip-path: inset'); });
});
describe('눌러 펼친 줄은 촘촘하다', () => {
  it('통계의 증권사, 회사 줄', () => { expect(readFileSync('src/components/stats.module.css', 'utf-8')).toMatch(/\.table \.subRow td \{[^}]*padding-top: 3px; padding-bottom: 3px;/); });
});

describe('줄에 마우스를 올린 색', () => {
  const rows: [string, string][] = [['homepricing', '.row'], ['league', '.row'], ['dashboard', '.row'], ['dashboard', '.pRow'], ['listings', '.table tbody tr'], ['brokers', '.table tbody tr'], ['stats', '.clickRow'], ['ratio', '.table tbody tr']];
  it.each(rows)('%s %s: 휴대폰에서는 누른 줄에 회색이 남지 않고, 펼친 줄은 PC에서도 바탕 그대로', (f, sel) => {
    const css = readFileSync(`src/components/${f}.module.css`, 'utf-8'), open = ':not([aria-expanded="true"], :has([aria-expanded="true"]))';
    expect(css).toContain(`@media (hover: hover) and (min-width: 961px) { ${sel}${open}:hover`);
    const esc = sel.replace(/[.]/g, '\\.'); expect(css).not.toMatch(new RegExp(`(^|\\} |\\{ )${esc}:hover( td| > \\*)? \\{ background: var`, 'm'));
  });
});

describe('마우스를 올렸을 때의 밑줄은 PC에서만 (사용자가 찾은 오류, 2026-12-29: 폰에서 누르면 % 밑에 줄이 남음)', () => {
  it('폰은 누른 뒤에도 :hover가 남는다: 밑줄 규칙은 모두 넓은 화면의 마우스에만 건다. 삼성 인터넷은 폰도 hover: hover라고 답해 너비도 본다', async () => {
    const { readFileSync, readdirSync } = await import('node:fs'); const bad: string[] = [];
    for (const f of readdirSync('src/components').filter(x => x.endsWith('.css'))) {
      const s = readFileSync(`src/components/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), stack: string[] = []; let buf = '';
      for (const ch of s) {
        if (ch === '{') { stack.push(buf.trim()); buf = ''; } else if (ch === '}') { const sel = stack.pop() ?? ''; if (sel.includes(':hover') && buf.includes('underline') && !stack.some(m => m.includes('hover: hover') && m.includes('min-width: 961px'))) bad.push(`${f} ${sel}`); buf = ''; } else buf += ch;
      }
    }
    expect(bad).toEqual([]);
    expect(readFileSync('src/components/homepricing.module.css', 'utf8')).not.toMatch(/\.row:hover b/);   // 굴러가는 숫자에는 밑줄이 그려지지 않아 %에만 생긴다
  });
});

describe('밑줄이 있는 굴림 숫자 (2026-12-29: "8건"에서 "건"에만 줄이 그어짐)', () => {
  it('숫자 칸은 글자처럼 이어지지 않아, 감싼 글의 밑줄을 물려받아 그린다', async () => {
    const s = (await import('node:fs')).readFileSync('src/components/rollnumber.module.css', 'utf8');
    expect(s).toMatch(/\.d\.d \{[^}]*text-decoration: inherit;/); expect(s).toMatch(/\.w\.w \{[^}]*text-decoration: inherit;/); expect(s).toMatch(/\.w\.w \{[^}]*overflow-clip-margin: \.25em;/);
  });
});

describe('맨 위 문장의 시작 자리 (사용자가 찾은 오류, 2026-12-29)', () => {
  it('PC의 40px 글자는 글자 왼쪽 여백이 커서 아래 줄보다 1px 들어가 보인다: 그만큼 당긴다', async () => {
    const css = (await import('node:fs')).readFileSync('src/components/dashboard.module.css', 'utf8'); expect(css).toMatch(/\.hero h1 \{ font-size: var\(--t-num\); line-height: 1\.25; margin-left: -1px; \}/);
  });
});

describe('메인 일정 칸의 폰 날짜 (2026-12-29: 12.28 월의 요일이 아랫줄로 내려갔다)', () => {
  it('달까지 적은 날짜와 요일이 한 줄에 들어갈 너비를 준다', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    expect(css).toMatch(/@media \(max-width: 960px\) \{ \.weekTop \.day \{ grid-template-columns: 56px minmax\(0, 1fr\); gap: 8px; \} \.weekTop \.d \{ white-space: nowrap;/);
    expect(css).toMatch(/@media \(max-width: 340px\) \{ \.weekTop \.day \{ grid-template-columns: 56px minmax\(0, 1fr\); gap: 4px; \} \}/);   // 320에서 긴 스팩 이름이 상자 밖으로 나갔다
  });
});

describe('일정 카드 (사용자 요청, 2026-12-30: 뒷장은 넘어갈 것처럼 보여 없앴다)', () => {
  const css = readFileSync('src/components/dashboard.module.css', 'utf8');
  it('뒷장 없이 다른 상자와 같은 자리와 너비로 놓이고, 긴 이름은 꼬리표 아랫줄로 내려간다', () => {
    expect(css).not.toMatch(/weekBack|--peek/); expect(css).toMatch(/\.weekDeck \{ position: relative; z-index: 1; margin: var\(--box-gap\) var\(--box-side\) 0; \}/);
    expect(css.match(/\.weekDeck \.weekTop \{[^}]*\}/)![0]).not.toMatch(/border|shadow/); expect(css).toMatch(/\.weekDeck \.evLink \{ flex-wrap: wrap;/);
  });
});

describe('월별 예비심사 막대 위 숫자 (2026-12-29: 평균 점선이 숫자를 지나갔다)', () => {
  it('숫자 뒤에 상자와 같은 색을 깔아 점선이 비치지 않는다', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    expect(css.match(/\.pairCol em \{[^}]*\}/)![0]).toMatch(/z-index: 2;.*background: var\(--box\);/);
  });
});

it('휴대폰에서 추정 실적 표는 표 안에서만 옆으로 밀린다 (2026-12-29: 화면 전체가 옆으로 밀렸다)', () => {
  expect(readFileSync('src/components/risks.module.css', 'utf8')).toMatch(/@media \(max-width: 720px\) \{ \.estBox \{ overflow-x: auto; \} \}/);
});

it('유사 딜 찾기와 추정 실적 표는 좁은 PC와 태블릿에서도 상자 밖으로 나가지 않는다 (2026-12-29)', () => {
  const d = readFileSync('src/components/deals.module.css', 'utf8'), r = readFileSync('src/components/risks.module.css', 'utf8');
  expect(d).toMatch(/min-width: 641px\) and \(max-width: 1080px\) \{ \.dealT\.dealT td\.biz \{ min-width: 110px/); expect(d).not.toMatch(/\.two > \* \{ overflow-x: auto/);
  expect(d).toMatch(/td:first-child a \{ white-space: nowrap; \}/);   // 회사 이름은 중간에서 끊지 않는다
  expect(r).toMatch(/\.estBox\.estBox thead th \{ top: auto; \}/); expect(r).toMatch(/min-width: 961px\) and \(max-width: 1023px\) \{ \.est\.est/);
});

describe('글자 대비 4.5 이상 (2026-12-29)', () => {
  const g = readFileSync('src/app/globals.css', 'utf8'), v = (n: string) => g.match(new RegExp(`--${n}: ?(#[0-9a-f]{6})`))![1];
  const L = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: string, b: string) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it('오름·내림·상장 글자는 회색 상자와 꼬리표 위에서도 읽힌다', () => { for (const [n, bg] of [['up', '#f2f3f6'], ['up', '#fdeef0'], ['down', '#f2f3f6'], ['ok', '#e5f8ef'], ['ok', '#f2f3f6'], ['g500', '#eceef2']]) expect([n, bg, ratio(v(n), bg) >= 4.5]).toEqual([n, bg, true]); });
  it('막대의 초록은 밝은 색 그대로다', () => { expect(readFileSync('src/components/stackbar.module.css', 'utf8')).toContain('.ok { background: var(--ok-bar); }'); });
});
it('굴러가는 숫자는 낱말이 한 덩어리다: 자리마다 덩어리면 화면 읽기가 "2 0 2 6 년"으로 끊어 읽는다 (2026-12-29)', () => {
  const s = readFileSync('src/components/rollnumber.module.css', 'utf8'); expect(s.match(/\.d\.d \{[^}]*\}/)![0]).toMatch(/display: inline;/); expect(s.match(/\.w\.w \{[^}]*\}/)![0]).toMatch(/display: inline-block;/);
});
it('휴대폰에는 인쇄하기와 엑셀로 받기를 보이지 않는다 (사용자 결정, 2026-12-29)', () => { expect(readFileSync('src/components/xlsxbutton.module.css', 'utf8')).toContain('@media (max-width: 640px) { .tools { display: none; } }'); });
describe('상장 유형 고르기 (사용자 지적, 2026-12-29)', () => {
  it('순서는 한 곳(ALL_TYPES)에서만 정한다: 화면마다 일반, 스팩 / 일반, 스팩합병으로 달랐다', () => { for (const f of ['Dashboard', 'ListingsBoard', 'LeagueBoard', 'BrokerBoard', 'StatsBoard']) { const t = readFileSync(`src/components/${f}.tsx`, 'utf8'); expect([f, /\['general', '/.test(t), t.includes('ALL_TYPES')]).toEqual([f, false, true]); } });
  it('휴대폰에서 누른 뒤 글자가 빨갛게 남지 않는다: 마우스를 올렸을 때의 색은 마우스가 있는 기기만', () => { const g = readFileSync('src/app/globals.css', 'utf8'); expect(g).toMatch(/@media \(hover: hover\) \{[^@]*button\[data-check\]:hover \{ color: var\(--accent\) !important; \}/); expect(g.match(/button\[data-check\]:hover/g)).toHaveLength(1); });
});

describe('휴대폰의 숫자 요약 상자 (사용자 요청, 2026-12-30: 너무 커서 줄임)', () => {
  const css = (f: string) => readFileSync(`src/components/${f}.module.css`, 'utf8');
  it('휴대폰에서는 줄 여백과 숫자를 줄이고, 유사 딜 찾기의 여섯 칸은 세 칸 두 줄로 놓는다', () => {
    expect(css('listings')).toMatch(/@media \(max-width: 640px\) \{ \.avgs > div\.?[^{]*\{ padding-top: 7px; padding-bottom: 7px; \} \.avgs b \{ font-size: 20px;/);
    expect(css('deals')).toMatch(/@media \(max-width: 640px\) \{ \.six\.six \{ grid-template-columns: repeat\(3, auto\); justify-content: space-between;/);
  });
});

describe('휴대폰의 심사 청구 순위 표 (사용자 요청, 2026-12-30: 증권사 칸이 넓어 숫자가 오른쪽으로 쏠림)', () => {
  it('증권사 칸은 좁게, 숫자 네 칸은 같은 너비로 가운데에 놓는다', () => {
    const css = readFileSync('src/components/brokers.module.css', 'utf8');
    expect(css).toMatch(/\.table\.table \.broker \{ width: 20%; padding-left: 4px !important; \}/); expect(css).toMatch(/\.table\.table \.cols th, \.table\.table td\.num \{ width: 20%; \}/);
    expect(css).toMatch(/\.table\.table \.cols th \{ text-align: center; \}/); expect(css).toMatch(/\.table\.table td\.num \{ padding-right: calc\(\(100vw - 110px\) \/ 8 - 9px\) !important; \}/);
  });
});

describe('휴대폰의 줄과 상자는 낮게 (사용자 결정, 2026-12-30: 시안 여섯 가지 적용)', () => {
  const css = (f: string) => readFileSync(`src/components/${f}.module.css`, 'utf8');
  it('심사 대기: 막대와 "중간값보다 N일 더"가 한 줄', () => { expect(css('queue')).toMatch(/\.list li \{ grid-template-columns: 22px minmax\(0, 1fr\) auto; gap: 3px 12px; padding: 9px 2px; \}/); expect(css('queue')).toMatch(/\.list \.bar \{ grid-column: 2; \} \.list \.cmp \{ grid-column: 3;/); });
  it('통계 연도 비교: 두 해가 한 줄', () => { expect(css('stats')).toMatch(/@media \(max-width: 600px\) \{ \.cards li \{ padding: 9px 10px; \} \.cards \.cardVals \{ flex-wrap: nowrap; margin-top: 2px; \}/); });
  it('기업 상세 숫자', () => { expect(css('company')).toMatch(/@media \(max-width: 640px\) \{ \.keyfacts > div \{ padding-top: 9px; padding-bottom: 9px; \} \.keyfacts dd \{ margin-top: 1px; \} \}/); });
  it('공시: 회사, 종류, 날짜가 한 줄', () => { expect(css('disclosures')).toMatch(/\.list \.co \{ grid-area: 1 \/ 1; \} \.list \.kind \{ grid-area: 1 \/ 2; \} \.list time \{ grid-area: 1 \/ 3;/); });
  it('공모 구조 카드', () => { expect(css('ratio')).toMatch(/@media \(max-width: 960px\) \{ \.cards li \{ padding: 8px 0; \}/); });
  it('메인 목록은 탭마다 같은 간격', () => { expect(css('dashboard')).toMatch(/@media \(max-width: 640px\) \{ \.list \.row \{ padding-top: 12px; padding-bottom: 12px; row-gap: 5px; \}/); });
  it('메인 목록의 한 회사 안 글줄은 붙지 않게 4px씩 띄우고, 회사 사이도 넓힌다 (사용자 결정, 2026-12-30: 나안)', () => { expect(css('dashboard')).toMatch(/\.list \.mKey > span, \.list \.nm > \.whoLine, \.list \.nm > \.listedPhone \{ margin-top: 4px; \} \.list \.bidPhone \{ margin-top: -1px; \}/); });
});
