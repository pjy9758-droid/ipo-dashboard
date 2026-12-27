/** 추가 창을 띄워 주지 않는 브라우저에서 홈 화면에 추가하는 방법 (touch: 동시에 누를 수 있는 손가락 수. 아이패드는 맥으로 적혀 있어 이것으로 가린다) */
export function howToInstall(ua: string, touch: number): string {
  if (/KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|\bLine\//i.test(ua)) return '이 앱 안에서는 추가할 수 없습니다. 앱 메뉴에서 다른 브라우저로 열기를 고른 뒤 다시 눌러 주십시오.';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return '브라우저의 공유 버튼(네모 위로 화살표가 나온 그림)을 누른 뒤 홈 화면에 추가를 고르십시오.';
  if (/SamsungBrowser/.test(ua)) return '브라우저 메뉴를 열어 현재 페이지 추가를 누른 뒤 홈 화면을 고르십시오.';
  return '브라우저 메뉴를 열어 홈 화면에 추가를 고르십시오.';
}

/** 설치 창을 넘겨받지 못한 안드로이드 브라우저를 보낼 설치 전용 페이지 (public/install/). 앱 안 브라우저와 아이폰, PC는 안내문을 쓴다 */
export function installPage(ua: string): string | null {
  return /Android/.test(ua) && !/KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|\bLine\//i.test(ua) ? '/install/' : null;
}
