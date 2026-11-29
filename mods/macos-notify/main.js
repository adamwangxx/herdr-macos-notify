// Replaces the shipped `toast` mod to forward Herdr notifications to macOS
// Notification Center via `terminal-notifier` (with automatic `osascript`
// fallback), while keeping Herdr's in-app toast UI.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  props,
  closeOverlay,
  run,
  theme,
  exec,
  checking,
  home,
  window,
  shared,
  setShared,
} from "herdr";

const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };
const NOTIFIER_CANDIDATES = [
  "terminal-notifier",
  "/opt/homebrew/bin/terminal-notifier",
  "/usr/local/bin/terminal-notifier",
];
// Set to true to only send macOS banners when Herdr is not the active window.
const ONLY_WHEN_INACTIVE = false;

const sh = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";

async function sendViaTerminalNotifier(args) {
  for (const bin of NOTIFIER_CANDIDATES) {
    try {
      const res = await exec(bin, args);
      return { found: true, bin, res };
    } catch {
      // Binary not found at this path; try next candidate.
    }
  }
  return { found: false, bin: null, res: null };
}

async function promptNotifierAuthOnce(bin, title, body) {
  if (shared("macos_notify.auth_prompted")) return;
  setShared("macos_notify.auth_prompted", true);
  try {
    await exec("/bin/sh", [
      "-c",
      'p="$(command -v "$1" 2>/dev/null || printf "%s" "$1")"; real="$(readlink -f "$p" 2>/dev/null || printf "%s" "$p")"; app="${real%/Contents/MacOS/*}"; [ -d "$app" ] && [ "${app##*.}" = "app" ] && open -n "$app" --args -title "$2" -message "$3"',
      "sh",
      bin,
      title || "Herdr",
      body || "Please allow notifications for Herdr.",
    ]);
  } catch {}
}

async function sendViaOsascript(title, body) {
  await exec("/usr/bin/osascript", [
    "-e", "on run {t, b}",
    "-e", "display notification b with title t",
    "-e", "end run",
    "--",
    title || "Herdr",
    body || title,
  ]);
}

export default class MacosNotify extends View {
  init(_props, cx) {
    if (checking()) return;
    if (window()?.platform !== "macos") return;
    if (ONLY_WHEN_INACTIVE && window()?.active) return;

    const p = props() ?? {};
    const title = typeof p.title === "string" ? p.title.trim() : "";
    const body = typeof p.body === "string" ? p.body.trim() : "";
    if (!title && !body) return;

    const args = [
      "-title", title || "Herdr",
      "-message", body || title,
      "-activate", "dev.herdr.app",
      "-group", `herdr-${title || "notify"}`,
    ];

    if (p.action?.name) {
      const cmd = [
        sh(`${home()}/.local/bin/herdr-app`),
        "do",
        sh(p.action.name),
        sh(JSON.stringify(p.action.args ?? {})),
      ].join(" ");
      args.push("-execute", cmd);
    }

    cx.spawn(async () => {
      const { found, bin, res } = await sendViaTerminalNotifier(args);
      if (found && res?.code === 0) return;

      if (found && res && /not allowed|permission/i.test(`${res.stderr}\n${res.stdout}`)) {
        await promptNotifierAuthOnce(bin, title, body);
      }

      try {
        await sendViaOsascript(title, body);
      } catch (e) {
        console.log("macos-notify notification failed:", String(e));
      }
    });
  }

  render(_cx) {
    const t = theme();
    const p = props() ?? {};
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const text = (value) => p.fitHeight
      ? div().child(value)
      : div().truncate().child(typeof value === "string" ? value.split("\n", 1)[0] : value);

    return h_flex()
      .id("toast")
      .when(p.fitHeight, (el) => el.w_full().min_h(70).flex_none().py(12))
      .when(!p.fitHeight, (el) => el.size_full())
      .px(18)
      .gap(12)
      .items_center()
      .bg(t.popover)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => {
        if (p.action?.name) run(p.action.name, p.action.args ?? {});
        closeOverlay(p.overlay);
      })
      .child(p.icon ? image(p.icon).w(18).h(18).flex_none() : div().size(8).rounded(4).flex_none().bg(t[DOT[p.level] ?? "accent"]))
      .child(
        v_flex()
          .flex_1()
          .overflow_hidden()
          .child(text(login ? `${login[1]} needs a login: run` : p.title ?? "").font_semibold().text_size(13).text_color(t.foreground))
          .when(!login && Boolean(p.body), (el) => el.child(text(p.body).text_size(12).text_color(t.muted)))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(12).text_color(t.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(6).py(3).rounded(4).bg(t.raised)
              .text_size(12).text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      );
  }
}
