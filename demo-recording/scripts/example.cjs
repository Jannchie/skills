// 场景脚本模板：复制到不会被清空的目录后修改。运行前先跑演示数据的重置脚本。
const path = require('node:path')
const { record } = require(path.join(process.env.HOME, '.claude/skills/demo-recording/scripts/recorder.cjs'))

const BASE = 'http://localhost:5173'

record({ out: path.join(__dirname, 'out'), name: 'demo' }, async (d) => {
  const { page } = d

  // 场景 1：打开页面，说明这段演示要看什么
  await page.goto(`${BASE}/`)
  await page.getByRole('heading').first().waitFor({ timeout: 90_000 })
  await d.caption('ここで紹介する機能の概要')
  await d.sleep(3000)

  // 场景 2：点击 + 输入，结尾停顿让观众看清结果
  // await d.caption('ルールを登録する')
  // await d.click(page.getByRole('button', { name: 'ルールを追加' }))
  // await d.type(page.getByRole('dialog').getByLabel('ルール名'), '段末の句点なし')
  // await d.click(page.getByRole('button', { name: '保存' }))
  // await d.clickAt(400, 760) // 点空白处取消选择
  // await d.settle(2500)
}).then(mp4 => console.log('OUTPUT', mp4)).catch((err) => {
  console.error(String(err).slice(0, 600))
  process.exit(1)
})
