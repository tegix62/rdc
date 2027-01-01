import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs'
import {readFileSync,readdirSync} from 'node:fs'
const S='/tmp/claude-0/s/090886961498/scratchpad/trial/',D='/home/user/rdc/dist/'
const q=async g=>(await (await fetch('https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production?query='+encodeURIComponent(g))).json()).result
const page=await q('*[_type=="caseStudy"&&slug.current=="adelante-barbell-club"&&!(_id in path("drafts.**"))][0]{...,sections[]{...,items[]{...}}}');page.where='/work/adelante-barbell-club'
const post=await q('*[_type=="blogPost"&&slug.current=="testpage"&&!(_id in path("drafts.**"))][0]{...,body[]{...,_type=="image"=>{"hasAlpha":asset->metadata.hasAlpha}}}');post.where='/blog/testpage'
const shell=u=>{const h=readFileSync(D+u+'/index.html','utf8');return h.slice(0,h.indexOf('</head>')).replace(/<script[\s\S]*?<\/script>/g,'').replace(/media="print"[^>]*onload="[^"]*"/g,'')+'</head>'}
const b=await chromium.launch()
const run=async(name,w,model,kind,field,u,wrap)=>{const g=await b.newPage({viewport:{width:w,height:900}});const errs=[];g.on('pageerror',e=>errs.push(String(e).slice(0,200)))
 await g.route('https://trial.test/**',r=>{const p=new URL(r.request().url()).pathname;if(p==='/')return r.fulfill({contentType:'text/html',body:'<body style="margin:0"><iframe id=f src="/frame" style="border:0;width:100%;height:900px"></iframe>'});if(p==='/frame')return r.fulfill({contentType:'text/html',body:shell(u)+'<body>'+wrap+'</body></html>'});try{r.fulfill({body:readFileSync(D+p),contentType:p.endsWith('.css')?'text/css':'font/woff2'})}catch{r.fulfill({status:404,body:''})}})
 await g.goto('https://trial.test/',{waitUntil:'load'});await g.addScriptTag({path:S+'demo.js'})
 await g.evaluate(({kind,model,field})=>window.startTrial(document.getElementById('f'),kind,model,field),{kind,model,field});await g.waitForTimeout(2500)
 const f=g.frames()[1];const say=(k,v)=>console.log(name,w,k,v);say('drawn',await f.locator('[data-unit]').count())
 await g.screenshot({path:`${S}${name}-${w}-1.png`})
 const p=f.locator('.prose p, .media-row__text p').first();await p.scrollIntoViewIfNeeded();const before=await p.innerText();const h0=await p.evaluate(e=>e.getBoundingClientRect().height)
 await p.click();await g.keyboard.press('End');await g.keyboard.type(' Typed on the real page, long enough to wrap on to another line so the rest of it has to move down by itself while typing.')
 const mid=await f.evaluate(()=>{const e=document.activeElement;return{tag:e.tagName,h:e.getBoundingClientRect().height,tail:e.innerText.slice(-20)}});const geo=()=>f.evaluate(()=>[...document.querySelectorAll('[data-unit]')].map(e=>{const r=e.getBoundingClientRect();return[Math.round(r.y+scrollY),Math.round(r.height)]}))
 const g1=await geo();await g.screenshot({path:`${S}${name}-${w}-2.png`});await f.evaluate(()=>document.activeElement.blur());await g.waitForTimeout(300);const g2=await geo()
 say('typed',JSON.stringify({grew:Math.round(mid.h-h0),tag:mid.tag,jumpOnStop:g1.filter((x,i)=>JSON.stringify(x)!==JSON.stringify(g2[i])).length,by:g1.map((x,i)=>g2[i][0]-x[0]+','+(g2[i][1]-x[1])).join(' '),kept:(await f.evaluate(()=>document.body.innerText)).includes('move down by itself')}))
 await g.evaluate(()=>window.__undo());say('undo put the words back',!(await f.evaluate(()=>document.body.innerText)).includes('move down by itself'))
 if(kind==='whole'){const o=await g.evaluate(()=>window.__order());const u1=f.locator('[data-unit="1"]');await u1.scrollIntoViewIfNeeded();let bb=await u1.boundingBox();await g.mouse.click(bb.x+bb.width/4,bb.y+40);say('picked',await f.evaluate(()=>[...document.querySelectorAll('[data-unit]')].findIndex(e=>e.style.outlineWidth==='2px')))
  await f.evaluate(()=>{const r=document.querySelector('[data-unit="2"]').getBoundingClientRect();scrollBy(0,r.bottom-880)});bb=await u1.boundingBox();const b2=await f.locator('[data-unit="2"]').boundingBox();await g.mouse.move(bb.x+200,Math.max(bb.y+20,40));await g.mouse.down();await g.mouse.move(bb.x+210,b2.y+b2.height-30,{steps:12});await g.waitForTimeout(150);await g.screenshot({path:`${S}${name}-${w}-3.png`});await g.mouse.up()
  const o2=await g.evaluate(()=>window.__order());say('dragged',o[1]+'>'+o2.indexOf(o[1])+' redraws ms '+JSON.stringify((await g.evaluate(()=>window.__drag??[])).map(Math.round)));await g.evaluate(()=>window.__undo());say('undo put the order back',JSON.stringify(o)===JSON.stringify(await g.evaluate(()=>window.__order())))}
 say('errors',errs.join('|')||'none');await g.close()}
await Promise.all([run('page',1440,page,'whole','sections','work/adelante-barbell-club','<main class="wrap"><div id="host"></div></main>'),run('page',390,page,'whole','sections','work/adelante-barbell-club','<main class="wrap"><div id="host"></div></main>'),run('post',1440,post,'post','body','blog/testpage','<main class="wrap"><article class="blog-article blog-article--layout"><div id="host"></div></article></main>')])
await b.close()
