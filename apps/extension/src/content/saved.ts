import { getSaved, type SavedVideo, setSaved, watch } from "../store";

// The saved-for-later list as YouTube's page uses it: kept in memory and in step with storage, so every
// button and the home section agree, in every tab, the moment one changes.

let list: SavedVideo[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export async function loadSaved(): Promise<void> {
  list = await getSaved();
  changed();
}
watch(["saved"], () => void loadSaved());

export const savedList = () => list;
export const isSaved = (id: string) => list.some((v) => v.id === id);

/** Calls `onChange` whenever the list changes. */
export const onSavedChange = (onChange: () => void) => listeners.add(onChange);

/** Saves a video (newest first), or takes it off the list if it's already there. */
export async function toggleSaved(video: Omit<SavedVideo, "savedAt">): Promise<void> {
  const fresh = await getSaved();
  const next = fresh.some((v) => v.id === video.id) ? fresh.filter((v) => v.id !== video.id) : [{ ...video, savedAt: Date.now() }, ...fresh];
  list = next;
  changed();
  await setSaved(next);
}
