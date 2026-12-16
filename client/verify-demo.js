import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM, VirtualConsole } from 'jsdom'

const errors = []
const events = new VirtualConsole()
events.on('jsdomError', (error) => errors.push(error.message))
events.on('error', (error) => errors.push(String(error)))
const html = await readFile('dist/DoVideo-Demo.html', 'utf8')
const dom = new JSDOM(html, {
  url: 'file:///DoVideo-Demo.html',
  runScripts: 'dangerously',
  virtualConsole: events,
  beforeParse(win) {
    win.matchMedia = () => ({ matches: false })
    win.HTMLElement.prototype.scrollIntoView = () => {}
    win.fetch = () => {
      throw Error('Offline demo attempted a network request')
    }
  },
})
const { document, Event } = dom.window
const next = () => new Promise((resolve) => setImmediate(resolve))
const count = () => document.querySelectorAll('button.hit').length
async function click(label) {
  const button = [...document.querySelectorAll('button')].find(
    (el) => el.textContent.trim() === label,
  )
  assert.ok(button, label)
  button.click()
  await next()
}
try {
  await next()
  assert.deepEqual(errors, [])
  assert.equal(document.querySelectorAll('script[src], link[href], iframe').length, 0)
  assert.equal(count(), 10)
  document.querySelectorAll('button.hit')[1].click()
  await next()
  assert.match(document.querySelector('aside').textContent, /04:37/)
  await click('画面')
  assert.equal(count(), 3)
  await click('栈 复杂度')
  assert.equal(count(), 3)
  await click('导入字幕')
  const picker = document.querySelector('input[type=file]')
  const files = ['checkout.srt', 'consumer.vtt'].map((name) => ({
    name,
    size: 1000,
    text: () => readFile('../docs/examples/' + name, 'utf8'),
  }))
  Object.defineProperty(picker, 'files', { value: files })
  picker.dispatchEvent(new Event('change'))
  for (let i = 0; i < 100 && !document.querySelector('.filters button:nth-child(4)'); i++)
    await new Promise((resolve) => setTimeout(resolve, 10))
  const input = document.querySelector('input[type=search]')
  input.value = '幂等'
  input.dispatchEvent(new Event('input'))
  await next()
  document.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
  await next()
  assert.equal(count(), 2)
  for (const file of files)
    assert.ok(document.querySelector('.hits').textContent.includes(file.name))
  assert.deepEqual(errors, [])
  console.log(
    'Offline demo OK: opened from file, selected a timestamp, filtered OCR, searched SRT + VTT',
  )
} finally {
  dom.window.close()
}
