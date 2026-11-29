# macos-notify

Replaces Herdr's shipped `toast` overlay so agent attention alerts (`blocked`, `done`) and app notifications also appear as native macOS Notification Center banners, while preserving Herdr's in-app corner toast card.

![macos-notify](preview.png)

## What you see

- Inside Herdr: the same corner toast card as the shipped `toast` mod (status dot or icon, bold title, muted body, hover background, and `hc machine login` copy button when applicable).
- On macOS: a native Notification Center banner (`terminal-notifier`, falling back to `osascript`) showing the notification title and body.

## How it behaves

- **Working / Idle**: nothing opens.
- **Blocked / Done / Notify**: whenever Herdr opens its toast overlay on macOS, `MacosNotify.init()` forwards the notification to `terminal-notifier` (probing `terminal-notifier` on `PATH`, `/opt/homebrew/bin/terminal-notifier`, and `/usr/local/bin/terminal-notifier`).
- **Click-to-focus**: clicking the macOS banner activates `dev.herdr.app` and, when `props().action` is present, runs `~/.local/bin/herdr-app do <action.name> <action.args>` to focus the originating pane or agent.
- **Permission & fallback**: if `terminal-notifier` reports missing notification permission, the mod launches `terminal-notifier.app` once via `open -n ... --args ...` to trigger the macOS permission prompt (tracked via `shared("macos_notify.auth_prompted")`) and falls back to `/usr/bin/osascript` (`display notification`) so no alert is lost. If `terminal-notifier` is not installed, `osascript` is used automatically.
- **Optional background-only mode**: set `ONLY_WHEN_INACTIVE = true` at the top of `main.js` to suppress macOS banners while the Herdr window is active.

## Built from

- Layout root field: `"toast": "macos-notify"` on a personal layout cloned from `main` (e.g., `herdr-app do layout.clone '{"name":"main","as":"macos-notify"}'`).
- `mods/macos-notify/mod.json`: `{ "place": "none" }`.
- `mods/macos-notify/main.js`: `View` using `div`, `h_flex`, `v_flex`, `image`, and `herdr` helpers `props`, `closeOverlay`, `run`, `theme`, `exec`, `checking`, `home`, `window`, `shared`, `setShared`.
- External commands used via `exec`: `terminal-notifier`, `/bin/sh` + `open` (one-time permission prompt), `/usr/bin/osascript` (fallback), and `~/.local/bin/herdr-app` (via `terminal-notifier -execute` on banner click).

## Watch out

- **Security disclosure**: this mod runs external commands via `exec` (`terminal-notifier`, `/bin/sh` + `open`, `/usr/bin/osascript`, and `~/.local/bin/herdr-app`). Tell the user before installing.
- **macOS only**: non-macOS platforms skip system banners in `init()` and only render the in-app toast card.
- **Installing `terminal-notifier` (recommended for click-to-focus)**:
  1. Ask the user before running `brew install terminal-notifier` (if not already installed).
  2. Double-clicking `terminal-notifier.app` in Finder does nothing because `LSUIElement` is `true`. Trigger the macOS permission prompt once with:
     ```sh
     open -n "$(brew --prefix terminal-notifier)/terminal-notifier.app" --args -title "Herdr" -message "Please allow notifications"
     ```
  3. Verify with `terminal-notifier -diagnose` (`authorization: authorized`).
- **Layout setup**: never edit shipped `main.json`; clone it first (`layout.clone`) and add `"toast": "macos-notify"` to the root object of the cloned layout.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/macos-notify` exits `0`.
- `herdr-app status` reports the cloned layout and `"errors": []`.
- `terminal-notifier -diagnose` shows `authorization: authorized` (or `osascript` delivers a banner when `terminal-notifier` is absent).
- When a background agent enters `blocked` or `done`, a macOS Notification Center banner appears and clicking it brings `Herdr.app` to the front and focuses the target pane.
