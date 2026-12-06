import { type ExtensionReward, formatPercent, parsePercent } from "@board/contracts";
import { boardOrigin, readShop } from "../board";
import { applyPageLook } from "../look";
import { connected, getSettings, type Settings, setSettings } from "../store";

// The extension's settings: where the board is and its key (made in the board's Settings → Browser extension),
// which of its timed rewards a visit is bought as, how long Watch waits at the door, and — until it's
// connected — the pretend points and price it runs on. Every change is kept as it's made.

applyPageLook(`
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--font); }
#settings { max-width: 560px; margin: 0 auto; padding: 32px max(16px, env(safe-area-inset-left, 0px)) 48px; display: flex; flex-direction: column; gap: 18px; }
h1 { margin: 0; font-size: 1.4rem; font-weight: 800; }
h1 span { color: var(--text-dim); margin-right: 8px; }
section { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
h2 { margin: 0; font-size: 1rem; font-weight: 700; }
.note { margin: 0; font-size: 0.85rem; color: var(--text-2); }
.field { display: flex; flex-direction: column; gap: 5px; }
.field label { font-size: 0.8rem; font-weight: 700; color: var(--text-2); }
.field input, .field select { font: 500 0.92rem var(--font); color: var(--text); background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 8px; padding: 8px 10px; min-width: 0; }
.inline { display: flex; align-items: center; gap: 8px; }
.inline input { width: 90px; }
.actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.problem { margin: 0; font-size: 0.85rem; color: var(--danger-text); }
.ok { margin: 0; font-size: 0.85rem; color: var(--good-text); }
`);

const main = document.getElementById("settings")!;
const YOUTUBE = { origins: ["*://www.youtube.com/*"] };

let settings: Settings = await getSettings();
// The board's timed rewards, once it's been reached.
let rewards: ExtensionReward[] = [];
let message: { text: string; kind: "problem" | "ok" } | null = null;

async function save(next: Settings): Promise<void> {
  settings = next;
  await setSettings(next);
}

// An element with its properties set and its children in it — the page is small enough not to want more.
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function field(label: string, input: HTMLInputElement | HTMLSelectElement, after?: string): HTMLElement {
  input.id = `f-${label.toLowerCase().replace(/\W+/g, "-")}`;
  const box = el("div", { className: "field" }, el("label", { htmlFor: input.id }, label));
  box.append(after ? el("div", { className: "inline" }, input, after) : input);
  return box;
}

async function connect(server: string, key: string): Promise<void> {
  const origin = boardOrigin(server);
  if (!origin) {
    message = { text: "That isn't a web address. It starts with https://", kind: "problem" };
    return render();
  }
  if (!key.trim()) {
    message = { text: "Paste the key from the board's Settings → Browser extension.", kind: "problem" };
    return render();
  }
  // Firefox asks once to let the extension reach this one address, and nothing else.
  const allowed = await browser.permissions.request({ origins: [`${origin}/*`] });
  if (!allowed) {
    message = { text: "The extension can't reach the board without your OK.", kind: "problem" };
    return render();
  }
  const shop = await readShop({ server: origin, key: key.trim() });
  if ("problem" in shop) {
    message = {
      text: shop.problem === "unreachable" ? "Can't reach a board at that address." : "The board turned that key away. Make a new one in its Settings.",
      kind: "problem",
    };
    return render();
  }
  rewards = shop.rewards;
  if (rewards.length === 0) {
    message = { text: "The board has no timed reward yet. Make one in its shop, priced per minute.", kind: "problem" };
    return render();
  }
  const rewardId = rewards.some((r) => r.id === settings.rewardId) ? settings.rewardId : rewards[0].id;
  await save({ ...settings, server: origin, key: key.trim(), rewardId });
  message = { text: "Connected.", kind: "ok" };
  render();
}

function boardSection(): HTMLElement {
  const server = el("input", { type: "url", value: settings.server, placeholder: "https://board.example.com", autocomplete: "off" });
  const key = el("input", { type: "password", value: settings.key, autocomplete: "off" });
  const go = el("button", { type: "button", className: "btn-primary", textContent: connected(settings) ? "Connect again" : "Connect" });
  const run = () => void connect(server.value, key.value);
  go.addEventListener("click", run);
  for (const input of [server, key]) input.addEventListener("keydown", (e) => e.key === "Enter" && run());

  const section = el(
    "section",
    {},
    el("h2", { textContent: "The board" }),
    el("p", { className: "note", textContent: "Make a key in the board's Settings → Browser extension, then put the board's address and the key here." }),
    field("Address", server),
    field("Key", key),
  );
  const actions = el("div", { className: "actions" }, go);
  if (connected(settings)) {
    const disconnect = el("button", { type: "button", className: "ghost-btn", textContent: "Disconnect" });
    disconnect.addEventListener("click", async () => {
      await save({ ...settings, server: "", key: "", rewardId: "" });
      rewards = [];
      message = null;
      render();
    });
    actions.append(disconnect);
  }
  section.append(actions);
  if (message) section.append(el("p", { className: message.kind, textContent: message.text }));

  if (connected(settings) && rewards.length > 0) {
    const pick = el("select");
    for (const r of rewards) pick.append(el("option", { value: r.id, textContent: `${r.emoji} ${r.name} · ${formatPercent(Math.round(r.hourly / 60))} a minute`, selected: r.id === settings.rewardId }));
    pick.addEventListener("change", () => void save({ ...settings, rewardId: pick.value }));
    section.append(field("Videos are bought as", pick));
  }
  return section;
}

function doorSection(): HTMLElement {
  const seconds = el("input", { type: "number", min: "0", max: "60", step: "1", value: String(settings.waitSeconds) });
  seconds.addEventListener("change", () => {
    const value = Math.max(0, Math.min(60, Math.round(Number(seconds.value) || 0)));
    seconds.value = String(value);
    void save({ ...settings, waitSeconds: value });
  });
  return el("section", {}, el("h2", { textContent: "The door" }), field("Watch unlocks after", seconds, "seconds"));
}

function pretendSection(): HTMLElement {
  const percent = (value: number, onChange: (v: number) => void) => {
    const input = el("input", { type: "text", inputMode: "decimal", value: String(value / 1000) });
    input.addEventListener("change", () => {
      const parsed = parsePercent(input.value);
      if (parsed === null) input.value = String(value / 1000);
      else onChange(parsed);
    });
    return input;
  };
  return el(
    "section",
    {},
    el("h2", { textContent: "Pretend points" }),
    el("p", { className: "note", textContent: "Until the board is connected, the door and the bill use these." }),
    field("Points", percent(settings.pretendBalance, (v) => void save({ ...settings, pretendBalance: v })), "%"),
    field("A minute costs", percent(settings.pretendPerMinute, (v) => void save({ ...settings, pretendPerMinute: Math.max(1, v) })), "%"),
  );
}

async function youTubeSection(): Promise<HTMLElement | null> {
  if (await browser.permissions.contains(YOUTUBE)) return null;
  const allow = el("button", { type: "button", className: "btn-primary", textContent: "Allow on YouTube" });
  allow.addEventListener("click", async () => {
    if (await browser.permissions.request(YOUTUBE)) render();
  });
  return el("section", {}, el("h2", { textContent: "YouTube" }), el("p", { className: "note", textContent: "Firefox hasn't let the extension onto YouTube yet." }), allow);
}

async function render(): Promise<void> {
  const youTube = await youTubeSection();
  main.replaceChildren(
    el("h1", {}, el("span", { textContent: "[✓]" }), "The Board"),
    ...(youTube ? [youTube] : []),
    boardSection(),
    doorSection(),
    ...(connected(settings) ? [] : [pretendSection()]),
  );
}

// Connected already: list the rewards to pick from, without saying anything.
if (connected(settings)) {
  const shop = await readShop(settings);
  if (!("problem" in shop)) rewards = shop.rewards;
}
void render();
