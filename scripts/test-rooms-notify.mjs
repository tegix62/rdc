/*
  Email to Chris when a client does something in a room. Never throws.
  Usage: node scripts/test-rooms-notify.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {notifyChris, subjectFor} from '../src/lib/rooms/notify.ts'
const {check, done} = checker()
const env = {RESEND_API_KEY: 'k', CONTACT_NOTIFY_EMAIL: 'chris@rumeaudesign.co'}
const calls = []
const fetch = async (url, init) => { calls.push({url: String(url), body: JSON.parse(init.body)}); return new Response('{}') }
const base = {company: 'Halfmoon Coffee', slug: 'halfmoon-coffee', person: 'Jordan'}
await notifyChris({fetch, env}, {...base, type: 'note', body: 'Love these', itemNumbers: [3, 14]})
check('one POST to Resend', calls.length === 1 && calls[0].url === 'https://api.resend.com/emails')
check('subject for note', calls[0].body.subject === 'Halfmoon Coffee: new note from Jordan')
check('body lists #3, #14', calls[0].body.text.includes('#3, #14'))
check('room link without token', calls[0].body.text.includes('https://rumeaudesign.co/for/halfmoon-coffee') && !calls[0].body.text.includes('?k='))
check('sent to Chris', JSON.stringify(calls[0].body.to).includes('chris@rumeaudesign.co'))
const subj = async (ev) => { calls.length = 0; await notifyChris({fetch, env}, {...base, ...ev}); return calls[0]?.body.subject }
check('room-opened subject', (await subj({type: 'room-opened'})) === 'Halfmoon Coffee: Jordan opened the room')
check('phase-opened subject', (await subj({type: 'phase-opened', phase: 'Rough sketches'})) === 'Halfmoon Coffee: Jordan opened Rough sketches')
check('confirmed subject', (await subj({type: 'confirmed', body: 'Direction B'})) === 'Halfmoon Coffee: Jordan confirmed a decision')
check('referral subject', (await subj({type: 'referral', body: 'Sam'})) === 'Halfmoon Coffee: referral from Jordan')
check('feedback subject', (await subj({type: 'feedback', body: 'x'})) === 'Halfmoon Coffee: private feedback from Jordan')
let threw = false
try { await notifyChris({fetch: async () => new Response('err', {status: 500}), env}, {...base, type: 'note', body: 'x'}) } catch { threw = true }
check('Resend 500 -> no throw', !threw)
try { await notifyChris({fetch: async () => { throw new Error('net') }, env}, {...base, type: 'note', body: 'x'}) } catch { threw = true }
check('network error -> no throw', !threw)
calls.length = 0
await notifyChris({fetch, env: {CONTACT_NOTIFY_EMAIL: 'c@x'}}, {...base, type: 'note', body: 'x'})
check('missing RESEND_API_KEY -> no fetch', calls.length === 0)
check('cleared answer subject', subjectFor({type: 'answered', company: 'Halfmoon Coffee', slug: 'x', person: 'Jordan'}) === 'Halfmoon Coffee: Jordan took back their answer')
check('answered subject', subjectFor({type: 'answered', company: 'Halfmoon Coffee', slug: 'x', person: 'Jordan', answer: 'no'}) === 'Halfmoon Coffee: Jordan answered no')
done()
