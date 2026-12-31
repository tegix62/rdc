/*
  The one-off content change of 31 Dec 2026 (studio/migration/retire-old-fields-dec-2026.mjs): what it does to a document.
  Usage: node scripts/test-retire-old-fields.mjs
*/
import {changeFor} from '../studio/migration/retire-old-fields-dec-2026.mjs'
import {checker} from './lib/check.mjs'

const {check, done} = checker({detailOnOk: false})
const words = [{_type: 'block', _key: 'w', children: [{_type: 'span', _key: 's', text: 'Words', marks: []}]}]
const pic = {_type: 'image', asset: {_ref: 'image-a'}}

const a = changeFor({_type: 'caseStudy', sections: [{_type: 'textSection', _key: 'x'}, {_type: 'achievementsSection', _key: 'ac', imageLeft: pic, imageRight: pic, items: words}]})
check('Achievements: the pictures become a row and the words a Text block, in its place', a.set.sections.map((s) => s._type).join() === 'textSection,mediaRowSection,textSection' && a.set.sections[1].items.length === 2 && a.set.sections[2].body === words, JSON.stringify(a.set))
const b = changeFor({_type: 'caseStudy', pageType: 'Case Study', oneLineSummary: 'A line'})
check('a case study with no summary takes the blurb', b.set.summary[0].children[0].text === 'A line' && b.unset.includes('oneLineSummary'), JSON.stringify(b))
check('one with a summary keeps it', !changeFor({_type: 'caseStudy', pageType: 'Case Study', summary: words, oneLineSummary: 'A line'}).set.summary)
check('a piece has no page: its blurb only goes', !changeFor({_type: 'caseStudy', pageType: 'Grid Item', oneLineSummary: 'A line'}).set.summary)
check('old credits go when Credits holds the words', changeFor({_type: 'caseStudy', creditsText: words, credits: [{name: 'N'}], principalType: 'P'}).unset.join() === 'credits,principalType')
check('and stay when they are the only copy', changeFor({_type: 'caseStudy', credits: [{name: 'N'}]}).unset.length === 0)
check('an untouched document is left out', changeFor({_type: 'page', sections: [{_type: 'textSection', _key: 'x'}]}) === null)
done()
