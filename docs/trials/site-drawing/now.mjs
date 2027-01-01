/* today's Pages and the built site, the same published documents, side by side */
import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs'
import {buildPagesTool} from '/home/user/rdc/scripts/lib/pages-tool.mjs'
const S='/tmp/claude-0/s/090886961498/scratchpad/trial/'
const q=async g=>(await (await fetch('https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production?query='+encodeURIComponent(g))).json()).result
const bundle=await buildPagesTool('/home/user/rdc','pages-trial')
const all=await q('*[_type in ["page","caseStudy","blogPost","siteSettings"]&&!(_id in path("drafts.**"))&&!(_id in path("versions.**"))]');const docs=Object.fromEntries(all.map(d=>[d._id,d]))
const assets=await q('*[_type=="sanity.imageAsset"]{_id,_type,url,altText,originalFilename,metadata{dimensions,isOpaque,hasAlpha}}')
const b=await chromium.launch();const g=await b.newPage({viewport:{width:1440,height:900}});const errs=[];g.on('pageerror',e=>errs.push(String(e).slice(0,160)))
await g.route('https://tool.test/',r=>r.fulfill({status:200,contentType:'text/html',body:'<body style="margin:0"><div id=app style="height:900px"></div>'}))
await g.goto('https://tool.test/');await g.evaluate(([d,a])=>{window.__docs=d;window.__assets=a;window.__route={};window.__groq=true;window.__config={projectId:'8337vjtf',dataset:'production',token:''}},[docs,assets]);await g.addScriptTag({content:bundle})
for(const slug of ['adelante-barbell-club','two-point-oh']){const d=all.find(x=>x.slug?.current===slug&&x._type==='caseStudy');if(!(await g.locator(`[data-page-entry="${d._id}"]:visible`).count()))await g.locator('[data-back]:visible').first().click();await g.locator(`[data-page-entry="${d._id}"]:visible`).first().click();await g.waitForTimeout(3500)
 const r=await g.evaluate(()=>{const c=document.querySelector('[data-canvas]');const rows=[...document.querySelectorAll('[data-row]')].map(e=>{const r=e.getBoundingClientRect();return{k:e.dataset.row,y:Math.round(r.y+c.scrollTop),h:Math.round(r.height),w:Math.round(r.width),items:[...e.querySelectorAll('[data-item]')].map(i=>{const q=i.getBoundingClientRect();return[Math.round(q.x-r.x),Math.round(q.width),Math.round(q.height)]})}});return{w:c?.clientWidth,rows}})
 console.log(slug,JSON.stringify(r).slice(0,1500));await g.screenshot({path:S+slug+'-pages.png'})}
console.log(errs.join('|'));await b.close()
