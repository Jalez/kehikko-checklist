
/**
 * What a write is told when nothing said which project this is.
 *
 * Written once and shared by every refusal below, because it is the same fact
 * every time and because a person who sees it in the container and an agent who reads
 * it out of a tool call should be reading the same sentence. It says where a
 * checklist lives, which is the part that makes the refusal actionable rather
 * than merely true.
 */
export const NOWHERE =
  'there is no project open, so there is nowhere to keep a checklist. A checklist lives in the project it is '
  + 'about — in its .kehikot/checklist folder — and this app will not guess at which project that is: a guess '
  + 'would write somebody’s list into a repository they will never look in, under a screen saying it had been saved.'

/* ------------------------------------------------------------------ *
 * What arrives, bounded before it is looked at
 * ------------------------------------------------------------------ */

/**
 * A checklist's name.
 *
 * Long enough to say what the list is for, short enough that it is a name rather
 * than the first item. Names are drawn in a container 220 pixels wide and wrapped
 * rather than clipped, so a long one costs lines rather than hiding itself.
 */
export const MAX_NAME = 120

/**
 * One item's text.
 *
 * Long enough for a sentence with a clause in it, short enough that the file
 * cannot be filled by one call. An item is a line on a list; the reasoning
 * behind it belongs in the work.
 */
export const MAX_TEXT = 400

export const MAX_BY = 80

export const MAX_NOTE = 400

export const MAX_ID = 64

/**
 * How many items one checklist may hold, and how many checklists there may be.
 *
 * Not a guess at how long a list should be — they are bounds on a file that a
 * caller with no rate limit can append to. 200 items is already a list nobody
 * reads to the end of, and 200 checklists is more than a person will name.
 */
export const MAX_ITEMS = 200

export const MAX_LISTS = 200

/*
 * There is no bound on how many targets one checklist is held against.
 *
 * There was — 64, then ten thousand (Jalez/kehikko-checklist#23) — and what
 * it guarded was that the whole store was one file, read on every context
 * and written on every tick. The owner asked why there had to be a limit at
 * all, and there does not: since layout 2 (`list/book.ts`) a context opens
 * only the buckets of what is in front, and a tick writes only the bucket it
 * lands in, so a list held against fifty thousand references costs a reader
 * what one held against five does (README, "The layout"). What
 * grows is the folder, and the folder is a thing a person can see and choose
 * to trim: View → Storage, and Purge (`list/storage.ts`).
 */

/** How many held targets the list of every checklist names per list; past it, the count says the rest. */
export const SAMPLE = 12

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 8)
}
