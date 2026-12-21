import { type Reply } from 'kehikot-module-protocol/serve'

/**
 * Every door this app answers on that is not the page itself.
 *
 * ## Why this is a file of functions rather than a server
 *
 * It used to be one: `Bun.serve` with a `fetch` handler, started by `run.sh`,
 * serving the page off a string and the store off `/api`. That program was
 * correct and is gone, for a reason that has nothing to do with Bun.
 *
 * A module is ONE ORIGIN or it is nothing. The protocol refuses a manifest whose
 * `entry` points anywhere but the origin that served the manifest, and it is
 * right to — a program that could name somebody else's page would be a program
 * that could have the host frame somebody else. The page is now served by Vite,
 * because a `dist/` served off disk has cost this codebase whole afternoons of a
 * stale page answering 200 with every symptom of a working app and none of the
 * changes. So the page is Vite's, and therefore the manifest, the health check,
 * the MCP door and this app's own store have to be Vite's too — they cannot be a
 * second process on a second port however much tidier that would look.
 *
 * Hence: no listener here. `answer()` takes a method, a path, a query and a body
 * and returns a status and a document, and `vite.config.ts` adapts a node
 * request to it in a dozen lines.
 *
 * ## What is behind these doors now, which is much less than it was
 *
 * There used to be a derived half: `/api/standings` took a tracker reading a
 * host had handed over, ran a `derive()` function against a hardcoded list, and
 * answered with seven verdicts per row. It is gone with the hardcoded lists —
 * see `list/checklists.ts` for why. What remains is a store of checklists
 * somebody wrote and the ticks made on them, per target, and every door here
 * reads or writes exactly that.
 */

/* ------------------------------------------------------------------ *
 * Everything that arrives, bounded before it is looked at
 *
 * Nothing here trusts its caller. The page is one caller, an agent over MCP is
 * another, and a third is whatever else is running on this machine and found
 * the port — this listens on loopback, which is a fence around the machine and
 * not around the programs on it. A string has a length before it has a meaning.
 * ------------------------------------------------------------------ */

export const MAX_FROM = 80

/**
 * As long as a project path may be: the protocol package's own `LIMITS.PATH`.
 *
 * Bounded here as well as in `store.ts`, and the two are not redundant. This one
 * stops an unbounded string being carried around and interpolated into a refusal
 * sentence somebody is going to read; that one decides whether the path names a
 * folder this app will write under. A string has a length before it has a
 * meaning.
 */
export const MAX_PROJECT = 4096

/** How many places one reading-page request may name. The protocol's own bound on what a container shows, plus the reader's passage. */
export const MAX_DOCS = 17

/** How many different files' lists one whole-paper answer names the place of. */
export const MAX_HELD_FILES = 128

/** How many held targets the `checklists` tool names for one list before it counts the rest. */
export const NAMED_TARGETS = 50

/** How many held targets the edit page is sent as chips before it is sent a count. */
export const SHOWN_TARGETS = 300

/** How many finished refs the page may hand over with one Storage request: several tracker readings' worth. */
export const MAX_FINISHED = 20_000

export function str(value: unknown, max: number): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max)
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

/**
 * Which project a request is about, bounded — or null, meaning none was named.
 *
 * ## Why every door takes one, and why none of them defaults
 *
 * This app's store moved into the project: `<projectPath>/.kehikot/checklist/` (`lists.json` and `targets/`, see `list/book.ts`).
 * So "which checklists" is not answerable without "whose", and the string that
 * answers it arrives on the request. The page reads it from
 * `kehikot.context.projectPath` and passes it on; an agent over MCP says it in
 * the `project` argument and is refused without one.
 *
 * The refusal is the part worth defending, because a default was available and
 * every default on offer is wrong. The argument is made at length in the
 * Learning module's `quiz/projects.ts` and it holds here unchanged:
 *
 * - `process.cwd()` is THIS module's own directory, not the caller's. It would
 *   file every checklist under `/Users/…/kehikko-checklist`, where no page would
 *   ever show one and no project would ever carry one.
 * - "The only project that exists, if there is exactly one" is correct until the
 *   day there are two, at which point lists silently start landing in whichever
 *   was seen first.
 * - Nothing at all — one store beside the program — is the arrangement being
 *   removed, and it is precisely what let one project's checklists sit on screen
 *   while somebody was working in another.
 *
 * So it is refused, in a sentence saying what to pass. A refusal an agent can
 * act on costs one round trip; a wrong default costs somebody their work in a
 * folder they will never open.
 *
 * The path is NOT resolved here. `store.ts` does that, with `realpathSync`, and
 * fences what it resolves to inside the project it claims to be inside —
 * because this is a string off a request that is about to become a directory.
 */
export function project(value: unknown): string | null {
  const raw = str(value, MAX_PROJECT)
  return raw || null
}

/** What a caller is told when it did not say which project. Written once, read by every door. */
export const NO_PROJECT =
  'this needs project: the absolute path of the project folder these checklists belong to, e.g. '
  + '"/Users/you/Projects/thing". Checklists live inside the project they are about, in its .kehikot/checklist '
  + 'folder, so there is no such thing as "the checklists" without one — and this app will not guess at which '
  + 'project was meant, because a guess writes somebody’s list into a repository they will never look in.'

export const ok = (body: unknown): Reply => ({ status: 200, body })

export const bad = (why: string, status = 400): Reply => ({ status, body: { ok: false, error: why } })

export function unknownPath(path: string) {
  /* An unknown path under `/api/` is ours to refuse rather than Vite's to try
     and serve as a source file. Anything else is not ours at all. */
  if (path.startsWith('/api/')) return bad('not here', 404)
  return null
}
