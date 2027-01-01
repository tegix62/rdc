import {experimental_AstroContainer as C} from 'astro/container'
import Whole from '/home/user/rdc/src/components/SectionsOrLayout.astro'
import LayoutPost from '/home/user/rdc/src/components/LayoutPost.astro'
import Sections from '/home/user/rdc/src/components/Sections.astro'
import WorkFirst from '/home/user/rdc/src/components/home/WorkFirst.astro'
import {parsePostLayout, withHeader} from '/home/user/rdc/src/lib/layout/postFlow'
import {getSiteSettings,getFeaturedWork,getHomeCaseStudies,getPage,getBlogPost} from '/home/user/rdc/src/lib/queries'
;(window as any).lib = {parsePostLayout, withHeader, getSiteSettings,getFeaturedWork,getHomeCaseStudies,getPage,getBlogPost}
const P: any = {whole: Whole, post: LayoutPost, sections: Sections, home: WorkFirst}
let c: any
;(window as any).draw = async (what: string, props: any) => { c ??= await C.create(); return c.renderToString(P[what], {props}) }
