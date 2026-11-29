# herdr-macos-notify

A [Herdr](https://herdr.dev) mod that forwards Herdr agent alerts (`blocked`, `done`) and app notifications to macOS Notification Center via `terminal-notifier` (with zero-dependency `osascript` fallback), supporting click-to-activate and click-to-focus pane.

## Install in Herdr

Copy this prompt to your coding agent inside Herdr (after pushing to GitHub with the `herdr-mod` topic):

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: herdr.dev/mods/adamwangxx/herdr-macos-notify
```

Or install locally from this folder by copying `mods/macos-notify` into `~/.config/herdr-app/mods/macos-notify`, cloning `main` layout, and adding `"toast": "macos-notify"` to the cloned layout root.

## Prerequisites (recommended)

For click-to-focus support (`-activate` and `-execute`), install `terminal-notifier` and grant notification permission once:

```bash
brew install terminal-notifier
open -n "$(brew --prefix terminal-notifier)/terminal-notifier.app" --args -title "Herdr" -message "Please allow notifications"
terminal-notifier -diagnose
```

If `terminal-notifier` is not installed or not yet authorized, the mod automatically falls back to macOS built-in `osascript` notifications.

## Publishing to `herdr.dev/mods`

1. Capture a `preview.png` screenshot in the repo root (e.g. `herdr-app shot preview.png`).
2. Push this directory to a public GitHub repository.
3. Add the GitHub repository topic `herdr-mod`.
