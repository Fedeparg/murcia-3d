// Captura de pantalla de una página del proyecto. Uso: node tools/shot.mjs --page index.html --out shots/a.png --wait 2000 --eval "..."
import {spawnSync} from 'node:child_process'; import {fileURLToPath} from 'node:url'; if(!process.env.TURNO){const r=spawnSync('bash',[fileURLToPath(new URL('./turno.sh',import.meta.url)),process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,TURNO:'1'}});process.exit(r.status??1)}
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import {createRequire} from 'node:module';
const require=createRequire(import.meta.url); const {chromium}=require('playwright');
const a={w:1280,h:720,wait:1500,page:'index.html',out:'shots/out.png'}; for(let i=2;i<process.argv.length;i+=2)a[process.argv[i].slice(2)]=process.argv[i+1];
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../app');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.bin':'application/octet-stream','.wasm':'application/wasm'};
export function serve(){return new Promise(r=>{const s=http.createServer((q,p)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){p.writeHead(404);return p.end()}p.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(p)});s.listen(0,'127.0.0.1',()=>r(s))})}
const s=await serve(); const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const pg=await b.newPage({viewport:{width:+a.w,height:+a.h}}); pg.on('console',m=>{const t=m.text();if(!/GPU stall|GL Driver/.test(t))console.log('['+m.type()+']',t.slice(0,600))}); pg.on('pageerror',e=>console.log('[ERROR]',e.message,(e.stack||'').slice(0,600)));
await pg.goto(`http://127.0.0.1:${s.address().port}/${a.page}`,{timeout:60000});
if(a.until)await pg.waitForFunction(a.until,null,{timeout:+(a.timeout||120000)}).catch(e=>console.log('[until]',e.message));
await pg.waitForTimeout(+a.wait);
if(a.eval){const r=await pg.evaluate(a.eval).catch(e=>'EVAL ERROR '+e.message);if(r!==undefined)console.log('=>',typeof r==='string'?r:JSON.stringify(r));await pg.waitForTimeout(+(a.wait2||500))}
await pg.screenshot({path:a.out,timeout:120000}).catch(e=>console.log('[shot]',e.message)); await b.close(); s.close(); process.exit(0);
