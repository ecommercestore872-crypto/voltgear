/**
 * Starts the heavy third-party pixel libraries (Meta fbevents.js, Google gtag.js)
 * only after the page has loaded and gone idle, or on the visitor's first touch,
 * scroll or key press, or when they leave. Until then the small inline stubs
 * already queue every event (PageView etc.), and the server copy of PageView is
 * sent when the visitor leaves, so nothing is lost. See meta-pixel-head-script.ts
 * and ga-head-script.ts, which expose __META_SDK_LOAD__ and __GA_LOAD__.
 *
 * On product pages (the usual ad landing page) the idle start is replaced by a
 * fixed wait after the load event, so the pixels do not compete with the main
 * image. Touch, scroll, key press and leaving still start them at once.
 */
export const PRODUCT_PAGE_SDK_DELAY_MS = 3000;

export function deferredSdkLoaderScript(): string {
  return `(function(w,d){var done=0,E=['pointerdown','keydown','touchstart','scroll'];
function run(){if(done)return;done=1;
for(var i=0;i<E.length;i++)w.removeEventListener(E[i],run,true);
w.removeEventListener('pagehide',run);
try{if(w.__META_SDK_LOAD__)w.__META_SDK_LOAD__()}catch(e){}
try{if(w.__GA_LOAD__)w.__GA_LOAD__()}catch(e){}}
for(var i=0;i<E.length;i++)w.addEventListener(E[i],run,{capture:true,passive:true});
w.addEventListener('pagehide',run);
function idle(){if(w.location&&/^\\/product\\//.test(w.location.pathname))w.setTimeout(run,${PRODUCT_PAGE_SDK_DELAY_MS});else if(w.requestIdleCallback)w.requestIdleCallback(run,{timeout:1500});else w.setTimeout(run,1000)}
if(d.readyState==='complete')idle();else w.addEventListener('load',idle,{once:true});
})(window,document);`;
}
