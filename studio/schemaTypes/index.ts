import page from './page'
import caseStudy from './caseStudy'
import blogPost from './blogPost'
import embed from './embed'
import boxBreak from './boxBreak'
import layout from './layout'
import latticeDef from './latticeDef'
import siteSettings from './siteSettings'
import contactForm from './contactForm'
import {caseStudySectionTypes} from './caseStudySections'

export const schemaTypes = [
  siteSettings,
  contactForm,
  page,
  caseStudy,
  blogPost,
  embed,
  boxBreak,
  layout,
  latticeDef,
  ...caseStudySectionTypes,
]
