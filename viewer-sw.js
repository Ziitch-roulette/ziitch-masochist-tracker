'use strict';
// Keep an intact viewer for repeat visits. Never intercept collection.json,
// other projects, API calls or another origin. The page validates its own data.
const scopeURL=new URL(self.registration.scope);
const assetURLs=new Set(['dragon.webp','collection.webp','series.webp','type.css'].map(name=>new URL(name,scopeURL).href));
const home=new URL('index.html',scopeURL).href;
const storeName='ziitch-viewer-shell-v2:'+scopeURL.pathname;
const stored=async url=>{
  try{return await (await caches.open(storeName)).match(url)}catch{return null}
};
async function keep(url,response){
  try{await (await caches.open(storeName)).put(url,response.clone())}catch{}
}
async function getPage(url){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4500);
  try{
    const response=await fetch(url,{cache:'no-cache',credentials:'omit',signal:controller.signal});
    if(response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return null;
    const html=await response.clone().text();
    if(!html.includes('<meta name="ziitch-viewer"')||!html.includes('<!-- end ziitch viewer -->')||!html.includes('</html>'))return null;
    await keep(home,response);
    return response;
  }catch{return null}
  finally{clearTimeout(timer)}
}
async function navigation(url){
  const fresh=await getPage(url);
  if(fresh)return fresh;
  const cached=await stored(home);
  if(cached)return cached;
  const other=new URL(url).pathname===scopeURL.pathname?home:scopeURL.href;
  const alternative=await getPage(other);
  if(alternative)return alternative;
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ziitch · Reconnect</title><body style="background:#0c0b15;color:white;font:1.1rem/1.5 system-ui;padding:8vw"><h1>Ziitch’s collection</h1><p>The tracker couldn’t load. Check your connection and try again.</p><a style="color:#cfafff" href="./">Try again</a></body></html>',{status:503,headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store'}});
}
async function art(url){
  try{
    const response=await fetch(url);
    const mime=response.headers.get('content-type')||'';
    if(response.status===200&&mime.includes(url.endsWith('.css')?'text/css':'image/webp')&&(await response.clone().blob()).size>0){
      await keep(url,response);
      return response;
    }
    return (await stored(url))||response;
  }catch{return (await stored(url))||Response.error()}
}
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // The first view isn't controlled yet. Seed it independently of the art.
    await getPage(home)||await getPage(scopeURL.href);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim());
});
self.addEventListener('message',event=>{
  if(event.data==='save-viewer-art')event.waitUntil(Promise.allSettled(
    [...assetURLs].map(async key=>{if(!(await stored(key)))await art(key)})
  ));
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==scopeURL.origin)return;
  if(request.mode==='navigate'&&(url.pathname===scopeURL.pathname||url.pathname===new URL(home).pathname))
    event.respondWith(navigation(url.href));
  else if(assetURLs.has(url.href))event.respondWith(art(url.href));
});
