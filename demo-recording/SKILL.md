---
name: demo-recording
description: Records an operation demo of a web app as a 60fps mp4 by driving it with Playwright, with a visible arrow cursor that moves smoothly, one caption per scene, a spotlight that dims everything except one element, and optional click-following zoom and backdrop frame. Use when the user asks to record a demo, walkthrough, screen recording or operation video of a web app or one of its features, or mentions "录屏", "录一个演示视频", "操作视频", "デモ動画".
---

# Demo Recording

The output is one mp4 that demonstrates a feature scene by scene: a one-sentence caption at the bottom of each scene and a visible arrow cursor. The skill ends at the mp4; uploading it or embedding it in a document is out of scope.

## What is bundled

- `scripts/recorder.cjs` — the library. `record(options, scenario)` drives headless Chromium, records, converts to mp4 and writes a contact sheet of sampled frames.
- `scripts/example.cjs` — the scene script template.

Requirements: `ffmpeg` and `ffprobe` on the PATH, and Playwright. The library looks for Playwright in `PLAYWRIGHT_MODULE`, then a `playwright` resolvable from the current directory, then the packages in npm's npx cache (`~/.npm/_npx`, or `%LOCALAPPDATA%\npm-cache\_npx` on Windows). If none is found, run `npx playwright install chromium` once.

Two facts about how the recorder works explain most of the rules below:

- Capture is the DevTools frame-by-frame screencast, assembled by frame timestamp into 60fps. The browser sends frames only while the picture changes.
- The cursor is a simulated arrow animated inside the page with `requestAnimationFrame`; one real mouse event is dispatched when it arrives. Playwright's own recording draws no cursor, and real mouse events dispatched every frame make the app process hover on every frame, which drags the frame rate down.

## API

`record(options, scenario)` returns the mp4 path. Options:

| Option | Default | Meaning |
|---|---|---|
| `out` | required | Output directory: `<name>.mp4`, `<name>-sheet.png`, and `fail.png` on failure |
| `name` | `demo` | Output file name without extension |
| `width`, `height` | 1920, 1080 | Viewport |
| `locale`, `font` | `ja-JP`, `Noto Sans CJK JP` | Browser language and caption font; set both to match the audience |
| `sheetEvery` | 5 | Seconds between contact-sheet frames; 0 disables the sheet |
| `zoom` | 0 (off) | Camera scale, 1.5–2 when enabled |
| `backdrop` | `false` | `true` or `{ padding, radius, colors }` |
| `capture` | `screencast` | `playwright` is a fallback fixed at about 25fps |

The scenario receives `demo`:

| Member | Use |
|---|---|
| `demo.page` | The Playwright page, for navigation, waiting and locators |
| `demo.caption(text)` | Sets the bottom caption, logs `STEP <text>`, and returns the camera to the full view. The first call is where the video starts |
| `demo.click(locator)` | Waits for the element, eases the cursor to its center, pauses, clicks |
| `demo.clickAt(x, y)` | Same for a point with no element to locate, such as blank space |
| `demo.moveTo(x, y)` | Eases the cursor without clicking |
| `demo.type(locator, text, { duration })` | Clicks the field and types character by character. `duration` is the time for the whole text in ms, so long and short text take the same screen time; without it each character takes 60 ms (`{ delay }` or a bare number changes that) |
| `demo.spotlight(locator)`, `demo.clearSpotlight()` | Dims everything except the element; `{ padding, radius, opacity }` adjust the lit area and the shade |
| `demo.settle(ms)` | Blurs the focused element and parks the cursor at the bottom right, so tooltips disappear |
| `demo.scrollAllRight()` | Scrolls every horizontally scrollable container to its right edge |
| `demo.zoomTo(locator)`, `demo.zoomOut()` | Manual camera control |
| `demo.sleep(ms)` | Pause |

## Steps

### 1. Prepare the starting state

- The app is reachable locally and logged in. Some projects forbid an agent from starting the frontend server: follow the project's rule and ask the user to start it or to authorize it. Log in through the project's existing local bypass; real credentials do not go into the script.
- Write a **reset script** that restores the demo data to the recording start: the problems to be demonstrated still exist, and whatever will be created on camera does not exist yet. Recording changes the data, so **reset before every take**.

Done when: after the reset script runs, opening the page shows exactly what the first frame of the video should show.

### 2. Write the scene script

Copy `scripts/example.cjs` to a directory that persists (`/tmp` is cleared on reboot, and on every WSL restart), point its `RECORDER` path at this skill's `scripts/recorder.cjs`, and write the scenes one by one:

- One `demo.caption()` per scene, saying what this step demonstrates (requirement number, feature name). The caption language matches the audience.
- Put navigation, login and the wait for the first page before the first `demo.caption()`. The video starts at that caption and everything recorded earlier is dropped, so the viewer never sees a blank page loading. (The `capture: 'playwright'` fallback keeps those frames.)
- Move the cursor only through `demo.click()`, `demo.clickAt()`, `demo.moveTo()` and `demo.type()`. The library remembers the cursor position and eases from it every time, pausing on arrival before acting. Calling `page.mouse` or `locator.click()` directly makes the cursor teleport.
- Locate by role, label or URL parameter rather than "the first element containing this text".
- End each scene with a 2–4 second pause so the viewer can read the result.
- When the point of a scene is something no click lands on (a number that changed, a new row, a warning), call `demo.spotlight(locator)` on it. Calling it again moves the lit area to the next element, and the next `demo.caption()` clears it. It moves neither the camera nor the cursor, so use it in the full view or after `demo.zoomTo()`, and move the cursor away first if it rests on the element. One or two per video keep their effect; a spotlight in every scene stops meaning "look here".
- Close dropdowns, multi-selects and popup menus with `page.keyboard.press('Escape')`, not by clicking a title or blank space, which looks like aimless clicking in the video. Test Escape once first: it should not close the surrounding dialog, and the selected value should remain.

Zoom and backdrop are both off by default. Enable one only when the user asks for it ("zoom", "focus", "push in"; "frame", "background"):

- `record({ zoom: 1.8 })`: each click or type pushes the camera in on the target, panning only when the target is outside the current view; each `caption()` returns to the full view, as does a click whose target disappears afterwards (a button that finishes, a menu that closes). A target inside a dialog is framed to the dialog's full width.
- `record({ backdrop: true })`: the finished video is scaled down onto a gradient background with rounded corners and a soft shadow.

Zoom is done with the DevTools viewport override (`Emulation.setDeviceMetricsOverride` with `viewport`): the page cannot detect it, clicks still use page coordinates, and text is re-rendered at the new scale. Two alternatives look equivalent and are not. A CSS transform on `body` breaks hit-testing wherever the app computes `clientX - rect.left`, such as table selection. Cropping and enlarging afterwards has no extra pixels to work with, because the screencast delivers frames at viewport size regardless of `deviceScaleFactor`.

Done when: every requirement to be demonstrated has a scene, and every scene has a caption.

### 3. Record and inspect

```bash
node <scene-script>.cjs
```

- On failure: read `<out>/fail.png` and the last `STEP` line in the terminal, fix the script, **reset the data**, record again.
- On success: read `<out>/<name>-sheet.png`, the contact sheet with one frame every 5 seconds. For details too small to see there, extract a single frame: `node scripts/recorder.cjs frame <mp4> <seconds> [w:h:x:y]`.

Done when: the key frame of every scene has been checked — the caption is correct, the target state is present (button, marker, result), no tooltip or other element covers it, and the cursor rests in a sensible place.

### 4. Deliver

Hand the mp4 to the user with a one-line scene list (what each scene demonstrates). When the user has comments on the picture, change the script and record again; do not edit the video by hand.

## Troubleshooting

By symptom:

- **A tooltip covers the content.** Focus and cursor are still on the icon button that was just clicked. Call `demo.settle()` afterwards, or move the cursor to blank space.
- **Clicking a toggle-style tab closes the panel.** The tab was already open, and clicking it again switches away. Check whether the target content is visible and click only when it is not.
- **The rightmost column of a wide table is cut off, or a badge inside a column is not visible.** Call `demo.scrollAllRight()`, or enlarge the viewport.
- **The next control is covered by a dropdown layer.** A dropdown, multi-select or popup menu stays open after a choice. Press Escape (see step 2).
- **A batch operation affects only one row.** A previously clicked cell is still selected, and the operation applies to "the selection". Click blank space and press Escape to clear the selection first.
- **A click lands on a breadcrumb or another element with the same text.** Text matching hit the wrong element. Use role or label, or open the target tab directly with a URL parameter.
- **Cards in a scroll container overlap.** Headless browsers occasionally paint incorrectly after scrolling inside a container. Increase the viewport height so no scrolling is needed.
- **The frame rate looks low.** Run `DEMO_FPS_STATS=1 node <script>` and read `GAPS`, the intervals between adjacent frames during animation; at 60fps they concentrate in `<=20ms`. Do not count unique frames with `mpdecimate`: it treats small cursor movements as duplicates and reports too few. When frames really are dropped, check whether a scene bypasses the library and dispatches mouse events every frame. `capture: 'playwright'` is fixed at about 25fps and is only a fallback.
- **Camera zoom is less smooth than the cursor.** Each camera step costs one CDP round trip, about 40 frames per second; `GAPS` shows it. Cursor and page animations are unaffected and stay at 60.
- **The first page load times out.** The dev server compiles slowly on a cold start. Give the first wait 60–90 seconds.
- **The cursor teleports or is missing.** The simulated cursor follows only the library's moves and real mouse events, so `page.mouse.move` or `locator.click()` in a scene causes jumps; switch back to `demo.moveTo` and `demo.click`. After a page navigation the cursor reappears at its previous position on the next move.
