// Formats notification title, subtitle, and terminal screen summary
// for Antigravity CLI, Claude Code, Codex, and other terminal agents.

export const MESSAGE_MAX = 140;

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const RULE = /^[\s─━═╌┄\-_]+$/;
const PROMPT = /^\s*[>❯›$](?:\s|$)/;
const REPLY_MARKER = /^\s*[⏺•●]\s+(?![\w.-]+\()/;
const EDGES = /^[\s│┃║|╭╰╮╯>❯›●○◆⏺•*\-]+|[\s│┃║|╭╰╮╯]+$/g;

// Bottom chrome: Nerd Font icons, progress bars, token counters, tool logs, shortcut hints.
const CHROME = new RegExp(
  [
    "[\\uE000-\\uF8FF]",
    "[█▓▒░▊▋▌▍▎▏]{3,}",
    "\\b\\d+(?:\\.\\d+)?k\\/\\d+(?:\\.\\d+)?[kM]\\b",
    "\\d+(?:\\.\\d+)?%\\s*\\|",
    "^\\s*(?:[⏵✻※⎿]|\\[hc\\])",
    "^\\s*(?:[└├│]\\s*)?[✓✗○●◐◑◒◓⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⡿⣟⣯⣷⣾⣽⣻⢿]\\s+(?:Thought for|Ran\\s*\\(|Running\\s*\\(|Running command|Edited\\s+\\d+|Read\\s+\\d+|Searched|Listed|Wrote)",
    "^\\s*(?:[└├│]\\s*)?[✓✗]\\s+",
    "^\\s*[⋮:]\\s*\\d+\\/\\d+\\s+steps",
    "shift\\+tab|esc to |ctrl\\+[a-z] to|\\? for shortcuts|turn off (?:with|recaps)",
  ].join("|"),
  "i",
);

const CONFIRM_HINT = /(?:allow|approve|confirm|proceed|permission|yes\s*\/\s*no|\[y\/n\]|确认|允许|授权|继续)/i;
const CJK = /[\u3400-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/;

export function agentName(agent) {
  return agent.program?.name || agent.app || agent.title || agent.address || "Agent";
}

export function formatTitle(agent, status) {
  const label = status === "blocked" ? "Needs you" : "Finished";
  return `${agentName(agent)} · ${label}`;
}

// Shows "Space / Tab", omitting numeric default tab names ("1", "2") and duplicates.
export function formatSubtitle(agent) {
  const space = (agent.space_name ?? "").trim();
  const rawTab = (agent.tab_name ?? "").trim();
  const tab = rawTab && rawTab !== space && !/^\d+$/.test(rawTab) ? rawTab : "";
  if (space && tab) return `${space} / ${tab}`;
  return space || tab || "";
}

function splitLines(screen) {
  return (screen ?? "").replace(ANSI, "").split(/\r?\n/);
}

function cleanLine(line) {
  return line.replace(EDGES, "").replace(/\s+/g, " ").trim();
}

function isIgnorable(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (RULE.test(trimmed)) return true;
  if (CHROME.test(trimmed)) return true;
  const cleaned = cleanLine(trimmed);
  return !/[\p{L}\p{N}]/u.test(cleaned);
}

function joinWrapped(parts) {
  let out = "";
  for (const part of parts) {
    if (!part) continue;
    if (!out) {
      out = part;
      continue;
    }
    const prevChar = out[out.length - 1];
    const nextChar = part[0];
    out += CJK.test(prevChar) && CJK.test(nextChar) ? part : ` ${part}`;
  }
  return out;
}

export function truncate(text, max = MESSAGE_MAX) {
  if (!text || text.length <= max) return text ?? "";
  const slice = text.slice(0, max - 1);
  const spaceIdx = slice.lastIndexOf(" ");
  const cut = spaceIdx > max * 0.6 ? slice.slice(0, spaceIdx) : slice;
  return `${cut.replace(/[\s,;:.，；：。]+$/, "")}…`;
}

export function extractQuestion(screen) {
  const all = splitLines(screen);
  let fallback = null;
  for (let i = all.length - 1; i >= 0; i--) {
    const raw = all[i];
    if (isIgnorable(raw) || PROMPT.test(raw)) continue;
    const line = cleanLine(raw);
    if (line.length >= 4 && (line.endsWith("?") || line.endsWith("？"))) {
      return truncate(line);
    }
    if (!fallback && CONFIRM_HINT.test(line) && line.length >= 4) {
      fallback = truncate(line);
    }
  }
  return fallback;
}

export function extractReply(screen) {
  const all = splitLines(screen);
  let end = all.length - 1;

  // Walk up past bottom status bar, rules, prompts, and tool-execution traces.
  while (end >= 0 && (isIgnorable(all[end]) || PROMPT.test(all[end]))) {
    end--;
  }
  if (end < 0) return null;

  let start = end;
  while (start > 0) {
    const prev = all[start - 1];
    if (!prev.trim() || RULE.test(prev) || PROMPT.test(prev) || CHROME.test(prev)) break;
    start--;
    if (REPLY_MARKER.test(prev)) break;
  }

  const parts = [];
  for (let i = start; i <= end; i++) {
    const cleaned = cleanLine(all[i]);
    if (cleaned) parts.push(cleaned);
  }
  const text = joinWrapped(parts);
  return text ? truncate(text) : null;
}

export function buildNotification(agent, status, screen) {
  const title = formatTitle(agent, status);
  const subtitle = formatSubtitle(agent);
  const summary = status === "blocked"
    ? extractQuestion(screen) || extractReply(screen)
    : extractReply(screen);
  const fallbackBody = status === "blocked"
    ? "Waiting for your confirmation"
    : "Task finished";
  return {
    title,
    subtitle,
    body: summary || fallbackBody,
  };
}
