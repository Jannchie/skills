// Scene script template: copy it to a directory that persists, then edit. Run the demo-data reset script before every take.
const os = require('node:os')
const path = require('node:path')

// Absolute path of this skill's scripts/recorder.cjs. Replace the fallback when the skill is installed elsewhere.
const RECORDER = process.env.DEMO_RECORDER || path.join(os.homedir(), '.claude/skills/demo-recording/scripts/recorder.cjs')
const { record } = require(RECORDER)

const BASE = 'http://localhost:5173'

record({ out: path.join(__dirname, 'out'), name: 'demo' }, async (d) => {
  const { page } = d

  // Scene 1: open the page and say what this demo is about
  await page.goto(`${BASE}/`)
  await page.getByRole('heading').first().waitFor({ timeout: 90_000 })
  await d.caption('ここで紹介する機能の概要')
  await d.sleep(3000)

  // Scene 2: click and type, ending with a pause so the viewer can read the result
  // await d.caption('ルールを登録する')
  // await d.click(page.getByRole('button', { name: 'ルールを追加' }))
  // await d.type(page.getByRole('dialog').getByLabel('ルール名'), '段末の句点なし')
  // await d.click(page.getByRole('button', { name: '保存' }))
  // await d.clickAt(400, 760) // click blank space to clear the selection
  // await d.settle(2500)
}).then(mp4 => console.log('OUTPUT', mp4)).catch((err) => {
  console.error(String(err).slice(0, 600))
  process.exit(1)
})
