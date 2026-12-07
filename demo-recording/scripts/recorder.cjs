// 演示录屏辅助库：Playwright 驱动页面 + 注入箭头光标与字幕，逐帧录屏拼成 60fps mp4，可选镜头缩放与背景外框，并生成抽帧拼图检查画面。
//
// 用法（场景脚本里）：
//   const { record } = require('<skill>/scripts/recorder.cjs')
//   record({ out: __dirname + '/out', name: 'demo' }, async (d) => {
//     await d.page.goto('http://localhost:5173/...')
//     await d.caption('第一步：……')
//     await d.click(d.page.getByRole('button', { name: '保存' }))
//   })
// 结果：<out>/<name>.mp4、<out>/<name>-sheet.png（抽帧拼图）；失败时 <out>/fail.png。

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

/**
 * 按顺序找 Playwright：环境变量 PLAYWRIGHT_MODULE > 当前目录可解析的 playwright > npx 缓存里装过的。
 * 浏览器版本由 Playwright 包决定，用缓存里已有浏览器对应的包可以省去下载。
 */
function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, 'playwright']
  // npm 缓存目录：POSIX 是 ~/.npm，Windows 是 %LOCALAPPDATA%\npm-cache
  const npxRoots = [path.join(require('node:os').homedir(), '.npm/_npx')]
  if (process.env.LOCALAPPDATA) {
    npxRoots.push(path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx'))
  }
  for (const npxRoot of npxRoots.filter(root => fs.existsSync(root))) {
    for (const dir of fs.readdirSync(npxRoot)) {
      candidates.push(path.join(npxRoot, dir, 'node_modules/playwright'))
    }
  }
  for (const candidate of candidates.filter(Boolean)) {
    try {
      return require(require.resolve(candidate, { paths: [process.cwd()] }))
    }
    catch {}
  }
  throw new Error('Playwright not found: run `npx playwright install chromium` once, or set PLAYWRIGHT_MODULE to a playwright package path')
}

// 常见的箭头指针：黑色箭头 + 白色描边，尖端（SVG 原点）对准鼠标位置。Playwright 录屏本身不画鼠标。
const CURSOR_SVG = '<svg width="22" height="30" viewBox="0 0 22 30" xmlns="http://www.w3.org/2000/svg"><path d="M1.5 1.5 L1.5 24 L7.2 18.6 L11.2 27.6 L15 25.9 L11.1 17.2 L19 17.2 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'

function installCursor(svg) {
  // 光标动画在页面内用 rAF + transform 完成：逐帧派发真实鼠标事件会让应用每帧都处理悬停、重排，录屏只剩 20 多帧
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
  let el = null
  const place = (x, y) => {
    if (el) {
      el.style.transform = `translate(${x - 1.5}px, ${y - 1.5}px)`
    }
  }
  window.__demoCursor = {
    /** 从 (fx, fy) 缓动到 (tx, ty)，动画结束时 resolve。 */
    move(fx, fy, tx, ty, ms) {
      return new Promise((resolve) => {
        const started = performance.now()
        const step = (now) => {
          const t = Math.min(1, (now - started) / ms)
          const p = ease(t)
          place(fx + (tx - fx) * p, fy + (ty - fy) * p)
          if (t < 1) {
            requestAnimationFrame(step)
          }
          else {
            resolve()
          }
        }
        requestAnimationFrame(step)
      })
    },
    press(down) {
      if (el) {
        el.firstChild.style.transform = down ? 'scale(.85)' : 'scale(1)'
      }
    },
    place,
  }
  window.addEventListener('DOMContentLoaded', () => {
    el = document.createElement('div')
    el.innerHTML = svg
    el.firstChild.style.cssText = 'display:block;transform-origin:1.5px 1.5px;transition:transform .1s'
    el.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;width:22px;height:30px;pointer-events:none;will-change:transform;transform:translate(-50px,-50px);filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))'
    document.documentElement.appendChild(el)
    // 真实鼠标事件（到位后的那一次 move、点击）也同步到光标，保证两者永远重合
    document.addEventListener('mousemove', e => place(e.clientX, e.clientY), true)
    document.addEventListener('mousedown', () => window.__demoCursor.press(true), true)
    document.addEventListener('mouseup', () => window.__demoCursor.press(false), true)
  })
}

const SPOTLIGHT_MS = 350

/** 在页面里把聚光高亮对准 target；已有高亮时只换目标，亮区带过渡移过去。 */
function installSpotlight(target, { padding, radius, opacity, ms }) {
  const shade = alpha => `0 0 0 200vmax rgba(15,23,42,${alpha})`
  let state = window.__demoSpotlight
  if (!state) {
    const el = document.createElement('div')
    el.style.cssText = `position:fixed;z-index:2147483645;left:0;top:0;pointer-events:none;box-shadow:${shade(0)}`
    document.documentElement.appendChild(el)
    state = window.__demoSpotlight = {
      el,
      clear() {
        window.__demoSpotlight = null
        el.style.transition = `box-shadow ${ms}ms ease`
        el.style.boxShadow = shade(0)
        setTimeout(() => el.remove(), ms)
      },
    }
    // 每帧对齐元素：容器滚动、布局变化时亮区跟着走；位置没变就不写样式，不产生新画面
    const track = () => {
      if (window.__demoSpotlight !== state) {
        return
      }
      if (!state.target.isConnected) {
        state.clear()
        return
      }
      const rect = state.target.getBoundingClientRect()
      const box = [rect.left - state.padding, rect.top - state.padding, rect.width + 2 * state.padding, rect.height + 2 * state.padding].map(Math.round)
      if (box.join() !== state.box) {
        state.box = box.join()
        Object.assign(el.style, { left: `${box[0]}px`, top: `${box[1]}px`, width: `${box[2]}px`, height: `${box[3]}px` })
      }
      requestAnimationFrame(track)
    }
    state.track = track
  }
  const moving = Boolean(state.target)
  Object.assign(state, { target, padding })
  // 首次出现只淡入遮罩；换目标时位置和大小也带过渡，过渡结束后恢复为即时跟随
  state.el.style.transition = `box-shadow ${ms}ms ease${moving ? `, left ${ms}ms ease, top ${ms}ms ease, width ${ms}ms ease, height ${ms}ms ease, border-radius ${ms}ms ease` : ''}`
  state.el.style.borderRadius = `${radius}px`
  if (moving) {
    clearTimeout(state.timer)
    state.timer = setTimeout(() => { state.el.style.transition = `box-shadow ${ms}ms ease` }, ms)
  }
  else {
    state.track()
  }
  // 先让浏览器按当前样式算一次，接下来改的遮罩颜色才会走过渡
  void state.el.offsetWidth
  state.el.style.boxShadow = shade(opacity)
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))


/**
 * 录一段演示。
 *
 * @param {object} options
 * @param {string} options.out 输出目录。
 * @param {string} [options.name] 输出文件名（不含扩展名），默认 demo。
 * @param {number} [options.width] 视口宽，默认 1920。
 * @param {number} [options.height] 视口高，默认 1080。
 * @param {string} [options.locale] 浏览器语言，默认 ja-JP。
 * @param {string} [options.font] 字幕字体，默认 Noto Sans CJK JP。
 * @param {number} [options.sheetEvery] 抽帧拼图的取帧间隔（秒），默认 5；0 表示不生成。
 * @param {number} [options.zoom] 镜头倍率，默认 0（不缩放）。设为 1.5–2 时，每次 click/type 都把镜头推近到目标；
 *   目标还在当前镜头里就不动，出了镜头就平移过去；每个场景的 caption() 拉回全景。缩放在浏览器里做，文字按新倍率重新渲染，不损失清晰度。
 * @param {boolean|object} [options.backdrop] 给成片加背景外框（渐变底、留白、圆角、阴影），参数见 backdrop()。
 * @param {'screencast'|'playwright'} [options.capture] 采集方式。默认 screencast：逐帧接收浏览器画面并按时间戳拼成 60fps；
 *   playwright 为内置 recordVideo（固定约 25fps、码率低），仅在 screencast 出问题时退回使用。
 * @param {(demo: object) => Promise<void>} scenario 场景，参数见下方 demo 对象。
 * @returns {Promise<string>} mp4 路径。
 */
async function record(options, scenario) {
  const { out, name = 'demo', width = 1920, height = 1080, locale = 'ja-JP', font = 'Noto Sans CJK JP', sheetEvery = 5, capture = 'screencast', zoom = 0, backdrop: frame = false } = options
  const rawDir = path.join(out, `${name}-raw`)
  fs.rmSync(rawDir, { recursive: true, force: true })
  fs.mkdirSync(rawDir, { recursive: true })

  const { chromium } = loadPlaywright()
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width, height },
    locale,
    ...(capture === 'playwright' ? { recordVideo: { dir: rawDir, size: { width, height } } } : {}),
  })
  await context.addInitScript(installCursor, CURSOR_SVG)
  const page = await context.newPage()
  const screencast = capture === 'screencast' ? await startScreencast(context, page, rawDir, width, height) : null

  // 页面上是否有聚光高亮：caption() 据此决定要不要先取消
  let spotlit = false

  // 首个字幕出现时已收到的帧数与时刻：此前是准备过程（打开页面、等待加载），不进成片
  let setupEnd = null

  // 记住光标位置：每次移动都从这里出发，画面里的光标始终是连续的，不会瞬移
  const cursor = { x: width / 2, y: height / 2 }

  /**
   * 沿缓动曲线把光标从当前位置移到 (x, y)；时长随距离增长（约 0.3–1 秒）。
   * 动画在页面内跑满帧率，到位后才派发一次真实的 mousemove，让应用感知到悬停位置。
   */
  async function moveTo(x, y, ms) {
    const distance = Math.hypot(x - cursor.x, y - cursor.y)
    if (distance < 1) {
      return
    }
    const duration = ms ?? Math.min(1000, Math.max(300, 250 + distance * 0.6))
    await page.evaluate(([fx, fy, tx, ty, ms]) => window.__demoCursor?.move(fx, fy, tx, ty, ms), [cursor.x, cursor.y, x, y, duration])
    await page.mouse.move(x, y)
    cursor.x = x
    cursor.y = y
  }

  /** 在光标当前位置按下抬起：不再让 Playwright 自己把鼠标瞬移到元素上。 */
  async function clickHere() {
    await page.mouse.down()
    await sleep(90)
    await page.mouse.up()
  }

  // 镜头：用 DevTools 的 Emulation.setDeviceMetricsOverride({ viewport }) 只改「画面显示哪一块、放大几倍」。
  // 页面感知不到（innerWidth、clientX、getBoundingClientRect 都不变），输入事件仍用页面坐标，
  // 所以应用里按坐标算命中（表格选区、拖拽）不会错位；浏览器按新倍率重新栅格化，文字不糊。
  // 不要改用 body 上的 CSS transform：页面自己算坐标的地方会点错位置。
  const ZOOM_MS = 1000
  const camSession = await context.newCDPSession(page)
  let cam = { x: 0, y: 0, s: 1 }

  /** 立即把镜头设为 c，并按反向倍率摆放字幕，让字幕在屏幕上的大小、位置始终不变。 */
  async function setCamera(c) {
    cam = c
    const override = { width, height, deviceScaleFactor: 1, mobile: false }
    if (c.s !== 1) {
      override.viewport = { x: c.x, y: c.y, width: width / c.s, height: height / c.s, scale: c.s }
    }
    await Promise.all([
      camSession.send('Emulation.setDeviceMetricsOverride', override),
      page.evaluate((c) => {
        const el = document.getElementById('__demo_caption_layer')
        if (el) {
          el.style.transform = `translate(${c.x}px, ${c.y}px) scale(${1 / c.s})`
        }
      }, c).catch(() => {}),
    ])
  }

  /** 镜头沿缓动曲线移到 next：按真实耗时逐步下发，每一步等上一步回执，帧率由 CDP 往返决定。 */
  async function animateCamera(next) {
    const from = cam
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
    const started = Date.now()
    for (;;) {
      const t = Math.min(1, (Date.now() - started) / ZOOM_MS)
      const p = ease(t)
      await setCamera({ x: from.x + (next.x - from.x) * p, y: from.y + (next.y - from.y) * p, s: from.s + (next.s - from.s) * p })
      if (t >= 1) {
        break
      }
    }
    cam = next
  }

  /**
   * 能框住 box（页面坐标）的镜头；当前镜头已经框住就返回 null。
   * 目标比镜头还大时降低倍率，降到接近 1 就直接回全景。
   */
  function cameraFor(box, scale) {
    let s = Math.min(scale, (width * 0.9) / box.width, (height * 0.9) / box.height)
    if (s < 1.1) {
      s = 1
    }
    const view = { w: width / cam.s, h: height / cam.s }
    const margin = 0.06 * view.w
    const inside = box.x >= cam.x + margin && box.y >= cam.y + margin && box.x + box.width <= cam.x + view.w - margin && box.y + box.height <= cam.y + view.h - margin
    if (Math.abs(s - cam.s) < 0.01 && inside) {
      return null
    }
    const clamp = (v, max) => Math.max(0, Math.min(max, v))
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    return { s, x: clamp(cx - width / s / 2, width - width / s), y: clamp(cy - height / s / 2, height - height / s) }
  }

  /**
   * 镜头和光标同时缓动到目标，看起来像镜头跟着操作走。
   * 目标在对话框里时，横向按整个对话框取景、纵向仍对准目标：只框按钮会把对话框左右截掉。
   */
  async function focus(locator, scale) {
    const box = await locator.boundingBox()
    const frame = await locator.evaluate((el) => {
      const dialog = el.closest('[role="dialog"]')
      return dialog ? dialog.getBoundingClientRect().toJSON() : null
    })
    const view = frame ? { x: frame.x, width: frame.width, y: box.y, height: box.height } : box
    const next = cameraFor(view, scale)
    if (next) {
      await Promise.all([animateCamera(next), moveTo(box.x + box.width / 2, box.y + box.height / 2, ZOOM_MS)])
    }
  }

  const demo = {
    page,
    moveTo,
    /** 镜头推近到元素（倍率默认取 options.zoom，未设时 1.8）。 */
    async zoomTo(locator, scale = zoom || 1.8) {
      await locator.waitFor({ state: 'visible', timeout: 20000 })
      await focus(locator, scale)
    },
    /** 镜头拉回全景。 */
    async zoomOut() {
      if (cam.s !== 1) {
        await animateCamera({ x: 0, y: 0, s: 1 })
      }
    },
    /**
     * 聚光高亮：元素保持原样，其余部分盖上暗色遮罩，用来指给观众看「没有被点击」的结果（变化的数字、新增的行、警告）。
     * 遮罩是一个贴着元素的 fixed 图层加一圈极大的 box-shadow，不拦截鼠标；每帧跟随元素位置，元素被移除时自动消失。
     * 已有高亮时再次调用，亮区平滑移到新元素。不移动镜头和光标；下一次 caption() 会自动取消。
     *
     * @param {import('playwright').Locator} locator 要高亮的元素。
     * @param {object} [options]
     * @param {number} [options.padding] 亮区比元素向外多留的像素，默认 8。
     * @param {number} [options.radius] 亮区圆角，默认 12。
     * @param {number} [options.opacity] 遮罩不透明度，默认 0.6。
     */
    async spotlight(locator, { padding = 8, radius = 12, opacity = 0.6 } = {}) {
      await locator.waitFor({ state: 'visible', timeout: 20000 })
      await locator.scrollIntoViewIfNeeded()
      await locator.evaluate(installSpotlight, { padding, radius, opacity, ms: SPOTLIGHT_MS })
      spotlit = true
      await sleep(SPOTLIGHT_MS + 50)
    },
    /** 取消聚光高亮（淡出）。 */
    async clearSpotlight() {
      if (!spotlit) {
        return
      }
      spotlit = false
      await page.evaluate(() => window.__demoSpotlight?.clear()).catch(() => {})
      await sleep(SPOTLIGHT_MS + 50)
    },
    /** 光标缓动到 (x, y) 后点击，用于点空白处等没有元素可定位的场合。 */
    async clickAt(x, y, pause = 300) {
      await moveTo(x, y)
      await sleep(pause)
      await clickHere()
    },
    width,
    height,
    sleep,
    /** 底部字幕；同时打印 STEP 日志，失败时据此定位卡在哪个场景。字幕放在一个视口大小的图层里，镜头缩放时按反向倍率摆放。 */
    async caption(text) {
      console.log('STEP', text)
      await demo.clearSpotlight()
      await demo.zoomOut()
      await page.evaluate(([t, f, c]) => {
        let el = document.getElementById('__demo_caption')
        if (!el) {
          const layer = document.createElement('div')
          layer.id = '__demo_caption_layer'
          layer.style.cssText = `position:fixed;z-index:2147483646;left:0;top:0;width:100vw;height:100vh;transform-origin:0 0;transform:translate(${c.x}px, ${c.y}px) scale(${1 / c.s});display:flex;align-items:flex-end;justify-content:center;pointer-events:none`
          el = document.createElement('div')
          el.id = '__demo_caption'
          el.style.cssText = `margin-bottom:28px;max-width:1100px;padding:12px 22px;border-radius:10px;background:rgba(15,23,42,.88);color:#fff;font:600 20px/1.5 "${f}",sans-serif;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.25)`
          layer.appendChild(el)
          document.documentElement.appendChild(layer)
        }
        el.textContent = t
      }, [text, font, cam])
      if (screencast && !setupEnd) {
        // 等带字幕的这一帧送达再记录，成片的第一帧就是它
        await sleep(150)
        setupEnd = { index: screencast.count(), at: Date.now() / 1000 }
      }
    },
    /** 等元素可见并滚入视口，光标缓动到元素中心、停一下再点，观众才看得清点了哪里。 */
    async click(locator, pause = 500) {
      await locator.waitFor({ state: 'visible', timeout: 20000 })
      await locator.scrollIntoViewIfNeeded()
      if (zoom) {
        await focus(locator, zoom)
      }
      const box = await locator.boundingBox()
      await moveTo(box.x + box.width / 2, box.y + box.height / 2)
      await sleep(pause)
      await clickHere()
      // 被点的元素消失了（按钮执行完、菜单项关闭、面板收起），镜头还停在原处只会拍到空白或蒙层：拉回全景
      if (cam.s !== 1) {
        await sleep(350)
        if (!(await locator.isVisible().catch(() => false))) {
          await demo.zoomOut()
        }
      }
    },
    /**
     * 点中输入框后逐字输入，视频里能看到打字过程。
     *
     * @param {import('playwright').Locator} locator 输入框。
     * @param {string} text 要输入的文本。
     * @param {number|{duration?: number, delay?: number}} [pace] { duration } 指定整段输入的总时长（毫秒）：
     *   文本长就打得快，不同长度、不同语言的文本占用同样的画面时间。{ delay } 或直接传数字指定每个字符的间隔，默认 60。
     */
    async type(locator, text, pace = {}) {
      await demo.click(locator)
      const { duration, delay = 60 } = typeof pace === 'number' ? { delay: pace } : pace
      const chars = [...text]
      const step = duration === undefined ? delay : duration / chars.length
      // 按「第 n 个字符应在什么时刻打完」来等待：每个字符自身的输入耗时不会累加进总时长
      const started = Date.now()
      for (const [index, char] of chars.entries()) {
        await locator.pressSequentially(char)
        await sleep(Math.max(0, started + (index + 1) * step - Date.now()))
      }
    },
    /** 按钮获得焦点或被悬停会弹出提示框挡住画面：取消焦点、把光标缓动到给定位置（默认右下角）再等动画结束。 */
    async settle(ms = 800, at = [width - 40, height - 40]) {
      await page.evaluate(() => document.activeElement?.blur())
      await moveTo(at[0], at[1])
      await sleep(ms)
    },
    /** 把页面里所有可横向滚动的容器滚到最右：宽表格最右一列（及其角标）常被截在可视区外。 */
    async scrollAllRight() {
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('*')) {
          if (el.scrollWidth > el.clientWidth + 20 && getComputedStyle(el).overflowX !== 'visible') {
            el.scrollLeft = el.scrollWidth
          }
        }
      })
    },
  }

  try {
    await scenario(demo)
  }
  catch (err) {
    await page.screenshot({ path: path.join(out, 'fail.png') }).catch(() => {})
    await screencast?.stop().catch(() => {})
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
    throw err
  }
  const frames = screencast ? dropSetup(await screencast.stop(), setupEnd) : null
  await context.close()
  await browser.close()

  const mp4 = path.join(out, `${name}.mp4`)
  if (frames && process.env.DEMO_FPS_STATS) {
    // 每秒实际收到的帧数：静止时浏览器不推帧，动画时应接近 60
    const perSecond = {}
    for (const frame of frames) {
      const second = Math.floor(frame.timestamp - frames[0].timestamp)
      perSecond[second] = (perSecond[second] ?? 0) + 1
    }
    console.log('FPS', JSON.stringify(perSecond))
    // 动画期间相邻帧的间隔分布（排除 >100ms 的静止空档）：60fps 应集中在 ~17ms
    const buckets = { '<=20ms': 0, '20-40ms': 0, '40-100ms': 0 }
    for (let i = 1; i < frames.length; i++) {
      const gap = (frames[i].timestamp - frames[i - 1].timestamp) * 1000
      if (gap <= 20) buckets['<=20ms']++
      else if (gap <= 40) buckets['20-40ms']++
      else if (gap <= 100) buckets['40-100ms']++
    }
    console.log('GAPS', JSON.stringify(buckets))
  }
  if (frames) {
    framesToMp4(frames, rawDir, mp4)
  }
  else {
    const webm = fs.readdirSync(rawDir).find(file => file.endsWith('.webm'))
    toMp4(path.join(rawDir, webm), mp4)
  }
  fs.rmSync(rawDir, { recursive: true, force: true })
  if (frame) {
    const framed = mp4.replace(/\.mp4$/, '.framed.mp4')
    backdrop(mp4, framed, frame === true ? {} : frame)
    fs.renameSync(framed, mp4)
  }
  if (sheetEvery > 0) {
    contactSheet(mp4, path.join(out, `${name}-sheet.png`), sheetEvery)
  }
  return mp4
}

/**
 * 用 DevTools 协议的 Page.startScreencast 逐帧接收页面画面（JPEG + 时间戳）写到磁盘。
 * 浏览器只在画面变化时推帧，动画期间可达 60fps；静止时不推，拼视频时由上一帧补足时长。
 */
async function startScreencast(context, page, dir, width, height) {
  const cdp = await context.newCDPSession(page)
  const frames = []
  const writes = []
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    // 先回执再写盘：浏览器收到回执才推下一帧，写盘拖慢回执会直接压低帧率
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    const file = path.join(dir, `${String(frames.length).padStart(6, '0')}.jpg`)
    frames.push({ file, timestamp: metadata.timestamp, arrived: Date.now() / 1000 })
    writes.push(fs.promises.writeFile(file, Buffer.from(data, 'base64')))
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: width, maxHeight: height, everyNthFrame: 1 })
  return {
    count: () => frames.length,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {})
      await Promise.all(writes)
      return frames
    },
  }
}

/**
 * 去掉首个字幕之前的帧，成片从首个字幕出现的那一刻开始。
 * 静止时浏览器不推帧，所以那一刻的画面就是此前收到的最后一帧；它的时间戳改成那一刻，
 * 按「下一帧的到达时刻 − 那一刻」折算，不依赖帧时间戳与本机时钟同源。
 */
function dropSetup(frames, setupEnd) {
  if (!setupEnd || setupEnd.index < 1) {
    return frames
  }
  const kept = frames.slice(setupEnd.index - 1)
  if (kept.length > 1) {
    kept[0] = { ...kept[0], timestamp: kept[1].timestamp - Math.max(0.001, kept[1].arrived - setupEnd.at) }
  }
  return kept
}

/** 按每帧的真实时间戳拼成固定 60fps 的 H.264 mp4：两帧之间的空档用前一帧补齐，节奏与录制时一致。 */
function framesToMp4(frames, dir, output, fps = 60) {
  const lines = ["ffconcat version 1.0"]
  frames.forEach((frame, index) => {
    const next = frames[index + 1]
    const duration = next ? Math.max(0.001, next.timestamp - frame.timestamp) : 1
    lines.push(`file '${frame.file}'`, `duration ${duration.toFixed(4)}`)
  })
  // concat 分离器忽略最后一项的 duration，重复一次最后一帧让结尾的停留生效
  lines.push(`file '${frames[frames.length - 1].file}'`)
  const list = path.join(dir, 'frames.ffconcat')
  fs.writeFileSync(list, `${lines.join('\n')}\n`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', output])
}

/** webm → H.264 mp4（yuv420p + faststart，浏览器与聊天工具都能直接播放）。 */
function toMp4(input, output) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output])
}

/**
 * 给视频加背景外框：画面缩小放在渐变背景中央，带圆角和柔和阴影。只缩小不放大，不损失像素。
 * 背景、阴影、圆角遮罩各只渲染一张静态图，逐帧只做缩放和叠加，速度接近普通转码。
 *
 * @param {string} input 输入 mp4。
 * @param {string} output 输出 mp4。
 * @param {object} [options]
 * @param {number} [options.padding] 四周留白占宽度的比例，默认 0.05。
 * @param {number} [options.radius] 圆角半径（输出像素），默认 18。
 * @param {[string, string]} [options.colors] 背景渐变的起止色（左上→右下），默认冷灰蓝。
 */
function backdrop(input, output, { padding = 0.05, radius = 18, colors = ['#eef2f8', '#c9d4e6'] } = {}) {
  const [W, H] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', input]).toString().trim().split(',').map(Number)
  const even = v => Math.round(v / 2) * 2
  const w = even(W * (1 - 2 * padding))
  const h = even((H * w) / W)
  const x = (W - w) / 2
  const y = (H - h) / 2
  const hex = c => `0x${c.replace('#', '')}`
  // 圆角矩形的覆盖度（带 1px 抗锯齿）：(cx, cy) 为中心，半宽 hw、半高 hh
  const roundRect = (cx, cy, hw, hh, r, peak) => `clip(${peak}*(${r}+0.5-hypot(max(abs(X-${cx})-${hw - r},0),max(abs(Y-${cy})-${hh - r},0))),0,${peak})`
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'demo-backdrop-'))
  const overlay = path.join(dir, 'frame.png')
  const run = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
  // 一张静态前景图：渐变 + 向下偏移的模糊阴影，中间挖出圆角孔；逐帧只把视频缩小垫底再盖上它
  const hole = `255-${roundRect(W / 2, H / 2, w / 2, h / 2, radius, 255)}`
  run(['-f', 'lavfi', '-i', `gradients=s=${W}x${H}:c0=${hex(colors[0])}:c1=${hex(colors[1])}:x0=0:y0=0:x1=${W}:y1=${H}:speed=0.00001`,
    '-f', 'lavfi', '-i', `color=black:s=${W}x${H}`,
    '-filter_complex', `[1]format=gray,split[g1][g2];[g1]geq=lum='${roundRect(W / 2, H / 2 + 6, w / 2, h / 2, radius, 45)}',boxblur=16:2[a];color=black:s=${W}x${H}[k];[k][a]alphamerge[sh];[0][sh]overlay[bg];[g2]geq=lum='${hole}'[m];[bg][m]alphamerge`,
    '-frames:v', '1', overlay])
  run(['-i', input, '-i', overlay,
    '-filter_complex', `[0]scale=${w}:${h}:flags=lanczos,pad=${W}:${H}:${x}:${y}[v];[v][1]overlay=0:0,format=yuv420p`,
    '-c:a', 'copy', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', output])
  fs.rmSync(dir, { recursive: true, force: true })
}

/** 每隔 every 秒取一帧拼成 4 列的拼图，一眼检查每个场景是否如预期。 */
function contactSheet(video, output, every = 5) {
  const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).toString().trim())
  // fps=1/every 实际输出 round(duration / every) 帧；按它算行数，不然末尾会多出一整行黑格
  const rows = Math.max(1, Math.ceil(Math.round(duration / every) / 4))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `fps=1/${every},scale=640:-1,tile=4x${rows}`, '-frames:v', '1', output])
}

/** 取某一时刻的单帧（可裁剪 w:h:x:y），用来放大检查细节。 */
function frameAt(video, seconds, output, crop) {
  const args = ['-v', 'error', '-y', '-ss', String(seconds), '-i', video, '-frames:v', '1']
  if (crop) {
    args.push('-vf', `crop=${crop}`)
  }
  execFileSync('ffmpeg', [...args, output])
}

module.exports = { record, toMp4, contactSheet, frameAt, backdrop, loadPlaywright }

// 命令行：node recorder.cjs sheet <video> [every] / frame <video> <seconds> [w:h:x:y]
if (require.main === module) {
  const [command, video, arg, crop] = process.argv.slice(2)
  if (command === 'sheet') {
    contactSheet(video, video.replace(/\.\w+$/, '-sheet.png'), Number(arg) || 5)
  }
  else if (command === 'frame') {
    frameAt(video, Number(arg), video.replace(/\.\w+$/, `-${arg}s.png`), crop)
  }
  else if (command === 'backdrop') {
    backdrop(video, video.replace(/\.\w+$/, '-backdrop.mp4'))
  }
  else {
    console.error('usage: node recorder.cjs sheet <video> [every] | frame <video> <seconds> [w:h:x:y] | backdrop <video>')
    process.exit(1)
  }
}
