import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const html = readFileSync(new URL('../app.html', import.meta.url), 'utf8')
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1]
function open(hash, userAgent = 'iPhone', search = '') {
  const elements = {}
  for (const [,tag, id] of html.matchAll(/(<[^>]*? id="([^"]+)"[^>]*>)/g)) {
    elements[id] = { hidden:tag.includes(' hidden'), setAttribute(k,v){this[k]=v}, addEventListener(){} }
  }
  const location = {hash, search, replace(url){ this.target = url }}
  runInNewContext(js, {window:{location}, navigator:{userAgent}, URLSearchParams,
    document:{getElementById:id=>elements[id]}})
  return {elements, location}
}
const {elements, location} = open('#group=h3w9kt')
assert.equal(elements['open-in-app'].href,'ohmie://group/H3W9KT')
assert.equal(elements['open-wrapper'].hidden,false)
assert.equal(elements['group-code'].textContent,'H3W9KT')
assert(!elements['invite-store'].href.includes('H3W9KT'))
assert.equal(location.target,undefined)
assert.equal(open('#group=H3W9KT','Android').elements['open-wrapper'].hidden,true)
for (const value of ['#group=','#group=BAD','#group=000000','#group=H3W9KT&extra=1']) {
  const result = open(value)
  assert.equal(result.elements['invite-title'].textContent,'Invalid invite link')
  assert.equal(result.elements['open-in-app'].href,undefined)
  assert.equal(result.location.target,undefined)
}
assert.match(open('', 'iPhone', '?src=email').location.target, /ct=email&mt=8/)
const play = 'https://play.google.com/store/apps/details?id=com.ohmie.app&referrer='
assert.equal(open('', 'Android', '?src=email').location.target, play + 'utm_source%3Dohmie_site%26utm_campaign%3Demail')
const android = open('', 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile', '?friend=0a1b2c')
assert(android.location.target.startsWith(play + 'utm_source%3Dohmie_site%26utm_campaign%3D'))
assert(!android.location.target.includes('0a1b2c'))
assert.equal(android.elements['store'].href, android.location.target)
assert.equal(android.elements['store'].textContent, 'Get the app on Google Play')
assert.equal(open('', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)').location.target,'https://ohmie.io/')
assert.equal(open('', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)').elements['store'].href, undefined)
console.log('Invite fallback and ordinary link routing passed')
