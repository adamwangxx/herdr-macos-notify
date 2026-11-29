// Native macOS notifications for Herdr Desktop:
// - Uses HerdrNotify.app (native Swift UNUserNotificationCenter with Herdr's icon
//   and click-to-focus), falling back to terminal-notifier and osascript.
// - Reads recent terminal output via `hc read` for a concise question/reply summary.
// - Updates the macOS Dock icon badge with the number of blocked agents.
// - Mount as an invisible floating block in your layout so it stays alive and leaves
//   Herdr's built-in in-app toasts untouched.

import { View, div } from "gpui-kit";
import {
  agents,
  appHome,
  checking,
  exec,
  focused,
  hc,
  home,
  readTextFile,
  setBadge,
  terminals,
  window,
} from "herdr";
import { buildNotification } from "./summary.js";

const DEFAULT_SETTINGS = {
  alerts: { blocked: true, done: true },
  summary: true,
  badge: true,
};

const BUSY = new Set(["working", "blocked"]);
const CHECK_MS = 500;
const SCREEN_LINES = 80;

const NOTIFIER_CANDIDATES = [
  "terminal-notifier",
  "/opt/homebrew/bin/terminal-notifier",
  "/usr/local/bin/terminal-notifier",
];

const sh = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";

// $1 HerdrNotify.app, $2 title, $3 subtitle, $4 body, $5 targetJson, $6 threadId, $7 herdrAppPath
const HELPER_SCRIPT = `
[ -d "$1" ] || exit 127
exec open -g -n "$1" --args post "$2" "$3" "$4" "$5" "$6" "$7"
`;

function isLookingAt(agent) {
  if (!window()?.active) return false;
  return focused()?.tab === agent.tab;
}

async function loadSettings() {
  try {
    const raw = await readTextFile(`${appHome()}/mods/macos-notify/mod.json`);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw)?.settings ?? {};
    return {
      alerts: {
        blocked: parsed.alerts?.blocked !== false,
        done: parsed.alerts?.done !== false,
      },
      summary: parsed.summary !== false,
      badge: parsed.badge !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

async function sendViaHelper(helperApp, title, subtitle, body, targetJson, threadId, herdrPath) {
  try {
    const res = await exec("/bin/sh", [
      "-c",
      HELPER_SCRIPT,
      "sh",
      helperApp,
      title,
      subtitle,
      body,
      targetJson,
      threadId,
      herdrPath,
    ]);
    return res.code === 0;
  } catch {
    return false;
  }
}

async function sendViaTerminalNotifier(title, subtitle, body, targetJson, threadId, herdrPath) {
  const args = [
    "-title", title,
    "-message", body,
    "-activate", "dev.herdr.app",
    "-group", `herdr-${threadId}`,
    "-execute", `${sh(herdrPath)} do agent.focus ${sh(targetJson)}`,
  ];
  if (subtitle) {
    args.push("-subtitle", subtitle);
  }
  for (const bin of NOTIFIER_CANDIDATES) {
    try {
      const res = await exec(bin, args);
      if (res.code === 0) return true;
      return false;
    } catch {
      // Binary not at this path; try next candidate.
    }
  }
  return false;
}

async function sendViaOsascript(title, subtitle, body) {
  await exec("/usr/bin/osascript", [
    "-e", "on run argv",
    "-e", "display notification (item 3 of argv) with title (item 1 of argv) subtitle (item 2 of argv)",
    "-e", "end run",
    "--",
    title,
    subtitle,
    body,
  ]);
}

export default class MacosNotify extends View {
  init(_props, cx) {
    if (checking()) return;
    if (window()?.platform !== "macos") return;

    this.settings = DEFAULT_SETTINGS;
    this.badge = null;
    this.helperApp = `${appHome()}/mods/macos-notify/bin/HerdrNotify.app`;
    this.herdrPath = `${home()}/.local/bin/herdr-app`;

    const initial = agents();
    this.seen = new Map(initial.map((a) => [a.address, a.status]));
    this.updateBadge(initial, this.subAgentSet());

    cx.spawn(async () => {
      this.settings = await loadSettings();
      this.updateBadge(agents(), this.subAgentSet());
    });

    cx.timer.every(CHECK_MS, () => this.check());
  }

  subAgentSet() {
    return new Set(terminals().filter((t) => t?.parent).map((t) => t.address));
  }

  updateBadge(current, subAgents) {
    if (!this.settings.badge) {
      if (this.badge !== null) {
        this.badge = null;
        setBadge(null);
      }
      return;
    }
    const blocked = current.filter((a) => a.status === "blocked" && !subAgents.has(a.address)).length;
    const next = blocked > 0 ? String(blocked) : null;
    if (next === this.badge) return;
    this.badge = next;
    setBadge(next);
  }

  check() {
    const current = agents();
    const subAgents = this.subAgentSet();
    this.updateBadge(current, subAgents);

    const live = new Set();
    for (const a of current) {
      live.add(a.address);
      const before = this.seen.get(a.address);
      this.seen.set(a.address, a.status);

      if (before === a.status || subAgents.has(a.address)) continue;

      if (a.status === "blocked") {
        if (this.settings.alerts.blocked) {
          this.post(a, "blocked");
        }
        continue;
      }

      if ((a.status === "done" || a.status === "idle") && BUSY.has(before) && !isLookingAt(a)) {
        if (this.settings.alerts.done) {
          this.post(a, "done");
        }
      }
    }

    for (const address of this.seen.keys()) {
      if (!live.has(address)) this.seen.delete(address);
    }
  }

  async readScreen(address) {
    if (!this.settings.summary) return "";
    try {
      const res = await hc(["read", address, "--lines", String(SCREEN_LINES)]);
      return res?.code === 0 ? res.stdout : "";
    } catch {
      return "";
    }
  }

  async post(agent, status) {
    const screen = await this.readScreen(agent.address);
    const { title, subtitle, body } = buildNotification(agent, status, screen);
    const targetJson = JSON.stringify({ terminal: agent.address });
    const threadId = agent.address;

    if (await sendViaHelper(this.helperApp, title, subtitle, body, targetJson, threadId, this.herdrPath)) {
      return;
    }
    if (await sendViaTerminalNotifier(title, subtitle, body, targetJson, threadId, this.herdrPath)) {
      return;
    }
    try {
      await sendViaOsascript(title, subtitle, body);
    } catch (e) {
      console.warn("macos-notify failed:", String(e));
    }
  }

  render() {
    return div();
  }
}
