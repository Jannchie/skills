// Records the demo-recording showcase video against the mock UI in index.html.
//
//   node showcase.cjs [lang]        -> out/<lang>/demo-recording-showcase.mp4
//
// The video is three takes joined end to end, because zoom and backdrop are options of a whole take:
// A (defaults) shows the cursor, captions, spotlight and helpers, B adds zoom, C adds the backdrop.

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const { record, contactSheet } = require(path.join(__dirname, '../../demo-recording/scripts/recorder.cjs'))
const STRINGS = require('./strings.js')

const lang = process.argv[2] || 'zh'
const S = STRINGS[lang]
if (!S) {
  throw new Error(`unknown language "${lang}", available: ${Object.keys(STRINGS).join(', ')}`)
}
const C = S.captions
const A = S.app
const out = path.join(__dirname, 'out', lang)
const base = { out, locale: S.locale, font: S.captionFont, sheetEvery: 0 }
const pageUrl = query => `${pathToFileURL(path.join(__dirname, 'index.html'))}?lang=${lang}&${query}`

/** Opens the page and, for a take that continues another, puts the cursor where the previous take left it. */
async function open(d, query, cursorAt) {
  await d.page.goto(pageUrl(query))
  await d.page.evaluate(() => Promise.all([document.fonts.load('400 18px "Berkeley Mono"'), document.fonts.load('700 18px "Berkeley Mono"')]).then(() => document.fonts.ready))
  if (cursorAt) {
    await d.moveTo(cursorAt[0], cursorAt[1], 1)
  }
  await d.sleep(400)
}

const show = (d, view) => d.page.evaluate(name => window.showView(name), view)

/** Moves the cursor off the middle of an element the camera just framed, into its top-right corner. */
async function park(d, locator) {
  const box = await locator.boundingBox()
  const at = [box.x + box.width - 36, box.y + 30]
  await d.moveTo(at[0], at[1])
  return at
}

let cursorAt = null

async function takeA(d) {
  const p = d.page
  const filters = p.locator('#filters')
  await open(d, 'view=title')
  await d.caption(C.intro)
  await d.sleep(4500)

  await show(d, 'app')
  await d.caption(C.cursor)
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.beta, exact: true }))
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.rolled, exact: true }))
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.all, exact: true }))
  await d.sleep(1300)

  await d.caption(C.type)
  await d.click(p.getByRole('button', { name: A.create }))
  await d.sleep(350)
  const dialog = p.getByRole('dialog')
  await d.type(dialog.getByLabel(A.newDialog.name), S.typed.name, { duration: 1200 })
  await d.sleep(500)
  await d.click(dialog.getByRole('button', { name: A.chips.beta, exact: true }))
  await d.click(dialog.getByRole('button', { name: A.newDialog.submit }))
  await d.sleep(2800)

  await d.caption(C.spotlight)
  await d.sleep(600)
  await d.spotlight(p.locator('.card', { has: p.locator('#stat-count') }))
  await d.sleep(1800)
  await d.spotlight(p.locator('tbody tr').first().locator('td').nth(1))
  await d.sleep(1800)
  await d.spotlight(p.locator('#chart'))
  await d.sleep(1800)

  await d.caption(C.fps)
  await d.click(p.getByRole('button', { name: A.refresh }))
  await d.sleep(2400)

  await d.caption(C.settle)
  await d.sleep(1400)
  await d.settle(1800)

  await d.caption(C.scroll)
  await d.sleep(900)
  await d.scrollAllRight()
  await d.sleep(1500)
  await d.click(p.locator('tbody tr').first().locator('td').last())
  await d.sleep(2000)

  await d.caption(C.clickAt)
  cursorAt = [1180, 940]
  await d.clickAt(cursorAt[0], cursorAt[1], 500)
  await d.sleep(2400)
}

async function takeB(d) {
  const p = d.page
  const filters = p.locator('#filters')
  await open(d, 'view=app&seed=1', cursorAt)
  await d.caption(C.zoom)
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.beta, exact: true }))
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.stable, exact: true }))
  await d.sleep(900)
  await d.click(filters.getByRole('button', { name: A.chips.all, exact: true }))
  await d.sleep(700)
  await d.click(p.getByRole('switch', { name: A.mine }))
  await d.sleep(2000)

  await d.caption(C.dialog)
  await d.sleep(700)
  await d.click(p.getByRole('button', { name: S.typed.name }))
  const dialog = p.getByRole('dialog')
  await d.type(dialog.getByLabel(A.detail.notes), S.typed.notes, { duration: 3000 })
  await d.sleep(500)
  await d.click(dialog.getByRole('switch', { name: A.detail.notify }))
  await d.sleep(400)
  await d.click(dialog.getByRole('button', { name: A.detail.save }))
  await d.sleep(2800)

  await d.caption(C.manual)
  await d.sleep(700)
  const chart = p.locator('#chart')
  await d.zoomTo(chart)
  cursorAt = await park(d, chart)
  await d.sleep(2200)
  await d.zoomOut()
  await d.sleep(1400)
}

async function takeC(d) {
  const p = d.page
  await open(d, `view=app&seed=2&sheet=${encodeURIComponent(`out/${lang}/a-sheet.png`)}`, cursorAt)
  await d.caption(C.backdrop)
  await d.sleep(1500)
  await d.click(p.getByRole('switch', { name: A.dark }))
  await d.sleep(900)
  await d.zoomOut()
  await d.sleep(2800)

  await show(d, 'how')
  await d.caption(C.script)
  await d.sleep(1000)
  const code = p.locator('#code-panel')
  await d.zoomTo(code, 1.5)
  await park(d, code)
  await d.sleep(3400)

  await d.caption(C.sheet)
  await d.sleep(400)
  const sheet = p.locator('#sheet-panel')
  await d.zoomTo(sheet, 1.5)
  await park(d, sheet)
  await d.sleep(3400)

  await d.zoomOut()
  await show(d, 'end')
  await d.caption(C.end)
  await d.moveTo(1560, 800)
  await d.sleep(5000)
}

async function main() {
  const parts = [
    await record({ ...base, name: 'a', sheetEvery: 5 }, takeA),
    await record({ ...base, name: 'b', zoom: 1.8 }, takeB),
    await record({ ...base, name: 'c', zoom: 1.8, backdrop: true }, takeC),
  ]
  const list = path.join(out, 'parts.ffconcat')
  fs.writeFileSync(list, `${['ffconcat version 1.0', ...parts.map(part => `file '${part}'`)].join('\n')}\n`)
  const final = path.join(out, 'demo-recording-showcase.mp4')
  // The takes share resolution, frame rate and encoder settings, so they are joined without re-encoding.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', final])
  contactSheet(final, final.replace(/\.mp4$/, '-sheet.png'), 5)
  fs.rmSync(list)
  console.log('DONE', final)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
