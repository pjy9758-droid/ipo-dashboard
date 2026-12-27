/** 홈 화면에서 앱으로 켤 때 폰이 띄운 ipo 그림에서 로고로 이어지는 첫 화면. 폰이 띄우는 시작 화면은 멈춘 그림만 되므로, 사이트가 그려지는 순간부터 이어 보인다.
    켤 때마다 한 번(sessionStorage), 본문보다 먼저 돌도록 화면에 바로 적는 스크립트. 사라지는 것은 CSS가 하고, 표시는 끝난 뒤 지운다 */
export const INTRO_SCRIPT = "try{if((matchMedia('(display-mode: standalone)').matches||navigator.standalone)&&!sessionStorage.getItem('intro')){sessionStorage.setItem('intro','1');document.documentElement.dataset.intro='';setTimeout(function(){delete document.documentElement.dataset.intro},'hold' in document.documentElement.dataset?5200:1200)}}catch(e){}";

/** 첫 화면 자리를 재려고 멈추기: /app-check/를 연 폰에서 다음에 앱을 켤 때 한 번만. 아무것도 그리지 않고 4초를 써서 폰이 띄운 그림을 붙들고, 이어서 사이트의 첫 그림을 4초 멈춘다 */
export const HOLD_SCRIPT = "try{if(matchMedia('(display-mode: standalone)').matches&&localStorage.getItem('hold')){localStorage.removeItem('hold');document.documentElement.dataset.hold='';var t0=performance.now();while(performance.now()-t0<4000);setTimeout(function(){delete document.documentElement.dataset.hold},4000)}}catch(e){}";
