/** localStorage key set when a visitor dismisses the tracking notice. */
export const COOKIE_NOTICE_KEY = "bnt-tracking-notice-v1";

/**
 * Runs in <head> before first paint. If the notice was already dismissed it hides
 * the server-rendered notice at once, so returning visitors never see it flash.
 */
export function cookieNoticeHeadScript(): string {
  return `try{if(localStorage.getItem(${JSON.stringify(COOKIE_NOTICE_KEY)}))document.documentElement.classList.add('bnt-notice-ok')}catch(e){}`;
}
