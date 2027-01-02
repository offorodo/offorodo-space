/**
 * Runs before the app starts. When the Android app opens on Overview but was left elsewhere,
 * it goes straight to the saved copy of that page. An in-app move would wait for the server first.
 * Only with a service worker in charge, which is what holds the saved copies.
 */
export const resumeScript = `try{
var c=window.Capacitor;
if(c&&c.isNativePlatform&&c.isNativePlatform()&&location.pathname==="/dashboard"&&navigator.serviceWorker&&navigator.serviceWorker.controller&&localStorage.getItem("cache:owner")==="1"&&!sessionStorage.getItem("resume:started")){
var l=JSON.parse(localStorage.getItem("resume:page")||"null");
if(l&&typeof l.path==="string"&&/^\\/(?!\\/)/.test(l.path)&&l.path!=="/dashboard"){
sessionStorage.setItem("resume:started","1");sessionStorage.setItem("resume:scroll",String(l.y||0));location.replace(l.path)}}
}catch(e){}`;
