---
name: demo-recording
description: 用 Playwright 驱动 Web 应用，录制带箭头光标和字幕的操作演示视频，输出 mp4。Use when the user asks to record a demo / walkthrough / operation video of a web app, or mentions "录屏"、"录一个演示视频"、"操作视频"、"デモ動画".
---

# Demo Recording

产出：一个 mp4，按场景演示某个功能，每个场景底部有一句字幕，画面里有可见的箭头光标。到 mp4 为止；上传、嵌入文档不在本 skill 范围内。

辅助库：`scripts/recorder.cjs`（`record()` 录制并转 mp4、生成抽帧拼图；`demo.caption/click/clickAt/moveTo/type/settle/scrollAllRight/zoomTo/zoomOut`；`backdrop()` 背景外框）。场景脚本模板：`scripts/example.cjs`。采集默认走 DevTools 协议的逐帧录屏（`capture: 'screencast'`），按帧时间戳拼成 60fps；光标动画在页面内用 `requestAnimationFrame` 跑，到位后才派发一次真实鼠标事件。需要本机有 `ffmpeg` 和 Playwright（库会依次找 `PLAYWRIGHT_MODULE`、当前目录的 `playwright`、`~/.npm/_npx` 缓存；都没有就 `npx playwright install chromium`）。

## 步骤

### 1. 准备录制起点

- 应用能在本地访问并已登录。有的项目禁止 agent 自行启动前端服务器：遵守项目规则，需要时请用户启动或明确授权。登录用项目已有的本地绕过方式，不在脚本里填真实凭据。
- 写一个**重置脚本**，把演示数据恢复到录制起点（要演示的问题都还在、要现场创建的东西都还没建）。录制会改数据，**每录一次都先重置**。

完成标准：重置脚本跑完后，打开页面看到的就是视频第一帧应有的状态。

### 2. 写场景脚本

复制 `scripts/example.cjs` 到一个不会被清空的目录（`/tmp` 在 WSL 重启后会丢），按需求逐个写场景：

- 一个场景一句 `demo.caption()`，说清这一步演示的是什么（需求编号、功能名）。字幕语言跟观众一致。
- 光标一律经 `demo.click()` / `demo.clickAt()` / `demo.moveTo()` / `demo.type()` 移动：库记着光标位置，每次都从当前位置沿缓动曲线连续移过去，到位停顿再操作。直接调用 `page.mouse` 或 `locator.click()` 会让光标瞬移。
- 定位用 role / label / URL 参数，少用「第一个包含某文字的元素」。
- 每个场景结尾留 2–4 秒停顿，让观众看清结果。
- 镜头和外框默认都关闭，用户主动要求「缩放/聚焦/推近」或「外框/背景」时才开启对应的那一项：`record({ zoom: 1.8 })` 开启后，每次 click/type 镜头自动推近到目标（目标出了镜头才平移），每个 `caption()` 拉回全景；被点的元素点完消失（按钮执行完、菜单关闭）时也拉回全景；目标在对话框里时横向框住整个对话框；`backdrop: true` 是把成片缩小放进渐变背景，带圆角和淡阴影。缩放用 DevTools 的可视区覆盖（`Emulation.setDeviceMetricsOverride` 的 `viewport`）做：页面感知不到，点击仍用页面坐标，文字按新倍率重新渲染。别换成 body 上的 CSS transform（应用按 `clientX - rect.left` 算命中的地方会点错，例如表格选区），也别换成后期裁剪放大（逐帧录屏只给视口尺寸的像素，`deviceScaleFactor` 不会多给）。需要手动控制时用 `demo.zoomTo(locator)` / `demo.zoomOut()`。

完成标准：每个要演示的需求都对应一个场景，且都有字幕。

### 3. 录制并检查

```bash
node <场景脚本>.cjs
```

- 失败时：读 `<out>/fail.png` 和终端里最后一行 `STEP`，修脚本，**先重置数据**再录。
- 成功时：读 `<out>/<name>-sheet.png`（每 5 秒一帧的拼图）。拼图太小看不清的细节，用 `node scripts/recorder.cjs frame <mp4> <秒> [w:h:x:y]` 取单帧放大看。

完成标准：每个场景的关键画面都确认过——字幕正确、目标状态出现（按钮、标记、结果）、没有提示框或其他元素遮挡、光标停在合理位置。

### 4. 交付

把 mp4 交给用户，附一句场景清单（每个场景演示了什么）。用户对画面有意见时改脚本重录，不要手工剪辑。

## 常见问题

按现象查：

- **提示框挡住内容**：点完图标按钮后焦点和光标还停在按钮上。点完调用 `demo.settle()`，或把光标移到画面空白处。
- **点了切换型标签反而把面板关掉**：标签已经打开时再点会切走。先检查目标内容是否可见，不可见才点。
- **宽表格最右一列被截、列内角标看不见**：调用 `demo.scrollAllRight()`，或加大视口。
- **视频里出现没有意义的点击**：下拉框、多选框、弹出菜单选完后不会自动收起，用「点标题、点空白处」来关它们，看起来就像乱点；下一个控件又可能被下拉层挡住。改用 `page.keyboard.press('Escape')` 只关弹出层。按之前先实测一次：确认 Esc 不会把外层的对话框一起关掉，已选的值也还在。
- **批量操作只作用于一行**：之前点过的单元格仍处于选中状态，操作按「选中范围」执行。先点空白处、按 Escape 取消选择。
- **点到了面包屑等同名文字**：文字匹配命中了别的元素。改用 role / label，或直接用 URL 参数打开目标页签。
- **滚动容器里的卡片互相重叠**：无头浏览器在容器内滚动后偶有绘制错位。加大视口高度，避免滚动。
- **帧率看起来低**：先用 `DEMO_FPS_STATS=1 node <脚本>` 看 `GAPS`（动画期间相邻帧间隔，60fps 应集中在 `<=20ms`）。别用 `mpdecimate` 数唯一帧：小光标移动会被它当成重复帧，数出来偏低。真的掉帧时，检查场景里是否绕过库逐帧派发了鼠标事件（应用每帧处理悬停会拖慢渲染）；`capture: 'playwright'` 固定约 25fps，只作兜底。
- **第一次打开页面超时**：开发服务器冷启动编译慢，第一个等待给 60–90 秒。
- **镜头缩放动画不够顺**：镜头每一步都要经过一次 CDP 往返，约 40 帧；`DEMO_FPS_STATS=1` 看 GAPS。光标和页面动画不受影响，仍是 60 帧。
- **光标瞬移或看不到**：Playwright 录屏不画系统光标，库注入的是模拟光标，只跟随鼠标事件。场景里绕过库直接用 `page.mouse.move` / `locator.click()` 会出现跳变；换回 `demo.moveTo` / `demo.click`。翻页后模拟光标会在下一次移动时从原位置出现。
