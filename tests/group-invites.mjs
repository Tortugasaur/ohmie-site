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
assert.equal(open('', 'Android').location.target,'https://ohmie.io/')
console.log('Invite fallback and ordinary link routing passed')
