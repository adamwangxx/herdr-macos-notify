# herdr-macos-notify

Native macOS Notification Center alerts and Dock icon badge for [Herdr Desktop](https://herdr.dev).

- **Herdr native icon & click-to-focus**: ships a tiny Swift `HerdrNotify.app` helper (`UNUserNotificationCenter`) using Herdr's own icon — clicking a banner focuses the exact agent and brings Herdr to the front.
- **Terminal reply summary**: reads recent output via `hc read` to show the agent's actual question (`Needs you`) or reply summary (`Finished`) instead of generic status text, supporting Antigravity CLI, Claude Code, Codex, and more.
- **macOS Dock badge**: displays the count of `blocked` agents on Herdr's Dock icon (excluding sub-agents) and clears automatically when handled.
- **Zero-friction fallbacks**: automatically falls back to `terminal-notifier` or built-in `osascript` if `HerdrNotify.app` hasn't been built.
- **Non-intrusive**: mounts as an invisible `floating` block, leaving Herdr's built-in in-app toasts untouched.

![herdr-macos-notify preview](preview.png)

## Install in Herdr

Copy this prompt to your coding agent inside Herdr:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: herdr.dev/mods/adamwangxx/herdr-macos-notify
```

### Manual install

1. Copy `mods/macos-notify/` into `~/.config/herdr-app/mods/macos-notify/`.
2. Build the native macOS notifier (requires Xcode Command Line Tools for `swiftc`):
   ```bash
   ./helper/build.sh
   ```
3. Clone `main` layout (`herdr-app do layout.clone '{"name":"main","as":"macos-notify"}'`) and add to the layout root:
   ```json
   "floating": [
     { "id": "macos-notify", "content": { "mod": "macos-notify" }, "edge": "bottom", "align": "end" }
   ]
   ```

## Configuration

Customize behavior in `~/.config/herdr-app/mods/macos-notify/mod.json` under `"settings"`:

```json
{
  "place": "none",
  "settings": {
    "alerts": {
      "blocked": true,
      "done": true
    },
    "summary": true,
    "badge": true
  }
}
```
