import { CHECKLIST_HOLDER, MANIFEST_KIND, MODULE_FOLDERS, PROTOCOL, manifestSchema, type Manifest } from 'kehikot-module-protocol'
import { EVALUATE_PATH, FOR_REF_ANSWER_PATH, FOR_REF_PATH } from './list/for-ref-paths.ts'
import pkg from './package.json'
/* This module's introduction (protocol 2.57.0): slides the host shows in its introduction dialog. Also
   read as a file from the repository, so a person can watch it before the module runs or is installed. */
import intro from './intro.json'

/** "How to use" (protocol 2.52.0). Each string one line of plain text. */
export const HELP = {
  summary:
    'Generic, overarching guidelines for every item of a type, so every feature is accounted for — shown for the one thing you picked.',
  sections: [
    {
      title: 'What it shows: one thing',
      points: [
        'Checklists for exactly ONE target, never several at once. The footer says which and why, e.g. "For !4233 (picked in a tracker list)".',
        'A container picked as a target on the kehikko (the box in its header) wins: its subject is the target — the picked item of a tracker list, the picked paper. Several picked: the one picked last.',
        'Nothing picked: the thing you selected or moved to most recently — an issue, MR or PR you clicked, or the place in a paper you are reading.',
        'Neither: nothing is shown, and the page says how to pick something.',
      ],
    },
    {
      title: 'One checklist per type of item',
      points: [
        'Each type — merge requests, pull requests, issues, tasks, papers — uses ONE standing checklist, so every item of that type gets the same one.',
        'Choose it in the header’s Checklist menu: "Checklist for merge requests". It is kept for the project; turn on "Choices for this kehikko only" to choose differently on this kehikko.',
        'No choice for a type: its items show no standard and offer the starter for it. Nothing is chosen by itself.',
        'For your open changes, Keep satisfied asks the host to maintain the selected standards in this space and its descendants. Pause, resume or stop beside the checklist. Your answers stay yours.',
        'Making or adopting a checklist for a type with no choice yet makes it that type’s choice.',
        'Where several standing checklists applied to one type before, the most recently used was kept; the others are listed under Manage checklists as unassigned standards.',
      ],
    },
    {
      title: 'Standing standards and one-off lists',
      points: [
        'A standing checklist is a generic, overarching guideline for a whole type of item, so every feature is accounted for: good practice, patterns, what every such item owes. Not per-item test steps.',
        'A one-off list is held against particular items by hand, and "Add an item just for …" adds lines for one item alone. Both come after the standard.',
      ],
    },
    {
      title: 'Who changes what',
      points: [
        'The standards are yours. You choose, write and change them on this page.',
        'Agents answer lines (check_item) and may add one-off lines for one item. They change or make a standing checklist only when you asked, passing your words as person_asked. They never choose a type’s checklist.',
        'An answer you set is yours: an agent cannot change or take it back.',
      ],
    },
    {
      title: 'Test steps are not checklist lines',
      points: [
        'Test runs, builds, verification commands and one-time test steps do not go on a checklist. Where a module that runs them is installed, agents are told to hand them to it, and their results show here as automatic "Tests pass" (or, for a build or other command, "Passes") items, ticked by the run.',
      ],
    },
    {
      title: 'What the states mean',
      points: [
        'Passed: done and checked. Not applicable: does not apply to this item. Both count as answered.',
        'Failed: checked, and it does not hold. Blocked: cannot be answered yet; the note says why.',
        'Working: somebody is on it now. Unchecked: nobody has answered it yet.',
      ],
    },
  ],
}

export const ID = 'kehikot.checklist'
/** The module's version: package.json's, the one place it is written. A release is tagged with it. */
export const VERSION: string = pkg.version

/**
 * The port this app would rather have, said once and beside the id it belongs
 * with.
 *
 * A constant here for the same reason `EXTENSION` below is one, and against the
 * same failure: 7860 used to be a literal in two places — `--port "${PORT:-7860}"`
 * at the bottom of `run.sh` and `Number(process.env.PORT ?? 7860)` in
 * `register.ts` — with nothing keeping them in step, and a third copy sitting in
 * the module registry from whenever somebody last ran the second. Moving this
 * app was two edits and a thing to remember, and getting it wrong produced the
 * quiet failure again: a host talking to an address where nobody is.
 *
 * It lives in this file rather than in `vite.config.ts` because `register.ts`
 * needs it too, and importing a Vite config to read one number would build the
 * whole plugin list and mint this process's write ticket on the way to finding
 * out what to write down.
 *
 * It is a PREFERENCE and not a promise. 7820 through 7960 belong to the other
 * modules on this machine, and if something else holds 7860 when this starts,
 * `serves()` moves to the next free port and rewrites the registration to match
 * — see `kehikot-module-protocol/serve`. A host reads the registry, so the
 * registry is what has to be true; this number is only where to start looking.
 */
export const PREFERRED_PORT = 7860

/**
 * The extension this app emits into, named once.
 *
 * A constant rather than a string literal in two places, because the two places
 * are `manifest.ts` — where a host reads which format this module speaks — and
 * `src/wire/emit.ts`, where the events are actually sent. A typo in either one
 * produces the same silent failure: the host knows the format, validates the
 * payload, finds nobody who consumes what was named, and answers `delivered:
 * 0`. Nothing errors and nothing appears.
 */
export const FORMAT = 'kehikot.notifications@1'

/**
 * What this app says about itself when a host asks.
 *
 * The manifest is the smallest half of this program and the only half a host
 * ever reads. Everything else here works with nothing on the other end — so
 * read this as a description of the ENRICHMENT, not of the app: it says which
 * tab to give the page, and which questions the app would like to be allowed to
 * ask if there is anybody there to ask.
 *
 * ## What it declares, and the longer list of what it does not
 *
 * - **`state:keep` — declared again, for the kept view (protocol 2.70.0).** What the
 *   host keeps for the container is no longer a pick of checklist (there is none:
 *   what a container shows is every checklist held against what the reader is
 *   looking at, and a remembered pick beside that would be a second answer to
 *   "which list is in front of me"). It is the protocol's kept view: which of the
 *   page's views is in front, and the per-type choices this kehikko keeps for
 *   itself. The checklist pickers are not part of it (`KEEP_EXCEPT` in
 *   `src/wire/use-kehikot.ts`).
 * - **`projects:pick` — declared, and it is the newest one.** A checklist lives
 *   in the project it is about, so reusing one somebody wrote in another
 *   project is inherently cross-project — and this app is told exactly one
 *   `projectPath` and may read what it was told. The capability it would have
 *   been easy to want is "read the projects", and that one hands a framed
 *   program a listing of somebody's disk. This is the other shape: the host
 *   asks a person, draws the dialog out of its own material, and answers with
 *   one path or with nothing. This app cannot name a project, cannot filter the
 *   dialog, cannot write a word of what is on it, and cannot tell a refusal
 *   from an empty shelf. The sentence somebody reads before running this
 *   program says "asks you to choose one of your projects", which is exactly
 *   what happens.
 *
 *   Read the other half in `list/checklists.ts` under `op: 'import'`: the store
 *   treats a picked path exactly like the open one, through the same fence,
 *   because a store that trusted a picked path more would be a fence with a
 *   gate in it. And there is deliberately no MCP tool for it — see the note
 *   above `tools()` in `doors.ts`. An agent supplying its own `from` would turn
 *   a copy into an existence oracle over the disk.
 * - **`live:read` — NOT declared, where it used to be the only thing declared,
 *   and this is the biggest single deletion in this file.** It was there for one
 *   reason: `derive()` was a pure function of one `RefState`, so a host's reading
 *   of an epic let every tracker-answered item — pipeline, conflicts, threads,
 *   draft, size, the review mark — compute inside this app with no credentials.
 *   That was a good arrangement for a program that held a hardcoded list of
 *   things a merge request owes. There is no such list any more. Every item here
 *   is a line somebody typed, nothing about it is computable from a tracker, and
 *   a capability asked for and never used is the fastest way to teach somebody to
 *   press yes without reading. So it goes, and with it the seven verdicts, the
 *   ref-state store, and the whole `derive/` directory.
 * - **`epics:read` and `steps:read` — not declared.** They were asked for under
 *   protocol 1 so the page could offer the references a journey holds. Nothing
 *   needs them: the canvas says what the reader has picked out through
 *   `context.selection`, and a picker of our own beside it would be a second
 *   answer to "what are we looking at" that could disagree with the first.
 * - **`selection:set` — not declared.** This app REACTS to a selection; it does
 *   not make one. Declaring it would be asking to change what every other container
 *   on the canvas is looking at, in a module whose whole job is to answer a
 *   question about what is already picked.
 * - **`view:navigate` — not declared.** The checklist is a place a reader is
 *   already standing; what it wants is to be walked to, which is `kehikot.goto`
 *   arriving and needs no declaration.
 * - **`stage:report` — not declared.** Saying where work is belongs to whoever
 *   is doing it. A checklist has no opinion about that.
 * - **`trackers:read` — declared, and it is not `live:read` coming back.**
 *   Jalez/kehikko-checklist#1: checking "pipeline green" or "the description
 *   explains the why" meant leaving the page to read the issue or change
 *   somewhere else. The host now reads GitHub and GitLab once for every
 *   module and hands the reading over through `tracker.get`, and this page
 *   asks it for the refs its lists are held against, with the detail a
 *   checklist is checked against — description, files, head commit,
 *   approvals. What is different from the capability deleted below is the
 *   direction: nothing is DERIVED from the reading. It is drawn beside the
 *   list, an item may name one fact as its evidence, and a tick made on the
 *   page keeps what that fact said — but every tick is still a press or a
 *   `check_item`. See `list/evidence.ts`. This app still speaks to no
 *   tracker and holds no token: the host reads, and a host that refuses is
 *   a page drawn as it was before.
 * - **`trackers:refresh` — not declared.** A refresh spends the person's rate
 *   limit for every module on the canvas, and the issue asked to read what is
 *   there, not to press for more. A refresh pressed anywhere else still lands
 *   here, through `reacts: ['tracker']`.
 * - **`events:emit` — declared, and `emits` names one format.** What is
 *   announced is NOT a tick. A tick is a thing a person does in this container, in
 *   front of them, and announcing it to a panel two inches away is telling
 *   somebody what they just did. What is announced is an agent coming through
 *   the MCP DOOR — the one thing that happens to this app that nobody watching
 *   the screen can see. That is the whole of the distinction: a notification is
 *   for what you would otherwise miss.
 *
 *   `consumes` stays empty. This app shows a checklist; a checklist that also
 *   showed other modules' announcements would be two panels in one container.
 *
 * And per the protocol's own README: a declaration is not a request and is not
 * answered. The host refuses whatever it likes at every call whatever is written
 * here, so the page is built to be refused — a refused `projects.pick` is drawn
 * as "nothing was imported", and a refused announcement is nothing at all.
 *
 * ## `prompt: false`, deliberately, and the reasoning survived the rewrite
 *
 * The protocol offers a module a prompt: a paragraph a person writes on the
 * canvas, aimed at one container, composed by the host and delivered in every
 * context. Declaring it makes a host OFFER one. So the question is not "could we
 * find a use" but "is there work here that has to be described before it can be
 * done", and the answer is still no.
 *
 * It is worth restating under the new model, because the old argument leaned on
 * the shipped list — "the list is already the instruction, and a better one:
 * stamped, versioned, refusing an exemption shorter than a sentence" — and there
 * is no shipped list to lean on. The argument survives in a stronger form. A
 * prompt is prose the HOST composes and delivers in a context: unstamped,
 * unversioned, unaddressable, and gone when the canvas moves. A checklist here
 * is items, in this app's own store, each with an id an agent can name, an
 * author, a time, and a tick per target that says who made it and whether it
 * came through the MCP door. Every one of those is a thing a prompt cannot be,
 * and offering one beside them would be offering a second, worse place to write
 * the same thing down.
 *
 * The day this app grows something a person would sensibly write prose for —
 * "hold this epic's changes to the security items first" is the honest candidate
 * — this line becomes `true` and `context.prompt` is read where that ordering is
 * decided. Until then it stays false and says why, because a capability declared
 * "just in case" is indistinguishable from one that works.
 *
 * ## The mode, and what it is now told
 *
 * One mode, at `part` (protocol 2.29.0): a checklist's ticks belong to one
 * issue, change or paper section — the work a part of the epic is made of —
 * and the list follows the parts picked in the host's bar. The context it is
 * told on load and on every switch names the open epic, which is what makes
 * "the paper this epic is aimed at", its files and its headings, things a
 * checklist can be held against without anybody typing a slug.
 *
 * ## No control in the container header, and an empty offer that says so
 *
 * `kehikot.filters` is not a capability — a module says what it can be
 * narrowed by and the host draws the control, or draws nothing. This module
 * used to offer the grain of the paper it was following (`section`, `file`,
 * `paper`), and the host remembered it per container. It offers nothing now,
 * because there is nothing to narrow: what is in front of a reader is every
 * list a person assigned to where they are, and fewer lists is a decision
 * about a list rather than a preference about a container. The page sends an
 * empty offer once it is hosted, so a host still holding a grain for this
 * container prunes it; `src/app.tsx` says why that is safe to say now and was
 * not before.
 *
 * ## Storage, and why THIS module asks for it when Atlas and References do not
 *
 * `storage: true` makes the host frame this page with `allow-same-origin`, so it
 * keeps its real origin instead of running opaque. Modules that hold nothing and
 * ask the host for everything are right to declare `false`; an origin would be a
 * thing they had no use for.
 *
 * This module is different in the one way that matters — it OWNS the checklists
 * and the ticks, serves them from its own `/api`, and takes writes. Opaque, that
 * combination has a hole in it:
 *
 *   - An opaque page's fetches to its own `/api` are CROSS-origin, because its
 *     origin is `null` and matches nothing. So the server has to answer with
 *     permissive CORS or the app cannot read its own checklist.
 *   - Permissive CORS means any page anywhere can read this origin. Including
 *     `/app`. Including the write ticket printed into it. Journeys had exactly
 *     that hole and it was demonstrated rather than theorised, with a
 *     `curl -H 'Origin: https://evil.example'` that came back carrying both the
 *     permissive header and the ticket.
 *
 * That is not a weakness in the ticket; the ticket was never an authorization
 * check. It is what happens when a program that holds data is given no origin to
 * hold it under. Declaring storage closes it at the root: with a real origin this
 * page's scripts and its `/api` calls are ordinary same-origin requests, no CORS
 * header is sent at all, and a stranger reading `/app` gets nothing back.
 *
 * The sandbox is weakened by exactly what that costs, which is little. The
 * origin this page regains is `127.0.0.1:7860`; the host is on `127.0.0.1:4181`.
 * Different ports are different origins, so the page still cannot reach into the
 * host — it can only reach itself, which is all it asked for.
 */
export const MANIFEST: Manifest = manifestSchema.parse({
  kind: MANIFEST_KIND,
  /**
   * Parsed rather than shipped as a bare object.
   *
   * The protocol package is explicit that its schemas are a convenience and
   * never the host's check — the host runs its own copy over what arrives on the
   * wire. That cuts both ways: running it HERE is the cheapest way for this app
   * to learn it has written a manifest no host will accept, and to learn it when
   * this file is imported rather than from a host's refusal in somebody else's
   * log.
   */
  protocol: PROTOCOL,
  id: ID,
  name: 'Checklist',
  /* The icon a host draws beside the name: a key of the protocol's module icons, never a path
     or URL; the same key Kehikot's official list gives it. */
  icon: 'lucide:list-checks',
  version: VERSION,
  /* The format of what this module keeps under `.kehikot/`. Raise it only in the release that first writes data an
     older release cannot read. 2: on the tree of spaces, the lists are Root's (`ours` in `store.ts`). */
  dataVersion: 2,
  /*
   * The granularity in this sentence is the thing that changed, so the sentence
   * changed with it. It used to say "or paper", which was true and is now too
   * coarse to be honest: a paper target is the whole paper, one file of it, or
   * one section of one file, and the container follows the reader between them.
   * A summary that still said "paper" would be describing the program this was
   * before the passage arrived.
   */
  /* Where a host files this module in its list, most fitting first. */
  tags: ['planning', 'review'],
  summary:
    'Your standing checklists for every pull request, merge request, issue or paper — practices and expectations '
    + 'agents answer per item — with progress, failures and work underway at a glance.',
  /**
   * What an agent should do about this module, given that it is here.
   *
   * Not the summary. The summary says what this IS, for a person deciding
   * whether to place it. This says what its PRESENCE OBLIGES, and a host
   * composes it into the prompt every agent on the canvas is handed —
   * attributed to this module, because it is this module's claim rather than
   * the host's.
   *
   * Written as instructions to somebody who has just arrived and does not know
   * the checklist exists, since that is exactly who reads it. Bounded at 1024
   * characters by the protocol, so every sentence here is one an agent that read
   * nothing else would still act correctly on.
   */
  guidance:
    'Checklists here are the person’s STANDING expectations for kinds of item — what every pull request, merge '
    + 'request, issue or paper owes: good practice, patterns, what they expect of all such work. Call `checklists` '
    + 'with your item (a ref like gh#105, or an epic for its paper) and no checklist id: the ONE standing checklist '
    + 'the person chose for its type comes first, then any one-off lines; with none chosen, say so — never invent one. '
    + 'Answers are per item. '
    + 'Mark a line `working` with `check_item` while you are on it, then answer it — passed, failed or na — with a '
    + 'note saying how you know; `blocked` with a note when it cannot be answered yet. Before calling anything done, '
    + 'answer each line or say which you could not, and why. An answer a person set is theirs. Only the person makes '
    + 'or changes a standing checklist: change one only when they asked, passing `person_asked`. Test runs, '
    + 'builds, verification commands and one-time test steps do NOT belong here; the tools say where they go.',
  /* What every agent session is told about it (protocol 2.36.0): beside its name where it is on the
     kehikko, and — for a session on a kehikko it is NOT on, while it is installed here — the second. */
  agentSays:
    'Answer the person’s standing checklists for your item (checklists, then check_item: working, then passed, failed or na). Test steps are not checklist lines; only the person changes standards.',
  absentSays:
    "Checklist isn't on this kehikko: don't claim work meets the person's standing checklists. Test steps are not checklist lines; to check standards, suggest adding Checklist.",
  /*
   * How to use it, for a person (protocol 2.52.0): plain text the host draws as "How to use" — headings
   * and bullet lists, never markup or links. The rules, not a tour: which ONE thing it shows and how
   * that is chosen, the one checklist per type, standing versus one-off, who changes what, where test
   * steps go, and what each state means. Bounded by the protocol's `HELP_LIMITS`.
   */
  help: HELP,
  intro,
  entry: '/app',
  /* What its content belongs to (protocol 2.29.0): one mode per scope, the default first. */
  modes: [
    { id: 'checklist', label: 'Checklist', scope: 'part', scopeSays: 'the checklists held against each issue, change and paper section of the picked parts' },
  ],
  mcp: {
    url: '/mcp',
    transport: 'http',
    about: 'The person’s standing checklists for kinds of item, and answering them for one issue, change or paper.',
  },
  extensions: { emits: [FORMAT], consumes: [] },
  /**
   * ## `reacts: ['selection', 'passage']`, which is a description and not a request
   *
   * The selection decides what is in front of the reader: every checklist
   * held against a selected reference is drawn, and the edit page offers the
   * selected references as targets. That is a reaction rather than a reading:
   * the page is different afterwards.
   *
   * The field is new, and the reason to fill it in is a person browsing the
   * module registry. Until now a host could say who SENDS — References declares
   * `selection:set` — and could not say who RECEIVES, because every framed
   * module is handed the whole context and receiving one distinguished nobody.
   * So a registry could draw half of every relationship. This is the other
   * half, written down.
   *
   * It changes nothing about what this app is given. The selection arrives in
   * `kehikot.context` whether or not this line exists, and if a host ever
   * started withholding the context from modules that had not declared an
   * interest, that host would have turned a line of documentation into a
   * permission over something it was already broadcasting. Nothing here is
   * asked for and nothing is granted; see the essay on `reacts` in the
   * protocol's `manifest.ts`.
   *
   * ## `passage`, which used to be refused here and is now earned
   *
   * What stood here said: *"`passage` is deliberately not here. A checklist is
   * filed against a ref, and a byte range in a document is not one."* The first
   * half of that was never true — `list/targets.ts` has held a paper target
   * since the day it was written — and the second half is still true and is the
   * reason this took a ladder rather than a field. A tick is NOT filed against a
   * byte range. It is filed against a section id: a `\label{}` the author chose,
   * or the file the reader is in. So the passage is read, resolved against the
   * document, and thrown away, and what is written down is a name that will
   * still mean the same thing next week. The whole argument is at the top of
   * `list/scope.ts`, including why the ladder stops before a passage rung.
   *
   * The line is earned rather than aspirational, which is the test this field
   * has to pass: the page is DIFFERENT after a passage arrives — the lists
   * held against the file or heading the reader walked into, and none of the
   * others.
   *
   * `passage:set` is deliberately still not declared, and there is nothing here
   * that would use it. This module reads passages and never sets one, so it
   * cannot hear its own echo and needs no guard against one. That is worth
   * saying because two sibling modules on this canvas DO need such a guard and a
   * third was found not to: the reasoning differs each time and copying either
   * answer would be adding machinery against a hazard this program does not
   * have.
   *
   * ## `containers`, which is the word for both halves of the newest ask
   *
   * > "if user selects x number of the modules then we should only show those
   * > modules checklist"
   *
   * The host lists every container on the kehikko, whether it is picked out,
   * and what it says it is showing. This page reads it two ways — every list
   * held against anything any container shows is in front, and when some are
   * picked out only what those show is — and both are reactions in the field's
   * own sense: the page is different afterwards. `list/aim.ts` is the rule.
   *
   * `showing:set` is deliberately not declared. This module shows checklists,
   * and a checklist is not a thing anybody files a checklist against; a row
   * for it in the host's list would be a claim with no consumer. The day
   * somebody wants to hold notes against a checklist, that is the line to
   * add, and the reasoning to revisit.
   */
  /*
   * `tracker` and `dispositions`, which arrived with the shared tracker
   * reading, and both are earned in the field's sense. When
   * `context.tracker.at` moves, the page asks `tracker.get` again and the facts
   * beside a ref's lists change — including a ref that came back `pending` the
   * first time. When somebody marks why a ref closed, the state drawn beside
   * it says the mark rather than the tracker's reason. See `src/view/facts.tsx`.
   */
  /*
   * `parts`, which arrived with protocol 0.29.0. An epic may be divided into
   * parts and a person may pick some of them out in the host's bar; while any
   * is picked, the reading page shows the lists held against the picked
   * parts' references, files and the sections in them and puts the rest aside
   * (saying so only where that leaves the page empty). A list held against
   * the whole paper stays: every part is a part of it. The page is different
   * afterwards, which is the field's test. The rule is the protocol's
   * (`useFocus().narrow`); `list/focus.ts` is each list's anchor. The
   * picking is the host's own control, so nothing is declared in `uses` for it.
   */
  /*
   * `content`, which arrived with the "Tests pass" items (protocol 2.27.0). Any module that runs
   * things publishes `runs.json` in its own folder, and the host's watch of `.kehikot/` moves
   * `context.content` when one changes. The page reads the run results again then — every
   * source, because it must not know whose they are — and the items beside a ref's lists change.
   */
  reacts: ['selection', 'passage', 'containers', 'tracker', 'dispositions', 'parts', 'content'],
  /*
   * `filters:set`, for one press (Jalez/kehikko-checklist#32). While containers
   * are picked out a ref somebody clicks is set aside, and the pane says so
   * with a way out: "Show gh#105 instead" moves this container's own aim to
   * everything on this kehikko. It moves this container's filter and nothing
   * else — never another container's pick, which is the host's own control
   * and has no method.
   */
  /* `services:read` (protocol 2.81.0): `services.find` for `work.queue`, so where test steps go is said in
     the words of the work queue the host names (workQueue.ts), and not at all without one. */
  declares: {
    protocol: `>=${PROTOCOL} <${PROTOCOL + 1}`,
    uses: ['events:emit', 'filters:set', 'projects:pick', 'state:keep', 'trackers:read', 'address:open', 'services:read', 'objectives:person'],
    storage: true,
    prompt: false,
  },
  /* The service other modules use this one through (protocol 2.83.0), so none of them names it: the
     person's checklists, held against work, answered item by item. The tools on this module's door
     are said here and nowhere else. */
  services: {
    [CHECKLIST_HOLDER]: {
      name: 'Checklist',
      tools: { list: 'checklists', create: 'create_checklist', add: 'add_checklist_item', hold: 'hold_checklist', check: 'check_item' },
      /* 2.85.0: `checklists` also takes `format: 'json'` and answers the protocol's JSON shapes. */
      formats: ['json'],
      /* 2.190.0: the standing checklist for one ref, and the person's answer pressed in another module's page (forRef.ts). */
      forRef: { read: FOR_REF_PATH, answer: FOR_REF_ANSWER_PATH, evaluate: EVALUATE_PATH },
    },
    /* 2.85.0: the one folder this module keeps under `.kehikot/`, and is the only writer of. */
    [MODULE_FOLDERS]: {
      name: 'Checklist',
      folders: [{ folder: 'checklist', says: "The person's checklists, what each is held against, and every answer to an item.", derived: false }],
    },
  },
  health: '/healthz',
})
