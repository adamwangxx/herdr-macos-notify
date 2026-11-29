# macos-notify

Native macOS Notification Center alerts and Dock icon badge for Herdr Desktop. When an agent needs confirmation (`blocked`) or finishes while you aren't looking (`done`), it posts a native macOS banner with Herdr's icon and a concise summary extracted from the agent's terminal screen. Clicking the banner focuses that agent and brings Herdr to the front.

![macos-notify](preview.png)

## What you see

- Inside Herdr: nothing. The mod renders an empty `div()` in a `floating` block and leaves Herdr's built-in in-app toasts untouched.
- On macOS Dock: a red badge showing the count of `blocked` agents (excluding sub-agents), cleared automatically when none remain.
- On macOS Notification Center: native banners showing:
  - **Title**: `<Agent> · Needs you` or `<Agent> · Finished`
  - **Subtitle**: `<Space> / <Tab>` (omitting numeric default tab names like `1` and duplicates)
  - **Body**: the agent's question (for `blocked`) or last reply summary (for `done`), extracted from the last 80 lines of terminal output (up to 140 characters).
  - **Icon**: Herdr's own app icon when `HerdrNotify.app` is built.

## How it behaves

- **Working / Idle**: updates the Dock badge if needed; posts nothing while working.
- **Blocked (Needs you)**: posts a notification immediately (sub-agents with a `parent` are skipped so only the parent alerts you).
- **Done / Idle after working**: posts a notification when you aren't looking at that agent (`!window()?.active || focused()?.tab !== agent.tab`).
- **Click-to-focus**: clicking the macOS banner runs `herdr-app do agent.focus '{"terminal":"<addr>"}'` and brings `dev.herdr.app` to the front.
- **Three-tier delivery on macOS**:
  1. `mods/macos-notify/bin/HerdrNotify.app` (native Swift `UNUserNotificationCenter` helper carrying Herdr's icon, thread grouping by agent address, and click handling even after exit).
  2. `terminal-notifier` (probing `PATH`, `/opt/homebrew/bin/terminal-notifier`, `/usr/local/bin/terminal-notifier`) if `HerdrNotify.app` is not built.
  3. `/usr/bin/osascript` (`display notification`) as zero-dependency fallback.
- **Settings**: edit `settings` in `~/.config/herdr-app/mods/macos-notify/mod.json` (`alerts.blocked`, `alerts.done`, `summary`, `badge`).

## Built from

- Layout `floating` entry on a personal layout cloned from `main`:
  ```json
  "floating": [{ "id": "macos-notify", "content": { "mod": "macos-notify" }, "edge": "bottom", "align": "end" }]
  ```
- `mods/macos-notify/mod.json`: `{ "place": "none", "settings": { "alerts": { "blocked": true, "done": true }, "summary": true, "badge": true } }`.
- `mods/macos-notify/main.js`: `View` polling `agents()` every 500ms, calling `terminals()`, `focused()`, `window()`, `setBadge()`, `hc(["read", addr, "--lines", "80"])`, `readTextFile()`, and `exec()`.
- `mods/macos-notify/summary.js`: pure JS screen parser stripping ANSI codes, prompts, rules, tool traces, and status bars (supporting Antigravity CLI, Claude Code, Codex, etc.).
- `helper/`: `main.swift`, `Info.plist`, and `build.sh` compiling `HerdrNotify.app` into `~/.config/herdr-app/mods/macos-notify/bin/HerdrNotify.app`.

## Watch out

- **Security disclosure**: this mod reads recent terminal output via `hc read` (to build the notification summary) and runs external commands via `exec` (`open` to launch `HerdrNotify.app`, `terminal-notifier`, `/usr/bin/osascript`, and `~/.local/bin/herdr-app do agent.focus` on click). It makes no network requests. Tell the user before installing.
- **Building `HerdrNotify.app` (recommended for Herdr icon + best click-to-focus)**:
  1. Requires Xcode Command Line Tools (`swiftc` and `codesign`). Run `./helper/build.sh` to build `~/.config/herdr-app/mods/macos-notify/bin/HerdrNotify.app`.
  2. The first notification from `HerdrNotify.app` prompts macOS to allow notifications from **Herdr** (bundle ID `dev.herdr.macos-notify`). Click **Allow** (or enable it later in System Settings → Notifications).
  3. If `swiftc` is unavailable, users can skip building `HerdrNotify.app`; the mod automatically uses `terminal-notifier` (if installed) or `osascript`.
- **Layout setup**: never edit shipped `main.json`; clone it first (`layout.clone`) and add the `floating` block above.
- **macOS only**: on Linux/Windows, `init()` returns immediately and does nothing.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/macos-notify` exits `0`.
- `herdr-app status` reports the cloned layout and `"errors": []`.
- `~/.config/herdr-app/mods/macos-notify/bin/HerdrNotify.app` exists (when built with `./helper/build.sh`), and running `open -g -n ~/.config/herdr-app/mods/macos-notify/bin/HerdrNotify.app --args post "Antigravity · Finished" "project" "Summary test" '{"terminal":"t1"}' "t1" ~/.local/bin/herdr-app` displays a macOS banner with Herdr's icon.
- When an agent becomes `blocked`, the macOS Dock icon shows a numeric badge and a notification banner appears; clicking it focuses the agent in Herdr.
