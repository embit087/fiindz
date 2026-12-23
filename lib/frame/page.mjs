// What a browser shows for a link: the frame itself, read there with the key in the link, or what to do with an invitation. The
// server sends the same page whatever the link is, because it does not know what is behind the #.
import { createHash } from 'node:crypto';

const PACK = `const $=(i)=>document.getElementById(i),b=(s)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
(async()=>{try{const k=await crypto.subtle.importKey('raw',b(location.hash.slice(1)),'AES-GCM',false,['decrypt']),r=await fetch(location.pathname,{headers:{accept:'application/octet-stream'}});if(!r.ok)throw 0;
const d=new Uint8Array(await r.arrayBuffer()),p=await crypto.subtle.decrypt({name:'AES-GCM',iv:d.slice(0,12),additionalData:new TextEncoder().encode('["link"]')},k,d.slice(12));
const t=await new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
document.title=$('t').textContent=(/^# (.+)$/m.exec(t)||[0,'A frame'])[1];$('p').textContent=t.split('## For fiindz')[0].split('\\n').slice(1).join('\\n').trim();$('c').textContent="fiindz frame open '"+location.origin+location.pathname+location.hash+"'"}catch{$('t').textContent='This cannot be opened';$('p').textContent='The link is gone, or a part of it is missing.';$('c').remove()}})()`;
const INVITATION = `const $=(i)=>document.getElementById(i),m=/^#[\\w-]{22}(?:\\.[\\w-]{22}\\.([a-z][a-z0-9-]{1,23})\\.[\\w-]{11})?$/.exec(location.hash);
if(m){document.title=$('t').textContent=(m[1]?m[1]+' invites you':'An invitation');$('c').textContent="fiindz frame join '"+location.origin+location.pathname+location.hash+"'";$('p').textContent='Type this in a terminal, or paste it into the search of Frames in the panel of fiindz. You choose a name and a passphrase then. The invitation works once, for 7 days.'}else{$('t').textContent='This is no invitation';$('p').textContent='A part of the link is missing.';$('c').remove()}`;

export function page(which, headers) {
  const script = which === 'pack' ? PACK : INVITATION,
    hash = createHash('sha256').update(script).digest('base64');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>fiindz</title>
<style>body{margin:0;background:#1d212d;color:#ebebeb;font:15px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}main{max-width:820px;margin:auto;padding:48px 24px}h1{font-size:22px;font-weight:600;margin:0 0 20px}code{display:block;background:#2a2f3e;color:#7dcfd6;border-radius:8px;padding:14px 16px;overflow-wrap:anywhere;margin:0 0 28px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:0;color:#c9cbd1}</style>
<main><h1 id="t">Opening…</h1><code id="c"></code><pre id="p"></pre></main><script>${script}</script></html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...headers,
      'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}
