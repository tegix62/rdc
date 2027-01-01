import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
const R='/home/user/rdc/', req=createRequire(R+'package.json')
const {build}=await import(req.resolve('esbuild')); 
const areq=createRequire(req.resolve('astro/package.json'))
let transform; for (const n of ['@astrojs/compiler','@astrojs/compiler-rs']) try { ({transform}=await import(areq.resolve(n))); console.log('compiler',n); break } catch(e){console.log(n,String(e).slice(0,120))}
const r=await build({entryPoints:[new URL('entry2.ts',import.meta.url).pathname],outfile:new URL('demo.js',import.meta.url).pathname,bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,metafile:true,absWorkingDir:R,nodePaths:[R+'node_modules'],logLevel:'error',
 define:{'import.meta.env.PUBLIC_IS_PREVIEW':'"false"','import.meta.env.PUBLIC_TURNSTILE_SITE_KEY':'""','import.meta.env':'{}','process.env.NODE_ENV':'"production"','process.env.SANITY_API_TOKEN':'undefined'},
 plugins:[{name:'astro',setup(b){
  b.onResolve({filter:/\?astro/},a=>({path:a.path,namespace:'none'})); b.onLoad({filter:/.*/,namespace:'none'},()=>({contents:''}))
  b.onLoad({filter:/\.astro$/},async a=>{const t=await transform(readFileSync(a.path,'utf8'),{filename:a.path,internalURL:'astro/compiler-runtime',scopedStyleStrategy:'where',resultScopedSlot:true,resolvePath:async s=>s});return{contents:t.code,loader:'ts',resolveDir:a.path.replace(/\/[^/]*$/,'')}})
 }}]})
const o=Object.values(r.metafile.outputs)[0];console.log('bytes',o.bytes);console.log(Object.entries(o.inputs).sort((a,b)=>b[1].bytesInOutput-a[1].bytesInOutput).slice(0,8).map(([k,v])=>v.bytesInOutput+' '+k).join('\n'))
