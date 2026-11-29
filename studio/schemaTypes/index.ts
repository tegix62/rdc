import tag from './tag'
import roadStop from './roadStop'
import printRun from './printRun'
import issue from './issue'
import letterCut from './letterCut'
import page from './page'
import caseStudy from './caseStudy'
import blogPost from './blogPost'
import embed from './embed'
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
  tag,
  roadStop,
  printRun,
  issue,
  letterCut,
  ...caseStudySectionTypes,
]
