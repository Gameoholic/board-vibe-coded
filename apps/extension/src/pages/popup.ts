import { formatPercent } from "@board/contracts";
import { applyPageLook } from "../look";
import { ask, type PopupInfo } from "../messages";
import { perMinute } from "../money";
import { plate } from "../plate";

// The toolbar button (Extension Looks F1): your points, this visit, today, and what a minute costs.

applyPageLook(`
body { margin: 0; background: var(--surface); color: var(--text); font-family: var(--font); }
#popup { width: 260px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.rows { display: flex; flex-direction: column; gap: 6px; font-size: 0.88rem; }
.row { display: flex; justify-content: space-between; gap: 10px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.row b { color: var(--text); font-weight: 700; }
.row b.spent { color: var(--danger-text); }
.problem { margin: 0; font-size: 0.85rem; color: var(--danger-text); }
.foot { display: flex; justify-content: flex-end; border-top: 1px solid var(--border); padding-top: 8px; }
`);

const main = document.getElementById("popup")!;

function row(label: string, value: string, spent = false): HTMLElement {
  const el = document.createElement("div");
  el.className = "row";
  const name = document.createElement("span");
  name.textContent = label;
  const amount = document.createElement("b");
  amount.textContent = value;
  if (spent) amount.className = "spent";
  el.append(name, amount);
  return el;
}

const visits = (n: number) => (n === 1 ? "1 visit" : `${n} visits`);

function render(info: PopupInfo): void {
  const points = plate(info.pretend ? "Pretend points" : "Points", info.balance ?? 0);
  if (info.balance === null) points.value.textContent = "–";

  const rows = document.createElement("div");
  rows.className = "rows";
  if (info.visit) rows.append(row("This visit", `${info.visit.minutes} min · −${formatPercent(info.visit.cost)}`, info.visit.cost > 0));
  rows.append(row("Today", info.today.visits ? `${visits(info.today.visits)} · −${formatPercent(info.today.spent)}` : "Nothing yet", info.today.spent > 0));
  if (info.hourly !== null) rows.append(row("A minute", formatPercent(Math.round(perMinute(info.hourly)))));

  main.replaceChildren(points.root, rows);
  if (info.problem) {
    const problem = document.createElement("p");
    problem.className = "problem";
    problem.textContent = info.problem === "unreachable" ? "Can't reach the board." : "The board turned the extension away. Check its settings.";
    main.append(problem);
  }

  const foot = document.createElement("div");
  foot.className = "foot";
  const settings = document.createElement("button");
  settings.type = "button";
  settings.className = "ghost-btn";
  settings.textContent = "Settings";
  settings.addEventListener("click", () => {
    void browser.runtime.openOptionsPage();
    window.close();
  });
  foot.append(settings);
  main.append(foot);
}

const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
render(await ask({ type: "popup", tabId: tab?.id ?? null }));
