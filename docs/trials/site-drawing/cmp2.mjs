import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs'
import http from 'node:http'; import {readFileSync,existsSync,writeFileSync} from 'node:fs'; import path from 'node:path'
const S='/tmp/claude-0/s/090886961498/scratchpad/trial/', D='/home/user/rdc/dist'
const srv=http.createServer((q,r)=>{let p=path.join(D,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';if(!/\.[a-z0-9]+$/.test(p)||!existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{'.html':'text/html','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml'}[path.extname(p)]??'application/octet-stream'});r.end(readFileSync(p))}).listen(4599)
const q=async g=>(await (await fetch('https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production?query='+encodeURIComponent(g))).json()).result
const SEC=readFileSync('/home/user/rdc/src/lib/queries.ts','utf8').match(/const SECTIONS = `([\s\S]*?)`/)?.[1].replace('${GATHER_PIECE}',readFileSync('/home/user/rdc/src/lib/queries.ts','utf8').match(/GATHER_PIECE = `([\s\S]*?)`/)?.[1]??'...').replace('pieces[]->{ ... }','pieces[]->')
if(SEC.includes('${'))throw new Error('unexpanded: '+SEC)
const T=[
 ...['testpage'].map(s=>['/blog/'+s+'/','post',async()=>{const p=await q(`*[_type=="blogPost"&&slug.current=="${s}"&&!(_id in path("drafts.**"))][0]{...,mainImage{...,"hasAlpha":asset->metadata.hasAlpha},body[]{...,_type=="image"=>{"hasAlpha":asset->metadata.hasAlpha}}}`);return{post:p,where:'/blog/'+s}}]),
 ['/','home',async()=>{const p=await q(`*[_id=="page-home"||(_type=="page"&&slug.current=="home"&&!(_id in path("drafts.**")))][0]{...,${SEC}}`);const s=await q('*[_type=="siteSettings"&&!(_id in path("drafts.**"))][0]');return{page:p,settings:s}}],
]
const b=await chromium.launch();let out=[]
for(const [u,what,get] of T) for(const w of [1440,390]){const g=await b.newPage({viewport:{width:w,height:900}});const errs=[];g.on('pageerror',e=>errs.push(String(e).slice(0,200)));g.on('requestfailed',()=>{})
 await g.route(/^https?:\/\/(?!localhost)/,r=>/api\.sanity\.io/.test(r.request().url())?r.continue():r.abort())
 await g.goto('http://localhost:4599'+u,{waitUntil:'load'});await g.addScriptTag({path:S+'draw.js'})
 const props=await get()
 const r=await g.evaluate(async({what,props})=>{const L=window.lib;if(what==='post'){const l=L.parsePostLayout(props.post.layoutSpec);if(!l)return{err:'no layout'};props={layout:l,body:L.withHeader(props.post.body,props.post.mainImage,props.post.title,l),where:props.where}}
  if(what==='home'){const f=await L.getFeaturedWork(8);const cs=await L.getHomeCaseStudies();props={settings:props.settings,contactUrl:props.settings?.contactUrl||'/contact',featured:f,caseStudies:cs,sections:props.page?.sections,layoutSpec:props.page?.layoutSpec,bioText:''}}
  const t0=performance.now();let h;try{h=await window.draw(what,props)}catch(e){return{err:String(e.stack).slice(0,600)}}const first=performance.now()-t0
  const t1=performance.now();await window.draw(what,props);const again=performance.now()-t1
  const box=document.createElement('div');box.innerHTML=h;box.querySelectorAll('script,style').forEach(x=>x.remove());const mine=[...box.children];if(!mine.length)return{err:'empty',h:h.slice(0,300)}
  const root=document.querySelector(mine[0].tagName+'.'+[...mine[0].classList][0]); if(!root)return{err:'no place for '+mine[0].className}
  const run=[root];while(run.length<mine.length&&run.at(-1).nextElementSibling)run.push(run.at(-1).nextElementSibling)
  const par=root.parentElement
  const sk=e=>[e.tagName,...[...e.classList].filter(c=>!/^is-(ready|playing|laid)/.test(c))].join('.')
  const geo=els=>els.flatMap(e=>[e,...e.querySelectorAll('*')]).filter(e=>!['SCRIPT','STYLE','NOSCRIPT'].includes(e.tagName)).map(e=>{const r=e.getBoundingClientRect();return[sk(e),Math.round(r.x),Math.round(r.y+scrollY),Math.round(r.width),Math.round(r.height)]})
  const A=geo(run);run[0].before(...mine);run.forEach(e=>e.remove());await new Promise(r=>setTimeout(r,400));const B=geo(mine)
  let d=0,ex=[];for(let i=0;i<Math.max(A.length,B.length);i++){const a=A[i],c=B[i];if(!a||!c||a[0]!==c[0]||a.slice(1).some((v,k)=>Math.abs(v-c[k+1])>1)){d++;ex.length<4&&ex.push([a,c])}}
  return{first:Math.round(first),again:Math.round(again),pieces:mine.length,elements:[A.length,B.length],different:d,ex}},{what,props})
 console.log(u,w,JSON.stringify(r),errs.join('|'));await g.close()}
await b.close();srv.close()
