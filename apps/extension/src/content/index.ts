import { startGate, onPage } from "./gate";
import { placeHomeSection } from "./homeSection";
import { addSaveButtons } from "./saveButtons";
import { loadSaved } from "./saved";
import { currentPage, onPageChange } from "./youtube";

// The extension on YouTube: the door in front of every video, a save button on every thumbnail, and the
// "Saved for later" section on the home page. Started as the page starts, so no video plays before the door.

// YouTube draws as it goes (and keeps drawing as lists scroll): new thumbnails get their button, and the home
// section finds its place once the grid exists — gathered into one pass a little after the page settles.
let pending = 0;
const settle = () => {
  if (pending) return;
  pending = window.setTimeout(() => {
    pending = 0;
    addSaveButtons();
    placeHomeSection(currentPage().kind === "home");
  }, 250);
};

startGate();
void loadSaved();
onPageChange((page) => {
  onPage(page);
  placeHomeSection(page.kind === "home");
  settle();
});
new MutationObserver(settle).observe(document.documentElement, { childList: true, subtree: true });
