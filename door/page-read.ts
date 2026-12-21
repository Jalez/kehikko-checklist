import { type Reply } from 'kehikot-module-protocol/serve'
import { checklists, inFront, MAX_ID, held, targetsOf } from '../list/checklists.ts'
import { project, ok, unknownPath, str, MAX_PROJECT, MAX_DOCS, MAX_HELD_FILES, bad, SHOWN_TARGETS } from './request.ts'
import { FOR_REF_PATH } from '../list/for-ref-paths.ts'
import { readForRef } from '../forRef.ts'
import { usage } from '../list/storage.ts'
import { since } from '../list/outbox.ts'
import { part, MAX_TARGET_PART } from '../list/targets.ts'
import { placeOf, filesNamed } from '../file/open.ts'
import { ladderKey, rungsOf, scopeOf, fileOfSection } from '../list/scope.ts'
import { spaceIn, heard, refsRead, resolve } from './targets.ts'
import { angleOf } from '../list/standing.ts'
import { keptChoices } from './answers.ts'
import { outlineOf } from '../file/outline.ts'
import { MAX_RUN_REFS, runsFor } from '../list/runs.ts'

export function pageRead(path: string, query: URLSearchParams): Reply | null {
  /* Every checklist that exists — which is what the pick-or-create screen is
     drawn from, and the first thing the page asks for. */
  if (path === '/api/checklists') {
    const { lists, trouble, nowhere } = checklists(project(query.get('project')))
    /* `nowhere` travels beside the lists rather than as a refusal, because it is
       not one: the page draws its own screen for it, and a 400 here would make
       an ordinary state — no project open — look like the page had asked
       something wrong. */
    return ok({ ok: true, lists, trouble, nowhere })
  }

  if (path === '/api/here') return readHere(query)
  if (path === '/api/checklist') return readList(query)
  if (path === '/api/outline') return readOutline(query)
  if (path === '/api/runs') return readRuns(query)
  /* The one standing checklist a ref uses, for another module's page (forRef.ts). Its answering route is not here: `answer` is given no proof of who asks. */
  if (path === FOR_REF_PATH) return readForRef(project(query.get('project')), query)

  if (path === '/api/storage') {
    return ok({ ok: true, ...usage(project(query.get('project'))) })
  }

  /* The same backlog the page's stream opens with (`announcementsStream`); kept for any other reader. */
  if (path === '/api/announcements') {
    const cursor = Number(query.get('since') ?? '0')
    return ok({ ok: true, ...since(Number.isFinite(cursor) && cursor >= 0 ? cursor : 0) })
  }
  return unknownPath(path)
}

/*
 * Everything in front of the reader: every checklist held against where they
 * are standing or what they have selected, each with the ticks for that
 * target. The reading page's one request.
 *
 * ## Where the reader is standing is answered HERE, and not on a door of its own
 *
 * The obvious build was `/api/where`: the page sends the passage, gets back a
 * file and a section, and then asks for the lists. Two round trips, and — the
 * part that decided it — two answers that can disagree. Between the first and
 * the second the reader moves, the second is about a place the first never
 * named, and the container prints one chapter's lists under another chapter.
 * That is the "two halves quietly disagreeing" failure this workspace keeps
 * finding, built in on purpose.
 *
 * So the passage rides on this request, the ladder is built before the store
 * is read, and `placed` comes back beside the instances: one answer, about
 * one place, or none. Nothing here writes, and nothing here CHOOSES: which
 * lists come back is `showing` in `list/holding.ts` reading what a person
 * assigned, and a position nothing was assigned to comes back empty.
 *
 * `refs` is every reference in front of the reader, space separated, which
 * is safe because `part()` refuses whitespace inside a reference.
 *
 * ## Several documents, one request
 *
 * `path`/`from`/`to` name ONE place, and are kept: an agent at the MCP door
 * and every test written against this door say it that way. `doc` may be
 * repeated and names one place each — `path`, `from` and `to` tab separated,
 * the same flattening the page's own wire holds a passage as — because a
 * kehikko can have several containers each showing a place in the paper and
 * every one of them is in front. Each is placed, each gets a ladder, and
 * `inFront` walks them all. `placed` stays the FIRST place, which the page
 * sends as the reader's own passage; `positions` is every place resolved, in
 * the order asked, so a row can be labelled with the words of whichever
 * heading it belongs to.
 */
function readHere(query: URLSearchParams): Reply {
  const where = project(query.get('project'))
  const epic = part(query.get('epic'))
  const one = str(query.get('path'), MAX_PROJECT)
  const asked: { path: string; from: number | null; to: number | null }[] = []
  if (one) {
    asked.push({
      path: one,
      from: query.has('from') ? Number(query.get('from')) : null,
      to: query.has('to') ? Number(query.get('to')) : null,
    })
  }
  for (const doc of query.getAll('doc').slice(0, MAX_DOCS)) {
    const [docPath, docFrom, docTo] = str(doc, MAX_PROJECT).split('\t')
    if (!docPath) continue
    const from = docFrom ? Number(docFrom) : null
    const to = docTo ? Number(docTo) : null
    asked.push({ path: docPath, from: Number.isFinite(from) ? from : null, to: Number.isFinite(to) ? to : null })
  }
  const positions = where ? asked.map((at) => placeOf(where, at.path, at.from, at.to)) : []
  /* `whole=1`: every list held against this epic's paper, wherever in it.
     The page asks it while parts of the epic are picked out, and narrows
     the answer itself — `list/focus.ts`. Nobody is standing anywhere then,
     so there is no `placed`; `positions` are the files the lists are held
     against, added below once the lists are known. */
  const whole = query.get('whole') === '1' ? epic : null
  const placed = whole ? null : (positions[0] ?? null)
  /* One ladder per place, and the paper rung once even with no place at
     all: a reader with an epic and no document open is still standing on
     the whole paper, which is what `scopeOf(epic, null)` says. */
  const ladders = positions.length
    ? positions.map((at) => ladderKey(rungsOf(scopeOf(epic, at))))
    : [ladderKey(rungsOf(scopeOf(epic, null)))]
  const selection = str(query.get('refs'), MAX_PROJECT)
    .split(' ')
    .map(part)
    .filter((one): one is string => one !== null)
  /* The space the page is in (its ids joined by `/`, empty for the root), the modules whose containers
     are in front there, and the kehikko showing it — sent apart from `epic`, which the page leaves out
     when the paper is not in front, because a list held against a container's instance follows the
     space whatever is picked out. The kehikko is only for the holds an older release made on it. */
  const space = spaceIn(query.get('space'))
  const modules = heard(query.getAll('module'))
  const following = space && modules.length ? { space, modules, kehikko: part(query.get('kehikko')) } : null
  const read = refsRead(query, selection)
  /* The angle the items are read from, and whether the paper is one of them: the page says so when a reader
     is in it or parts of it are picked, and then a list for papers is asked about. */
  const angle = angleOf(query.get('angle'))
  const paper = query.get('paper') === '1' ? epic : null
  /* This kehikko's own choice of checklist per type, kept by the host per container and sent by the page. */
  const choices = keptChoices(query.get('choices'))
  const { instances, items, undecided, trouble, nowhere } = inFront({ ladders, selection, whole, following, read, angle, paper, choices }, where)
  /*
   * And for the whole paper, the file each list is held against, as a place.
   *
   * A target is stored as a file's ID, and a part of the epic lists
   * DOCUMENTS, by path. The page ties the two together with the protocol's
   * rule and nothing of its own (`anchorOf` in `list/focus.ts`), which needs
   * the path — and an id cannot be turned back into one, so the disk is
   * asked which file spells it (`filesNamed`). A row is labelled from the
   * same place. An id no file spells any more has no place, and its list is
   * in no part.
   */
  if (whole && where) {
    const known = new Set(positions.flatMap((one) => (one ? [one.file] : [])))
    const ids = [...new Set(instances.flatMap((one) => (one.target?.kind === 'paper' && one.target.section ? [fileOfSection(one.target.section)] : [])))]
    for (const id of ids.slice(0, MAX_HELD_FILES)) {
      for (const file of filesNamed(where, id)) {
        if (known.has(file)) continue
        known.add(file)
        positions.push({ file, section: null, title: null })
      }
    }
  }
  return ok({ ok: true, placed, positions, instances, items, undecided, trouble, nowhere, whole: whole !== null })
}

/*
 * One checklist, held against one target — or on its own, which is what the
 * edit page opens it as.
 *
 * The target rides in the query rather than the path because it has two or
 * three parts and a path would have to encode them into one — which is exactly
 * the ambiguity `list/targets.ts` builds its key to avoid. Reads are ungated
 * like every other read here; a checklist is not a secret.
 */
function readList(query: URLSearchParams): Reply {
  const id = str(query.get('id'), MAX_ID)
  if (!id) return bad('that did not say which checklist. Ask /api/checklists for the ids.')
  const where = project(query.get('project'))
  const gave = query.has('ref') || query.has('epic') || query.has('kehikko') || query.has('instance')
  const target = gave
    ? resolve(
      {
        ref: query.get('ref'),
        epic: query.get('epic'),
        instance: query.get('instance'),
        kehikko: query.get('kehikko'),
        module: query.get('module'),
        section: query.get('section'),
        path: query.get('path'),
        /* `undefined` and not `Number(null)`, which is zero. A zero-to-zero
           range is a half-answer this door would then have to un-invent, and
           `resolve` would be reading a claim nobody made. */
        from: query.has('from') ? Number(query.get('from')) : undefined,
        to: query.has('to') ? Number(query.get('to')) : undefined,
        pick: query.get('pick') === '1',
      },
      where,
    )
    : null
  if (gave && !target) {
    return bad(
      'that is not a target. A checklist is held against an issue, a merge request, a pull request, the paper '
      + 'an epic is aimed at, or a module\'s container in one space (its instance key): '
      + `names may not be empty, longer than ${MAX_TARGET_PART} characters, or contain a space `
      + 'or a slash.',
    )
  }
  const { held: on, trouble, nowhere } = held(id, target, where)
  if (!on) {
    return ok({
      ok: false,
      nowhere,
      error:
        trouble
        ?? (nowhere
          ? 'no project is open, so there is nowhere to read a checklist from.'
          : `there is no checklist "${id}" in this project.`),
    })
  }
  /* `placed` is answered from the passage even when a section was named: the
     target is what the ticks belong to and `placed` is where the reader's
     document actually is, and an agent asking both may want both. */
  const passage = str(query.get('path'), MAX_PROJECT)
  const placed = passage
    ? placeOf(
      where,
      passage,
      query.has('from') ? Number(query.get('from')) : null,
      query.has('to') ? Number(query.get('to')) : null,
    )
    : null
  /* The edit page draws a chip per target. Past `SHOWN_TARGETS` it is sent the most
     recently held and the count, and says how many more there are. */
  const all = targetsOf(id, where)
  return ok({
    ok: true,
    held: on,
    targets: all.length > SHOWN_TARGETS ? all.slice(-SHOWN_TARGETS) : all,
    heldTotal: all.length,
    placed,
    trouble,
    nowhere,
  })
}

/*
 * The paper's files and their headings, which is what the target picker
 * offers instead of a text box.
 *
 * ## Why this is a second door, when `/api/checklist` argues against one
 *
 * The essay above says the passage rides on the checklist request rather than
 * getting a door of its own, because two round trips give two answers that can
 * disagree — the reader moves between them and the page prints one heading
 * over another heading's ticks. That argument stands and this does not
 * contradict it, because an outline is not in that pair.
 *
 * What can disagree is a claim about WHERE THE READER IS against the ticks
 * drawn under it. An outline is a claim about what EXISTS: the files of a
 * paper and the headings in them. It is not drawn as a heading, nothing is
 * derived from it, and a stale one costs a picker that offers a section
 * somebody has just renamed — whereupon pressing it holds the list against a
 * target with no ticks on it, which is exactly what pressing a section with no
 * ticks does anyway.
 *
 * The reason it must not ride on `/api/checklist` is cost. That request runs
 * on every context, and a context arrives after every selection change
 * anywhere on the canvas; this one opens every file of a paper. Folding the
 * two together would read the whole thesis several times a second in order to
 * answer a question nobody had asked yet. So it is asked once, when the reader
 * opens the picker, and `src/app.tsx` holds the answer until they move.
 *
 * Ungated like every other read here. It says which headings are in a paper
 * this caller can already read every checklist of.
 */
function readOutline(query: URLSearchParams): Reply {
  const where = project(query.get('project'))
  const passage = str(query.get('path'), MAX_PROJECT)
  /* Null rather than a refusal for both of the ordinary absences — no project
     open, no document under the reader. The picker draws no files and says one
     short line; a 400 would make an everyday state look like the page had
     asked something wrong, which is the same argument `nowhere` makes above. */
  return ok({ ok: true, outline: where && passage ? outlineOf(where, passage) : null })
}

/*
 * What has come through the MCP door since the page last looked.
 *
 * Read-only and ungated, like every other read here: it says which of this
 * app's own tools an agent called, which is less than `/api/checklists`
 * already gives away. See `list/outbox.ts` for why this exists at all — the
 * half of this app that knows a tool was called has no wire, and the half with
 * a wire does not know.
 */
/*
 * What the folder takes up. Ungated like every other read; it says less than
 * `/api/checklists` already does. Which targets are finished needs the
 * tracker reading the PAGE has, so the page asks by POST with it (below).
 */
/*
 * The automatic "Tests pass" items for the refs in front: every module's published run results
 * (`list/runs.ts`), the newest run of each label per ref, each saying whether a person hid it.
 * Ungated like every other read; it says what is already in the project's own `.kehikot/`.
 */
function readRuns(query: URLSearchParams): Reply {
  const refs = str(query.get('refs'), MAX_PROJECT)
    .split(' ')
    .map(part)
    .filter((one): one is string => one !== null)
    .slice(0, MAX_RUN_REFS)
  return ok({ ok: true, ...runsFor(project(query.get('project')), refs) })
}
