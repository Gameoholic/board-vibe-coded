import { formatPercent } from "@board/contracts";
import { applyPageLook } from "../look";
import { ask } from "../messages";
import { countTo, drops, flinch, plate } from "../plate";
import type { Bill } from "../store";

// The bill (Extension Looks C4, the owner's pick): opened when a visit ends, it plays the points taking the hit.
// The counter drops in with weight, holds a beat, then drains to what's left while drops rain off it; only then
// the words — how long it was — and Done. The extension took the points itself; this is where you watch them go.

applyPageLook(`
html, body { height: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--font); }
#bill { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 24px; box-sizing: border-box; text-align: center; }
.plate { background: var(--surface); box-shadow: 0 18px 50px rgba(15, 23, 42, 0.22); padding: 22px 34px; min-width: 220px; }
.plate .corner { width: 20px; height: 20px; }
.plate-label { font-size: 0.8rem; }
.plate-value { font-size: 4.2rem; }
.words { display: flex; flex-direction: column; align-items: center; gap: 14px; }
.words p { margin: 0; font-size: 1.25rem; font-weight: 700; }
.words .sub { font-size: 0.95rem; font-weight: 500; color: var(--text-2); }
.words .btn-primary { padding: 11px 26px; font-size: 0.95rem; }
`);

const main = document.getElementById("bill")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
const minutesWords = (n: number) => (n === 1 ? "A minute of videos" : `${n} minutes of videos`);

async function close(): Promise<void> {
  const tab = await browser.tabs.getCurrent();
  if (tab?.id !== undefined) await browser.tabs.remove(tab.id);
  else window.close();
}

function words(line: string, sub?: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "words";
  const text = document.createElement("p");
  text.textContent = line;
  box.append(text);
  if (sub) {
    const small = document.createElement("p");
    small.className = "sub";
    small.textContent = sub;
    box.append(small);
  }
  const done = document.createElement("button");
  done.type = "button";
  done.className = "btn-primary";
  done.textContent = "Done";
  done.addEventListener("click", () => void close());
  box.append(done);
  return box;
}

async function play(bill: Bill): Promise<void> {
  document.title = minutesWords(bill.minutes);
  if (bill.problem) {
    main.append(
      words(
        minutesWords(bill.minutes),
        bill.problem === "unreachable" ? "Couldn't reach the board. They're paid as soon as it's back." : "The board didn't take them.",
      ),
    );
    return;
  }

  const points = plate("Points", bill.before);
  main.append(points.root);
  // The landing: it drops in from above and settles with a bounce.
  if (!reduced) {
    points.root.animate(
      [
        { transform: "translateY(-160%) scale(1.3)", opacity: 0 },
        { transform: "translateY(0) scale(1)", opacity: 1 },
      ],
      { duration: 560, easing: "cubic-bezier(.2,1.4,.4,1)" },
    );
  }
  await wait(900);

  // The hit: it drains while the drops fall, flinching as it starts and again as it lands.
  flinch(points.root, 1);
  const rain = reduced ? 0 : window.setInterval(() => drops(points.root, 2, 1.4), 70);
  await countTo(points.value, bill.before, bill.after, 1500);
  window.clearInterval(rain);
  flinch(points.root, 0.6);
  await wait(250);

  const after = words(minutesWords(bill.minutes), `−${formatPercent(bill.spent)}`);
  if (!reduced) after.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 300 });
  main.append(after);
}

const id = new URLSearchParams(location.search).get("id") ?? "";
const bill = await ask({ type: "bill", id });
if (bill) await play(bill);
else main.append(words("This bill is gone."));
