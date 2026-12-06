import { z } from "zod";
import {
  BLOCK_NOTE_MAX,
  DESCRIPTION_MAX,
  EMOJI_MAX,
  ESTIMATE_MAX,
  GameItemId,
  HexColor,
  MINUTES_MAX,
  LABEL_MAX,
  QTY_MAX,
  RewardKind,
  Section,
  StreakMatcher,
  StreakMode,
  StreakSince,
  StreakType,
  StreakView,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  TEXT_MAX,
  TierDef,
  Timer,
} from "./domain.js";
import { BackupSettings, BoosterSettings, BountySettings, FreezerSettings, PeriodKindSchema, SaleSettings, TaskSchedule, WindDown } from "./period.js";
import { PIECES_MAX } from "./pieces.js";
import { Points } from "./points.js";
import { EffortId, PointsFormula, PointsSource } from "./pointsFormula.js";

// Request bodies, validated at the API trust boundary. Never trust a raw body — every route parses
// through one of these before the command layer sees it.

export const CreateTaskBody = z
  .object({
    sectionId: z.string().min(1),
    type: TaskType,
    text: z.string().trim().min(1).max(TEXT_MAX),
    points: Points.optional(),
    estimate: z.string().trim().max(ESTIMATE_MAX).optional(),
    estimateMinutes: z.number().nonnegative().max(MINUTES_MAX).optional(),
    estimateEffort: EffortId.optional(),
    pointsSource: PointsSource.optional(),
    description: z.string().trim().max(DESCRIPTION_MAX).optional(),
    tiers: z.array(TierDef).min(1).optional(),
    // Optional box count for a checkbox task (absent ≡ 1, a plain checkbox).
    count: z.number().int().min(1).max(QTY_MAX).optional(),
    // Optional per-box scheduled times (see domain Task.schedule).
    schedule: TaskSchedule.optional(),
    // How much it matters, for a type that takes a priority (see canPrioritise); absent ≡ low.
    priority: TaskPriority.optional(),
  })
  .refine((b) => b.type === "tiered" || b.points !== undefined, {
    message: "non-tiered tasks require points",
    path: ["points"],
  })
  .refine((b) => b.type !== "tiered" || (b.tiers?.length ?? 0) > 0, {
    message: "tiered tasks require tiers",
    path: ["tiers"],
  })
  .refine((b) => b.type !== "once" || b.count === undefined, {
    message: "one-time tasks don't support a box count",
    path: ["count"],
  })
  .refine((b) => b.type !== "once" || b.schedule === undefined, {
    message: "one-time tasks don't support scheduled times",
    path: ["schedule"],
  });
export type CreateTaskBody = z.infer<typeof CreateTaskBody>;

// A task PATCH is a union of independent edits; each field is optional and applied if present.
export const PatchTaskBody = z.object({
  done: z.boolean().optional(),
  activeTier: z.number().int().nullable().optional(),
  progress: z.number().int().nonnegative().optional(),
  text: z.string().trim().min(1).max(TEXT_MAX).optional(),
  points: Points.optional(),
  estimate: z.string().trim().max(ESTIMATE_MAX).nullable().optional(),
  // Nullable so a patch can clear the estimate (null → no minutes); absent leaves it untouched.
  estimateMinutes: z.number().nonnegative().max(MINUTES_MAX).nullable().optional(),
  estimateEffort: EffortId.nullable().optional(),
  pointsSource: PointsSource.optional(),
  // Nullable so a patch can clear it (null → no description); absent leaves it untouched.
  description: z.string().trim().max(DESCRIPTION_MAX).nullable().optional(),
  tiers: z.array(TierDef).min(1).optional(),
  count: z.number().int().min(1).max(QTY_MAX).optional(),
  // Full per-box schedule array (absent leaves it untouched); an all-unscheduled array clears it.
  schedule: TaskSchedule.optional(),
  timer: Timer.nullable().optional(),
  // Prune (true) or unprune (false) — hidden until its tab's next day/week (see BoardStore.setPruned).
  pruned: z.boolean().optional(),
  // Move it to a Status band. `blocker` says why a blocked one waits — a note and/or the task it's
  // waiting on — so it's only meaningful with status "blocked".
  status: TaskStatus.optional(),
  blocker: z
    .object({
      note: z.string().trim().max(BLOCK_NOTE_MAX).optional(),
      taskId: z.string().min(1).optional(),
    })
    .optional(),
  // How much it matters among its tab's tasks — only for a task that takes one (see canPrioritise).
  priority: TaskPriority.optional(),
  // Tuck it inside another task as a piece, or (null) take a piece out into its tab's list again.
  parentId: z.string().min(1).nullable().optional(),
  // Freeze it into its tab's Freezer (true), or thaw it back out (false) — see BoardStore.setFrozen.
  frozen: z.boolean().optional(),
}).refine((b) => b.blocker === undefined || b.status === "blocked", {
  message: "a blocker only goes with status blocked",
  path: ["blocker"],
});
export type PatchTaskBody = z.infer<typeof PatchTaskBody>;

// Break a task down: the names of the pieces typed in one go, in order (see pieces.ts for what they're
// worth). Bounded like a box count, so one body can't ask for thousands.
export const BreakDownBody = z.object({
  texts: z.array(z.string().trim().min(1).max(TEXT_MAX)).min(1).max(PIECES_MAX),
});
export type BreakDownBody = z.infer<typeof BreakDownBody>;

// Create a group over a contiguous run of a section's items (a board tab's tasks or a shop tab's
// rewards). `itemIds` is the initial membership (server checks they exist, belong to the section,
// are ungrouped, and are contiguous in the current order). Relabeled via PATCH.
export const CreateGroupBody = z.object({
  sectionId: z.string().min(1),
  label: z.string().trim().max(LABEL_MAX),
  itemIds: z.array(z.string().min(1)).min(1),
});
export type CreateGroupBody = z.infer<typeof CreateGroupBody>;

export const PatchGroupBody = z.object({
  label: z.string().trim().max(LABEL_MAX).optional(),
  addItemIds: z.array(z.string().min(1)).optional(),
  removeItemIds: z.array(z.string().min(1)).optional(),
});
export type PatchGroupBody = z.infer<typeof PatchGroupBody>;

export const RecolorSectionBody = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "color must be a hex string like #6366f1"),
});
export type RecolorSectionBody = z.infer<typeof RecolorSectionBody>;

export const ReorderBody = z.object({ orderedIds: z.array(z.string()).min(1) });
export type ReorderBody = z.infer<typeof ReorderBody>;

export const CreateStreakBody = z.object({
  sectionId: z.string().min(1),
  name: z.string().trim().min(1).max(TEXT_MAX),
  type: StreakType,
  mode: StreakMode,
  since: StreakSince.default("created"),
  matcher: StreakMatcher,
});
export type CreateStreakBody = z.infer<typeof CreateStreakBody>;

// Each field optional and applied if present, mirroring PatchTaskBody's independent-edits shape.
export const PatchStreakBody = z.object({
  name: z.string().trim().min(1).max(TEXT_MAX).optional(),
  type: StreakType.optional(),
  mode: StreakMode.optional(),
  since: StreakSince.optional(),
  // Backfilled starting count + record-best floor, patched on their own from the Settings backfill list.
  legacy: z.number().int().min(0).optional(),
  legacyBest: z.number().int().min(0).optional(),
  matcher: StreakMatcher.optional(),
});
export type PatchStreakBody = z.infer<typeof PatchStreakBody>;

// Board settings are edited as a partial patch — each present field replaces that knob, the rest hold.
export const PatchSettingsBody = z.object({
  timeZone: z.string().trim().min(1).max(100).optional(),
  dayStartMinutes: z.number().int().min(0).max(1439).optional(),
  weekStartDay: z.number().int().min(0).max(6).optional(),
  weekStartMinutes: z.number().int().min(0).max(1439).optional(),
  // The client sends the whole windDown object (patchSettings shallow-merges, so a partial would drop
  // the untouched knobs); WindDown's own defaults fill any field the client happens to omit.
  windDown: WindDown.optional(),
  // Whole formula object (patchSettings shallow-merges the top-level patch, so a partial would drop the
  // untouched half); its own defaults fill anything omitted.
  pointsFormula: PointsFormula.optional(),
  // Whole objects, like windDown.
  bounty: BountySettings.optional(),
  freezer: FreezerSettings.optional(),
  backup: BackupSettings.optional(),
  booster: BoosterSettings.optional(),
  sale: SaleSettings.optional(),
});
export type PatchSettingsBody = z.infer<typeof PatchSettingsBody>;

// Change the points formula, optionally rebalancing existing builder-sourced task points to match.
// `rebalance: false` saves the formula for future tasks only. The confirm dialog previews the effect
// via BoardStore.previewFormula first (a dry run), then applies with the owner's choice.
export const ApplyFormulaBody = z.object({
  formula: PointsFormula,
  rebalance: z.boolean(),
});
export type ApplyFormulaBody = z.infer<typeof ApplyFormulaBody>;

// One value the formula change would move: a checkbox task (no tierIndex) or a specific tier.
export const FormulaChangeItem = z.object({
  taskId: z.string(),
  text: z.string(),
  tierIndex: z.number().int().nonnegative().optional(),
  tierLabel: z.string().optional(),
  oldPoints: Points,
  newPoints: Points,
});
export type FormulaChangeItem = z.infer<typeof FormulaChangeItem>;

// Dry-run result: every builder value that would move (with old→new), plus how many values are left
// untouched because they have no estimate or their % was manually overridden.
export const FormulaPreview = z.object({
  willUpdate: z.array(FormulaChangeItem),
  wontUpdateCount: z.number().int().nonnegative(),
});
export type FormulaPreview = z.infer<typeof FormulaPreview>;

// Roll (close-and-advance) the given period kind. The client only names the kind; the server owns the
// snapshot and the keys, since it's the sole authority on time and task state.
export const RollPeriodBody = z.object({ kind: PeriodKindSchema });
export type RollPeriodBody = z.infer<typeof RollPeriodBody>;

// A Bounty as a landed reel shows it: the task it landed on, what it multiplies, and other candidates'
// names to draw around it (display only).
export const RolledBounty = z.object({
  taskId: z.string(),
  text: z.string(),
  multiplier: z.number(),
  reel: z.array(z.string()),
});
export type RolledBounty = z.infer<typeof RolledBounty>;

// A week's reel while it has stops left: the task names on its spots, in order — a stop names one by its
// place — how many stops are left, and what a Bounty rolled on it now multiplies.
export const BountyReel = z.object({
  spots: z.array(z.string()),
  rolls: z.number().int().positive(),
  multiplier: z.number(),
});
export type BountyReel = z.infer<typeof BountyReel>;

// The open week's Bounties still to win, the rerolls left (the week's free ones and any bought), and its
// reel while a Bounty is still to roll (GET /api/bounty; a week's recap; a reroll's answer).
export const BountyStatus = z.object({
  bounties: z.array(RolledBounty),
  rerollsLeft: z.number().int().nonnegative(),
  reel: BountyReel.nullable().default(null),
});
export type BountyStatus = z.infer<typeof BountyStatus>;

// Roll a Bounty on the spot the week's reel stopped on, by its place on the reel.
export const RollBountyBody = z.object({ spot: z.number().int().nonnegative() });
export type RollBountyBody = z.infer<typeof RollBountyBody>;

// A stop's answer: the Bounty it rolled, with the week's Bounties as they now stand.
export const BountyStopped = BountyStatus.extend({ rolled: RolledBounty });
export type BountyStopped = z.infer<typeof BountyStopped>;

// A week's Booster hand as the recap and a pick show it: how many cards are face down, the tasks among them
// (sorted by name — which card holds which stays the server's until it's picked), how many to pick, what's
// been picked (the card, its task, what it adds), and — once every pick is made — each card's task, in the
// order dealt, so the rest can be turned over.
export const BoosterPick = z.object({
  card: z.number().int().nonnegative(),
  taskId: z.string(),
  text: z.string(),
  amount: Points,
});
export type BoosterPick = z.infer<typeof BoosterPick>;

export const BoosterHand = z.object({
  cards: z.number().int().nonnegative(),
  names: z.array(z.string()),
  picks: z.number().int().nonnegative(),
  picked: z.array(BoosterPick),
  revealed: z.array(z.string()).nullable(),
});
export type BoosterHand = z.infer<typeof BoosterHand>;

// The open week's Booster hand (GET /api/booster) — null when none was dealt or Boosters are off — and the
// Booster rerolls bought and not yet used.
export const BoosterStatus = z.object({ hand: BoosterHand.nullable(), rerollsLeft: z.number().int().nonnegative().default(0) });
export type BoosterStatus = z.infer<typeof BoosterStatus>;

// Reroll one of this week's Boosters: the hand is dealt again without it, to pick one more.
export const RerollBoosterBody = z.object({ taskId: z.string().min(1) });
export type RerollBoosterBody = z.infer<typeof RerollBoosterBody>;

// Pick one card of this week's Booster hand, by its place in the hand.
export const PickBoosterBody = z.object({ card: z.number().int().nonnegative() });
export type PickBoosterBody = z.infer<typeof PickBoosterBody>;

// The saved backups (GET /api/backups), newest first — each named by its file — and when the next one
// falls due (null while they're off). Times are the real clock's, never the debug clock's.
export const BackupSlot = z.object({
  name: z.string(),
  takenAt: z.string(),
  bytes: z.number().int().nonnegative(),
});
export type BackupSlot = z.infer<typeof BackupSlot>;

export const BackupList = z.object({
  slots: z.array(BackupSlot),
  nextAt: z.string().nullable(),
});
export type BackupList = z.infer<typeof BackupList>;

// A backup's board as it was saved (GET /api/backups/:name): its tabs, tasks and streaks — streaks counted
// as of when it was taken — and the points it held to spend.
export const BackupPreview = z.object({
  takenAt: z.string(),
  sections: z.array(Section),
  tasks: z.array(Task),
  streaks: z.array(StreakView),
  points: Points,
});
export type BackupPreview = z.infer<typeof BackupPreview>;

// Reroll one of this week's Bounties: it stops being one, and a new reel is dealt without it, good for one stop.
export const RerollBountyBody = z.object({ taskId: z.string().min(1) });
export type RerollBountyBody = z.infer<typeof RerollBountyBody>;

// One day of a recap: per tab (in the tab's own colour), how many tasks came out of the day ahead and
// what its ticks earned there (net, at the boost each was paid at — an untick of an earlier win counts
// against it); what the day earned and lost in all; and each purchase it made.
export const RecapTab = z.object({
  sectionId: z.string(),
  name: z.string(),
  color: HexColor,
  cleared: z.number().int().nonnegative(),
  earned: z.number().int(),
});
export type RecapTab = z.infer<typeof RecapTab>;

// `minutes` on a timed reward's: how long was bought.
export const RecapPurchase = z.object({ name: z.string(), emoji: z.string(), cost: Points, minutes: z.number().int().positive().optional() });
export type RecapPurchase = z.infer<typeof RecapPurchase>;

export const RecapDay = z.object({
  dayKey: z.string(),
  tabs: z.array(RecapTab),
  earned: z.number().int(),
  lost: Points,
  purchases: z.array(RecapPurchase),
});
export type RecapDay = z.infer<typeof RecapDay>;

// A streak at the start of the week (null when it's newer, or the week began before starts were
// recorded) and at its end — each as the week's start, and the next one's, froze it.
export const RecapStreak = z.object({
  streakId: z.string(),
  name: z.string(),
  type: StreakType,
  start: z.number().int().nonnegative().nullable(),
  end: z.number().int().nonnegative(),
});
export type RecapStreak = z.infer<typeof RecapStreak>;

// A task whose frost grew at the week's close: its frost before and after (in points — what it adds), how
// full it now is and was (0 to 1), and whether it's Subzero — `subzeroNow` when this close made it so.
export const RecapFrost = z.object({
  taskId: z.string(),
  name: z.string(),
  from: Points,
  to: Points,
  fillFrom: z.number(),
  fillTo: z.number(),
  subzero: z.boolean(),
  subzeroNow: z.boolean(),
});
export type RecapFrost = z.infer<typeof RecapFrost>;

// A task the week's close froze, and the whole days it had waited.
export const RecapFrozen = z.object({ taskId: z.string(), name: z.string(), waited: z.number().int().nonnegative() });
export type RecapFrozen = z.infer<typeof RecapFrozen>;

// A task still blocked as the week closes, for the recap to ask whether it stays that way: why — its note,
// and the task it waits on (its id, so it can be blocked on it again, and its name) — the task it's a piece
// of, and the whole days it's been blocked.
export const RecapBlocked = z.object({
  taskId: z.string(),
  name: z.string(),
  of: z.string().optional(),
  note: z.string().optional(),
  waitsOn: z.object({ taskId: z.string(), name: z.string() }).optional(),
  days: z.number().int().nonnegative(),
});
export type RecapBlocked = z.infer<typeof RecapBlocked>;

// Recap returned after a roll: the closed period day by day (one day for a day; each day of a week),
// its totals, and — for a week — its streaks from start to end, the frost its close banked, the tasks it
// froze, the tasks still blocked, the next week's Bounty reel, and its Booster hand.
export const PeriodRecap = z.object({
  kind: PeriodKindSchema,
  periodKey: z.string(),
  days: z.array(RecapDay),
  earned: z.number().int(),
  lost: Points,
  streaks: z.array(RecapStreak),
  frost: z.array(RecapFrost).default([]),
  frozen: z.array(RecapFrozen).default([]),
  blocked: z.array(RecapBlocked).default([]),
  // A week close deals the next week's Bounty reel: its Bounties as the close leaves them — the reel to
  // stop, none rolled yet (null when they're off, and for a day). `bountyEmpty`: they're on, but nothing
  // was on ice to roll.
  bounty: BountyStatus.nullable().default(null),
  bountyEmpty: z.boolean().default(false),
  // A week close deals the next week's Booster hand (none when they're off or there's nothing to deal).
  booster: BoosterHand.nullable().default(null),
});
export type PeriodRecap = z.infer<typeof PeriodRecap>;

export const StreakReorderBody = z.object({
  sectionId: z.string().min(1),
  orderedIds: z.array(z.string()).min(1),
});
export type StreakReorderBody = z.infer<typeof StreakReorderBody>;

// ---- Shop ----
// A shop section's colour is the client's pick (from its palette); the server only validates it.
export const CreateShopSectionBody = z.object({
  name: z.string().trim().min(1).max(LABEL_MAX),
  color: HexColor,
});
export type CreateShopSectionBody = z.infer<typeof CreateShopSectionBody>;

export const PatchShopSectionBody = z.object({
  name: z.string().trim().min(1).max(LABEL_MAX).optional(),
  color: HexColor.optional(),
});
export type PatchShopSectionBody = z.infer<typeof PatchShopSectionBody>;

// A reward's cost is integer thousandths-of-a-percent like every point value, and must be positive —
// a free reward would be a purchase that spends nothing.
const RewardCost = Points.refine((n) => n > 0, "cost must be positive");

// A reward's kind is set when it's made (like a task's type): a "game" reward names the item it gives, and
// no other kind does. Without `onSale`, the weekend sale takes a repeatable reward and nothing else. Only a
// repeatable reward can be `timed` — paid for by the time it takes, its cost being for an hour.
export const CreateRewardBody = z
  .object({
    shopSectionId: z.string().min(1),
    name: z.string().trim().min(1).max(TEXT_MAX),
    emoji: z.string().trim().min(1).max(EMOJI_MAX),
    cost: RewardCost,
    note: z.string().trim().max(DESCRIPTION_MAX).optional(),
    kind: RewardKind.default("repeatable"),
    item: GameItemId.optional(),
    onSale: z.boolean().optional(),
    timed: z.boolean().default(false),
  })
  .refine((b) => (b.kind === "game") === (b.item !== undefined), { message: "an Item reward needs an item, and only it has one" })
  .refine((b) => !b.timed || b.kind === "repeatable", { message: "only a repeatable reward can be timed" });
export type CreateRewardBody = z.infer<typeof CreateRewardBody>;

// A bundle of independent edits, like a task's: its definition (`timed` can change, a kind can't), and —
// apart from that — a timed reward's stopwatch (`null` resets it).
export const PatchRewardBody = z.object({
  name: z.string().trim().min(1).max(TEXT_MAX).optional(),
  emoji: z.string().trim().min(1).max(EMOJI_MAX).optional(),
  cost: RewardCost.optional(),
  // Nullable so a patch can clear the note; absent leaves it untouched.
  note: z.string().trim().max(DESCRIPTION_MAX).nullable().optional(),
  onSale: z.boolean().optional(),
  timed: z.boolean().optional(),
  timer: Timer.nullable().optional(),
});
export type PatchRewardBody = z.infer<typeof PatchRewardBody>;

// Buy a reward. `price` is what the owner was shown: when the server's price differs (the sale started or
// ended in between), nothing is bought — never a price they didn't see. A timed reward is bought by the
// minute: `minutes` is how long it's for (the server prices them), and no other reward takes any.
export const PurchaseRewardBody = z.object({
  price: Points.optional(),
  minutes: z.number().int().positive().max(MINUTES_MAX).optional(),
});
export type PurchaseRewardBody = z.infer<typeof PurchaseRewardBody>;

// Debug clock: pin the server's notion of "now" to an ISO instant to simulate opening the app at
// another time, or null to return to the real clock. A debug backdoor for a self-hosted single user.
export const DebugClockBody = z.object({ at: z.string().datetime().nullable() });
export type DebugClockBody = z.infer<typeof DebugClockBody>;

// What the debug-clock endpoints return: the pinned instant (null = real time) and the real clock now.
export const DebugClockState = z.object({ now: z.string().nullable(), real: z.string() });
export type DebugClockState = z.infer<typeof DebugClockState>;

export { LABEL_MAX };

// Auth: an account's name and password. Bounded generously; the real limit is the hash function, not this.
export const LoginBody = z.object({ name: z.string().min(1).max(100), password: z.string().min(1).max(200) });
export type LoginBody = z.infer<typeof LoginBody>;

// The least a new password may be — the terminal's `pnpm set-password` asks the same.
export const PASSWORD_MIN = 8;

// An invite link's code, as it arrives from the link.
const InviteCode = z.string().min(1).max(100);

// Is this invite link still good? Asked before the join page asks for a name and password.
export const InviteCodeBody = z.object({ code: InviteCode });
export type InviteCodeBody = z.infer<typeof InviteCodeBody>;

// Making an account from an invite link: the name and password its holder picks, and the timezone their
// browser is in, which their new board's days and weeks start from.
export const JoinBody = z.object({
  code: InviteCode,
  name: z.string().trim().min(1).max(100),
  password: z.string().min(PASSWORD_MIN).max(200),
  timeZone: z.string().trim().min(1).max(100).optional(),
});
export type JoinBody = z.infer<typeof JoinBody>;

// An invite link not used yet, as its maker sees it in Settings. Its code is only ever shown once, when made.
export const InviteLink = z.object({ id: z.string(), createdAt: z.string(), expiresAt: z.string() });
export type InviteLink = z.infer<typeof InviteLink>;

export const NewInviteLink = InviteLink.extend({ code: z.string() });
export type NewInviteLink = z.infer<typeof NewInviteLink>;

// The browser extension's key, as Settings shows it: when it was made, or null with none. The key itself is
// only ever shown once, when it's made.
export const ExtensionKeyInfo = z.object({ createdAt: z.string() });
export type ExtensionKeyInfo = z.infer<typeof ExtensionKeyInfo>;

export const NewExtensionKey = ExtensionKeyInfo.extend({ key: z.string() });
export type NewExtensionKey = z.infer<typeof NewExtensionKey>;

// What the extension reads from the board: the points there are to spend, and the timed rewards it can charge,
// each at what an hour of it costs right now (the weekend sale included).
export const ExtensionReward = z.object({ id: z.string(), name: z.string(), emoji: z.string(), hourly: Points });
export type ExtensionReward = z.infer<typeof ExtensionReward>;

export const ExtensionShop = z.object({ balance: z.number().int(), rewards: z.array(ExtensionReward) });
export type ExtensionShop = z.infer<typeof ExtensionShop>;

// The extension buying the minutes a visit took; the server prices them. The answer is what they cost, and
// the points left after.
export const ExtensionPurchaseBody = z.object({ minutes: z.number().int().positive().max(MINUTES_MAX) });
export type ExtensionPurchaseBody = z.infer<typeof ExtensionPurchaseBody>;

export const ExtensionPurchase = z.object({ spent: Points, balance: z.number().int() });
export type ExtensionPurchase = z.infer<typeof ExtensionPurchase>;
