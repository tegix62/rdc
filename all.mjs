import {createRequire} from 'node:module'
const A='/tmp/claude-0/s/266065207625/scratchpad/build/all', {chromium}=createRequire('/home/user/rdc/')('playwright')
const {buildPagesTool}=await import(A+'/scripts/lib/pages-tool.mjs')
const q=async(s)=>(await (await fetch('https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production?query='+encodeURIComponent(s))).json()).result
const [rows,assets]=await Promise.all([q('*[_type in ["page","caseStudy","siteSettings"]]'),q('*[_type=="sanity.imageAsset"]{_id,_type,originalFilename}')])
const tool=await buildPagesTool(A,'hug-all',{file:'PagesTool',tool:'pagesTool'})
const b=await chromium.launch(), [W,H]=(process.argv[2]||'1440x900').split('x').map(Number)
const studies=rows.filter(d=>d._type==='caseStudy'&&d.pageType==='Case Study')
await Promise.all(studies.map(async(d)=>{
  const vp={viewport:{width:W,height:H},...(W<500&&{hasTouch:true,isMobile:true})}
  const c=await b.newContext({...vp,ignoreHTTPSErrors:true}), p=await c.newPage()
  await p.goto(`https://rumeaudesign.co/work/${d.slug.current}/`,{waitUntil:'domcontentloaded'})
  for (let y=0;y<30000;y+=700){await p.evaluate((y)=>scrollTo(0,y),y);await p.waitForTimeout(120); if(y>await p.evaluate(()=>document.body.scrollHeight))break}
  await p.waitForTimeout(3000)
  const live=await p.evaluate(()=>[...document.querySelectorAll('.media-row')].map(m=>[...m.querySelectorAll('.media-row__item')].map(i=>{const r=(i.querySelector('video,iframe,img')||i).getBoundingClientRect();return [Math.round(r.left),Math.round(r.width),Math.round(r.height)]})))
  const t=await b.newContext(vp), s=await t.newPage()
  await s.route('https://t.test/',r=>r.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${H}px"></div>`}))
  await s.route(/cdn\.sanity\.io/,r=>r.continue({url:r.request().url().replace('/images/p/d/','/images/8337vjtf/production/')}))
  await s.goto('https://t.test/'); await s.evaluate(([d,a,i])=>{window.__docs=d;window.__assets=a;window.__groq=true;window.__route={docId:i}},[Object.fromEntries(rows.map(x=>[x._id,x])),assets,d._id])
  await s.addScriptTag({content:tool}); await s.waitForTimeout(6000)
  const secs=(d.sections||[]).filter(x=>x._type==='mediaRowSection')
  const tl=[]; for (const sec of secs) tl.push(await s.evaluate((k)=>[...document.querySelectorAll(`[data-row="${k}"] [data-item]`)].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.width),Math.round(r.height)]}),sec._key))
  console.log('==',d.slug.current,'live rows',live.length,'pages rows',secs.length)
  secs.forEach((sec,i)=>{const l=live[i]||[],m=tl[i]||[]; const off=l.length!==m.length||l.some((x,j)=>Math.abs(x[1]-m[j][1])>12)
    if(off) console.log(' differs',i,sec._key,sec.panel||'-',sec.rowLayout||'-',sec.items.map(x=>x._type==='mediaVideo'?(x.videoSrc||x.videoFile?'clip':'link'):x._type.slice(5,8)).join(),'live',JSON.stringify(l),'pages',JSON.stringify(m))})
}))
await b.close()
