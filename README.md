# Checklist

Checklists somebody wrote for a **type of item × a role** — merge requests as
reviewer, issues for any role, papers as author — across the project or one epic,
with **lines just for one item** on top, and shown for the item a person picks,
**from the angle they want**. As exceptions, a list can still be held against
particular items by hand: a ref, a paper, one file or heading of it, a module's
container in a space. **Nothing here ships a list.**

An app first. It holds every checklist a person or an agent has made, what each
is held against, and every tick anybody has filed on one — **inside the project
those checklists are about**, under `<project>/.kehikot/checklist/`, as plain
JSON beside the work (see [Storage](#storage-and-purge)).
It has its own page, its own port and its own MCP door. A host may frame it, and
then it learns which project is open, where in a paper the reader is, and what
the canvas has picked out.

```bash
./run.sh                 # http://127.0.0.1:7860/app
PORT=7861 ./run.sh       # somewhere else
bun run register         # tell a host on this machine where it is
bun test && bun run typecheck
```

## One target, and one checklist per type

The person, who owns this module:

> "It should ONLY show the checklist for the module that's currently picked, or in the case of
> References, only the referenced item that is picked."

> "In a project, or inside that kehikko, users should select a single checklist for each item
> type, so every item of the same type gets the same checklist. Checklist by default is meant to be
> generic, overarching guidelines to make sure all features are accounted for."

- **Exactly one target** (`list/one.ts`). A container picked as a target on the kehikko wins, and
  its subject is the target: References' picked item, Paper's paper. If several are picked, the one
  picked last wins. With nothing picked, the target is the most recently picked or selected thing:
  a ref clicked, or the passage the reader moved to. With neither, nothing is shown, and the page
  says how to pick something. It never shows a union of everything visible. The footer's readout
  says which target and why, e.g. "For !4233 (picked in References)".
- **One standing checklist per type** (`list/choices.ts`). The types are merge request, pull
  request, issue, task and paper. `choices` in `lists.json` names the one list each type uses in the
  project. The page's kept state (protocol 2.51.0 `useKept`, per container) may override it for one
  kehikko. Every item of a type is read against that list, and against nothing else that is
  standing. The role no longer decides: `applies` keeps its roles, and nothing reads them to choose.
- **The picker** is the header's Checklist menu: "Checklist for merge requests: <name>" for each
  type. It offers the project's lists, then the starters for that type, plus a toggle,
  "Choices for this kehikko only".
  - Choosing is the person's: the `choose` op is refused through the MCP door.
  - A type with no choice shows no standard, and its items offer its starter. Nothing is
    assigned by itself.
  - Making or adopting a standard for a type with no choice makes it that type's choice.
- **Existing data.** A `lists.json` with no `choices` is migrated once, on read. Each type keeps
  the standard that applied to it. Where several did, the most recently used one is kept (its
  latest tick, else when its rule was made), and the rest become unassigned standards. The help
  says this once.
- **Agents.** `checklist_for` with an item returns its type's single chosen checklist. When none
  is chosen, it says so and names none.
- **How to use** (protocol 2.52.0 `help` in the manifest) states these rules for the person.

## Standing checklists, and one-off lists

A checklist here is first of all the person's **standing expectations for a kind
of item**: what every pull request, merge request, issue or paper owes — good
practice, the project's patterns, what they expect an agent to do in all such
work. Such a list *applies* to types × roles (see below) and is in front of every
item of that kind without anybody holding it. Everything else — a list held
against particular items by hand, or the lines added for one item alone — is a
**one-off**, and is called that wherever it is drawn or answered. The standing
ones always come first: on the reading page, on the manager, and in what
`checklists` and `checklist_for` answer an agent.

- **The standards are the person's.** Through the MCP door an agent may answer
  any line (`check_item`) and add one-off lines for one item (`add_item_for`).
  Making a list standing (`create_checklist` with `types`, `hold_checklist` with
  `types`) or changing a standing one (`add_checklist_item`,
  `reword_checklist_item`, `move_checklist_item`, `drop_checklist_item`,
  `hold_checklist`, `checklist_for` with a module) is refused unless the call
  carries `person_asked` — the person's own words asking for it. The rule is in
  `change()` (`list/checklists.ts`, `standardIsThePersons` in
  `list/standing.ts`), so it holds for every caller. The page is the person and
  is not asked.
- **Test steps belong in a work queue.** The tool descriptions, the guidance and
  the session notes say plainly that test runs, builds, verification commands
  and one-time test steps go in a work queue module when one is installed (their results show
  here as automatic items), and an agent that creates a one-off list is told it
  made one and where such lines belong.
- **Starters.** `list/starters.ts` holds a few standing checklists — pull and
  merge request standards, issue standards, paper standards — the person can
  adopt with one press (the manager's Starters, or the header's Create menu).
  Never made by themselves and never through the MCP door; a list adopted from a
  starter keeps `origin: "starter:<id>"`, so the same one is not adopted twice.
- Existing lists keep working: a list with no types is a one-off, exactly as it
  was held.

## At a glance, and more as the container grows

Each picked item opens with its **glance**: which item it is (kind, ref and the
tracker's title), and three tiles — **Progress** (a ring of answered of all,
beside a step sparkline of how the answers came in), **Failing** (how many fail
or are blocked, with every line's state as one slim stacked bar) and **Working
on** (the lines marked working). A tile's title and number are a row of their
own above its plot. Every plot has its sentence, and answers hover and keyboard
focus with a compact tooltip — "7/12 done · 2 failing", a point's "3 ticked at
14:02", a segment's "2 failing of 12" (arrows move between points, Escape
closes). Colours are the page's tokens in both themes. Tiles stack under 360 px
wide; a tile under 260 px draws a sparkline with no axes or gridlines
(`glanceLayout` in `src/components/glance-layout.ts`). The page picks a level
from its own width and height (`levelOf` in `list/glance.ts`): one or two grid
rows tall (under 96 px, or 150 px when the tiles would stack), each item is one
line — "gh#105 · 7/12 · 2 failing" with a tiny ring, which is also what the
host's footer reads; under 240 px tall, the glance alone; from there, the glance
and every list's lines with their states; at 560 × 560 and more, each item's
history too — who answered what, when, and how they know. Who answered is said
there (and in a state's tooltip), not on the rows.

**Header and footer.** The header is how the module is set up: View (the
reading page, Manage checklists, Storage), which **Checklist** of the ones in
front (when there are several), the **Angle**, and **Create** — New checklist,
the starters, Copy from another project. The footer is what is going on now: the
item the lists concern, a **Progress** meter, how many **failed or blocked**,
and what is **being worked on**; on the manager, how many standing and one-off
lists there are. Nothing is in both.

## The model, which is one sentence long

A **checklist** is a named thing a person created. It is **applied to a target**,
and a tick belongs to the **(checklist, target, item)** triple — so the same list
held against `gh#105` and `gh#106` keeps two independent sets of ticks, because
those are two pieces of work and finishing one says nothing about the other.

A **target** is a tracker reference (`gh#105`, `!44`, `#12`) or a place in a
paper (an epic, optionally with a section of it). See `list/targets.ts` for what
a paper target IS and, in particular, for the honest account of what happens to
its ticks when the paper changes underneath them.

A target can also be **one module's container in one space, whatever kehikko
shows it** — Flows in the billing space, say — for a list about how a module's
work is run there. Since protocol 2.133.0 a module's container belongs to the
space (its instance), so the list is kept under the protocol's instance key
(`instance:<space ids joined by />:<module>`, the project itself being the empty
path); it is in front in that space whenever that container is (every container
while nothing is picked out, only the picked-out ones while some are), a kehikko
swap keeps it and its ticks, and the same module in another space is another
target. The edit page offers the modules in the space it is in; an agent passes
`instance` (e.g. `billing:kehikot.flows`) to `hold_checklist` and `check_item`.

Older releases held such a list against the pair (kehikko, module), with each
epic's run ticked apart (`kehikko:<key>/<module>/<epic>`). Those holds are kept:
a space with no hold of its own reads the older hold on the kehikko showing it,
with its ticks for the space's top-level id, and it can still be ticked and
released. A pair is never held anew.

A checklist **is held against** one or more targets — **as many as it needs; there
is no limit**. That is a stored property of the list — one entry per target under
`targets/<list>/` — set on the list's edit page or through `hold_checklist`, and by
nothing else. When the folder grows, a person sees it and decides what to purge
(View → Storage).

### A type of item × a role, and lines just for one item

The person, who owns this module:

> "The idea in the Checklist module is that you can create checklists specific
> to a type (issue, paper, MR, PR, task) + role (assignee, reviewer, etc.)
> combination across the project, while also being able to add
> instance-specific checklist items on top. I don't want to see a list of
> specific items to pick their checklist; it should always show the
> checklist(s) for an item we have picked, from the angle we want."

`list/standing.ts` is the rule.

- **A list applies by rules: types × roles**, each across the project or the
  refs one epic names (`applies` on the list in `lists.json`; nothing per item
  is written for one). Types: **issue**, **merge request** (`mr`), **pull
  request** (`pr`), **paper**. Roles: **assignee**, **reviewer**, **author**, or
  **any** role — the person's angle on the item, not a fact about it. A rule for
  any role applies from every angle.
- **Which type an item is, is the tracker's to say.** The page asks the host
  (`tracker.get`): a row's `kind`, and for a change its `tracker` — a GitLab
  change is a merge request, a GitHub one a pull request. A GitLab spelling says
  its own (`!7`, `#12`). When nothing has said (`gh#41` with no row), the pane
  says so — "The tracker has not said what kind of item gh#41 is, so … is not
  shown for it until it does" — and does not guess. A paper is the paper an epic
  is aimed at, as a paper target always was.
- **Task is a GitLab task.** The host's tracker reading says when a GitLab
  issue is a task (`workItem: 'task'` on the row, protocol 2.11.0), and
  `typeOfRow` makes that row a `task`, never an `issue`: a list for tasks is in
  front of it and a list for issues is not, and its section says "task". A
  GitLab `#12` nothing has read yet may be either, so the pane waits for the
  tracker unless the lists for issues and tasks agree. Other work item types
  (incident, test case, …) are issues here. A host or a GitLab that does not
  say a row's work item type gives a task as a plain issue. (`TASKS_KNOWN` is
  true; with it false, `task` was refused and shown unavailable.)
- **The angle** is the header's switch (View → Angle: *My role (automatic)*,
  *As assignee*, *As reviewer*, *As author*, *Any role*). Automatic is the
  person's own roles on each item from the host's `myRoles` (asked or done
  reviewing is reviewer); several roles are each read, and each list says
  through which; none, or none known, is any role. The choice is remembered per
  container: a host keeps nothing of a header, and the one thing it keeps per
  container is the filter choice, so the angle is offered as a filter group too
  and a press writes it there (`filters.set`). Lists that would apply from
  another role are not drawn; the item's section names those angles, one press
  each.
- **Ticks are each item's**, whatever the angle and whichever rule put the list
  in front: filed under the item's own key (`ref:gh#105`, `paper:thesis`)
  exactly as a list held by hand. A tick through a rule holds nothing; Storage
  counts such ticks as in use and Purge never takes them as released. Removing a
  rule keeps them; applying again brings them back.
- **Lines just for one item** (`add-for`, `add_item_for`) live on a list of that
  item's own (`only` in `list/shapes.ts`), made with the first line, held against
  the item, gone with the last. They are drawn last in the item's section as
  "Only for gh#105", ticked with the item's ticks, reworded and dropped in place
  (its Edit press edits the lines where they are), and kept whatever happens to
  the lists that apply. A person's tick on one is safe from an agent like any
  other.
- **Jalez/kehikko-checklist#31's holds carried over.** Every issue is
  issue × any role; every change is merge request + pull request × any role, each
  keeping its epic and when it was made. `lists.json` is read that way
  (`migrateStanding`) and written as rules at its next write; the ticks never
  moved.

### What the reading page shows

- **Nothing picked**: one sentence — "Pick an issue, MR, PR or paper to see its
  checklists." — and *Manage checklists* in the strip below. Never a list of
  items to choose from.
- **An item picked** — a ref selected on the canvas, or what the containers
  somebody picked out show (not every ref every container lists), or the paper
  while a reader is in it or parts of it are picked: one section per item, its
  first line saying the angle ("As reviewer on !123"), then every list that
  applies to it from that angle, every list held against it by hand, and its
  own lines.
- **Nothing applies**: said from the angle ("No checklist applies to !123 as
  reviewer."), with *Add a checklist for merge requests as reviewer* — a list
  made with that rule and opened for its first line — and *Add an item just for
  !123*.
- **Doors.** The edit page sets each rule's types and roles (multi-select) and
  its epic; the holds by hand are under *Only for these items*. `hold_checklist`
  takes `types` and `roles` (and `every`, the old spelling); `checklists` and
  `checklist_for` with a ref or an epic and no checklist answer what applies, from
  `role` or the person's `my_roles`; `add_item_for` adds a line just for one
  item. `check_item` refuses a rule — name the item.

## A list's targets are assigned, and the reading page shows what is in front

The owner said it three times, and this is the third:

> "I want to be able to connect one or more checklists in papers case to sections
> or tex files and I want that to stick. … I dont want it to be able to change on
> the fly, only when I am in edit mode of that checklist. I want to be able to
> separately access a list of checklists available in the project. But by default
> when I am scrolling in a paper i want to see the checklist(s) that I have
> assigned for that section/file in question. … Or, in the case of selecting a
> specific issue or an mr or a pr, I want to see the checklists specific to those
> issues etc. Its all about knowing what is selected or seen in the app that's
> important in the consumer/provider relationships."

Two versions of this module missed it. The first aimed one list at whatever the
reader had scrolled to. The second kept one list on screen and, on every scroll,
chose among the targets that list had TICKS against — a pairing came into being
the first time somebody ticked something, and never before — calling anywhere
else "not held here" and offering a press to hold it there. The owner's own store
said what was wrong with both: seven chapter checklists and `"ticks": {}`. Every
one of them was about a chapter, and not one of them was held against anything,
because nothing had been ticked yet. The connection they asked for could not be
written down.

So it is written down. `list/holding.ts` is the argument and `showing` is the
whole of the decision:

- **What every list is held against.** Facts about the lists, made by a person on
  the edit page, durable, in the file.
- **Where the reader is.** The ladder under their passage — section, file, paper,
  narrowest first — and the references the canvas has selected. Facts about the
  moment. Together they are "what is selected or seen".

Every list held against something in front of the reader is shown, against that
target, with that target's ticks. A list held against the whole paper is in
front of a reader anywhere in it, and one held against a file is in front of a
reader in any section of it — the search walks outward, because a claim about
the paper is a claim about everywhere in it. Where a list is held against a
section and the file around it, the closer one is shown. **Nothing is invented**:
a reader four chapters from the one a list is about sees the other lists, or
none, and one line saying so with the way to every checklist beside it.

Several apply at once, and they are all shown — "the checklist(s)" is plural.
Seven chapter lists and one for the whole thesis means a reader in chapter 3 sees
two, stacked, each foldable. A list held against `gh#105` and against the file
the reader is in, with `gh#105` selected, is in front of them twice, and is
shown twice, each instance saying which target it is; collapsing that to one
would be this program picking. Selected references lead, in the canvas's order.

### A click the picks set aside is said

While containers are picked out and this container follows them, what is in
front is what THOSE containers show (`inFrontOf` in `list/aim.ts`), so a ref
clicked in References does not change the pane. The rule stays; the pane now
says it (Jalez/kehikko-checklist#32). When the canvas selection holds a ref
the pane is not showing because picks narrow it, one line above the lists —
whether or not the picked containers have lists — says *"You clicked gh#105,
but flows is picked out, so this shows what that container shows."*, with two
ways out:

- **Show gh#105 instead** — one press: this container's own aim filter goes to
  *everything on this kehikko* (`filters.set`, capability `filters:set`). A host
  that will not move it gets a line saying where to choose it by hand.
- **Unpick flows** — a container's pick is the host's own control and no
  method moves it, so the line names where it is: untick the box in its
  header.

The `whyEmpty` sentences are unchanged and still say what the picked
containers hold.

### Focused on parts of the epic

An epic may be divided into parts, and a person may pick some of them out in the
host's bar. `context.parts` lists every part of the open epic with the
references and the documents the modules hold for it, and flags the picked
ones; this module says `reacts: ['parts']`. The rule is the protocol's
(`kehikot-module-protocol` 1.2.0, `docs/parts.md`): the page narrows with
`useFocus(context).narrow(lists, anchorOf, { noun, keep })` and has no rule of
its own. `list/focus.ts` is the anchor each list answers:

- **Nothing picked** — an epic with no parts, no epic, a host that has never
  heard of parts — and the reading page is exactly what it was.
- **A list held against a reference** answers `{ ref }`: in front only while a
  picked part lists that reference.
- **A list held against a file of the paper, or a section in one,** answers
  `{ file }`: in front only while a picked part has that document. A target is
  stored as the file's id — its path inside the project, without the extension
  — so the server asks the disk which file spells it and answers the path
  beside the lists (`positions` on `/api/here`). The protocol matches it
  against a part's `documents` (relative to the project) and, for a host from
  before 1.2.0, its `files`. A file no part has (`main.tex`) is outside every
  pick.
- **A list held against the whole paper** answers `{ whole: true }` and stays
  under any pick: every part is a part of the paper. So does a list held
  against a module's container in the space, which is the space's whole.
- **The list being edited is kept** (`keep`), whatever is picked.
- **Nothing here names another module.** A path an agent spells from the
  folder an epic's paper is kept in is looked for in every
  `.kehikot/<folder>/<epic>/` the project has (`file/open.ts`).
- **While a part is picked, the parts say what is in front**, not the passage
  or what the containers beside this one show: the page asks for every list of
  the epic's paper (`/api/here?whole=1`) and narrows that, so the lists are the
  picked parts' own — a section's list too, though no caret is in it. A neighbour that has gone quiet on another
  chapter cannot put that chapter's list under the pick. A container somebody
  picked out still narrows, and the parts are applied to what it shows.
  References are as they were: the selection and what the containers show.
- **The reading page prints nothing about it** while there is a list to
  draw: no line, no count of what was put aside. The host's bar shows the pick
  and the lists are the message. Only if the focus leaves nothing does the
  empty page say one sentence, where the lists would be — the protocol's:
  `No checklist is in the picked part.`
- **A change of parts writes nothing.** Every tick stays in the file under its
  own checklist, item and target, and is back on screen when the pick is.

With no part picked, a paper beside this page says it is showing every file it
has, and every list held against any of them is in front. The ones under the
reader — their own file or section, the whole paper, a selected reference —
start open; the rest start folded, one line each with its count, so the page
reads as the paper's progress with the reader's chapter open in it.

The lists are put aside after the server answers, which is what lets the page
count them. Only the reading page
is narrowed: the list of every checklist and the edit page hide nothing, so
they say nothing about a focus.

**Nothing on the reading page changes what a list is held against.** The row
that read `Reading <file>` with a `change` press, the screen that said "not held
here" with a press to hold the list there, and the sentence about nothing having
been ticked yet are all gone — the owner called them useless, and they were,
because the thing they explained no longer happens. What survives is one muted
line under each name saying which of its targets these ticks belong to, because
two lists of ticks with nothing saying which is which is the two-halves-
disagreeing failure this workspace keeps finding.

`release` never deletes a tick: the ticks against a released target stay in the
file and come back the moment the target is held again, because "I no longer
want this list in front of me in chapter 3" and "forget what was done in chapter
3" are two sentences and only the first was said. A tick made over the MCP door
against a target the list is not held against holds it, and the sentence back
says so — an agent that names a reference has named it, which is the opposite of
a list re-pointing itself because somebody scrolled.

## The ladder the reader is standing on

The host broadcasts a `passage` — a file, a place in it, and the words that were
there — and this module opens the file through its own fence, finds the heading
those bytes fall under, and reads **the whole paper**, **the file**, or **the
section**: a title and the paragraphs beneath it, up to the next heading of the
same or a shallower level. Three rungs, no passage rung, and the reason there is
no fourth is in `list/scope.ts`. The ladder is a position and nothing else: it
is never trimmed, never offered to the host, never remembered. There used to be
a grain filter in the container header — `section` / `file` / `paper` — which
trimmed the ladder one list was looked for on; it went with that model, and the
page now sends an EMPTY offer once it is hosted, so a host still holding a grain
for this container lets it go. `src/app.tsx` says why that is safe to say now and
was not before.

The scanner is this module's own, small, and honest about what it does not read —
`file/sections.ts` — for the reason `kehikko-notes/notes/annotations.ts` argues:
modules meet through the host or not at all, and making the paper module this
one's data source would be a dependency neither manifest declares.

The edit page offers the paper's own files and the headings inside each of them,
found by the same scanner through the same fence (`file/outline.ts`,
`/api/outline`, asked for while a list is being edited rather than on every
context). A paper begins at the nearest directory holding a `.tex` that declares
a `\documentclass`, climbing from the file the reader is in — so the page keeps
the last file of a paper it saw for the session, which is the one place a
position outlives its context, allowed because it decides only which files are
OFFERED and never which are held. With no file ever seen it says to open the
paper, and still offers the whole paper from the epic alone. **The box is still
there at every size**, because a reference must not be blocked by a picker.

## Three screens: what is in front, one list's edit page, and every list

The **reading page** is the default and answers "what do the items I picked
owe, from my angle": a section per item, and in it every instance — a list's
name, its count, why it is there (which types × roles, or held by hand), and the
items, tickable. Nothing on it changes a list, a row is a mark and a line of
text with no furniture beside it at any size, and one press per instance leads
to its edit page — except an item's own lines, which are edited where they are.
A strip at the bottom leads to *Manage checklists*.

In an app that draws module footers (protocol 2.38.0, `kehikot.footer`) that strip, and the manager's
*Copy from another project* and *Storage* row, are declared as footer items (`src/wire/footer.ts`) and
the page draws none of its own; what went wrong stands in the footer as a sentence. Any other app gets no
footer and the page draws its own rows as before. The edit page keeps its own rows: they belong to what
it edits.

The **edit page** is where a list is changed: what it **applies to** — types ×
roles, and the epic each is narrowed to — then what it is held against by hand,
under *Only for these items* — the targets it has, each releasable with one
press, and a picker of the paper's files and headings, the canvas's selected
references, and a box for a reference — and then add a line, press one to reword it, move it up or down, take it off,
and remove the checklist. Nothing on it is ticked, because an edit is a change to
the LIST: an item added is added for every target it is held against, and an
item removed takes every tick on it with it. The sentence explaining how ticks
are KEYED lives here, beside the targets it is about. `Done` goes back to where
the reader came from.

**Storage** is the fourth: what every list takes up, and Purge — see
[Storage and Purge](#storage-and-purge). A host draws a **View** menu in the
container header (`kehikot.header`) with *In front*, *Manage checklists* and
*Storage*, and the Angle; the option id `storage` is the one a host's own Storage overview
presses to open this page's. Unframed, *Storage* is a press on the list of every
checklist.

**Manage checklists** is the third screen, reached on purpose from the reading
page and never in front of it: every list by name, what each applies to and how
many items it is held for by hand — a list that applies to nothing is shown
nowhere on the reading page, and this row is the one place that says so — a
press to open one, a box to start one, and the way to copy one from another
project. An item's own lines are not listed here; they are that item's. A new list opens on its edit
page, because the next thing to do with it is say what it is held against.

## What it does with nothing else running

- **The picked item's checklists, and only those.** No pick-or-create screen on
  first view, no list of items, no default and no guess: the reading page opens
  on the lists that apply to what a person picked, from their angle, which may
  be none, and says so in one line. Managing the checklists is one press away.
- **A store inside the project.**
  `<projectPath>/.kehikot/checklist/` holds every list, every item, every hold
  and every tick for that project (`lists.json` and `targets/`), with the
  `papers.json` it migrates from beside it. The folder names, the joins and the `.gitignore` text are
  `kehikot-module-protocol`'s, so four modules cannot spell them four ways.

  `.kehikot` is the app; a *kehikko* is one canvas. Both words appear in this
  repository and they do not mean the same thing — the folder takes the app's
  name because what is in it belongs to every canvas a person has rather than to
  one of them. Each module gets a folder of its own inside it, named after its id
  with `kehikot.` taken off, which is what lets this app keep two files without
  either needing a name that says whose it is, and what makes
  `rm -r .kehikot/checklist` a sentence somebody can say.

  **The path is the partition.** Nothing here is keyed by project, because the
  file that was opened is already one project's — switching project is opening a
  different file, not filtering a bigger one. Two projects cannot see each
  other's lists, and there is no code path by which they could.

  **`projectPath` is nullable, and null is not a guess.** No project open, or a
  host with no filesystem, and the container says there is nowhere to read or write
  and offers nothing to press. It does not fall back to this app's folder or to
  `process.cwd()`: a guessed location writes somebody's list into a repository
  they will never open, under a screen saying it was saved.

  **The folder is ignored, once.** `.kehikot/` — the whole of it, not this one
  module's folder inside it — is appended to the project's `.gitignore` the first
  time this module's folder is made, with a comment saying what it is and that
  removing the rule is how you share it. Append-only, never a rewrite: this is a
  file in the user's own repository.

  The search for a repository walks UP from the project, and the write stays at
  the project root. A real case forced that: the thesis at
  `…/CS-DEGREE/05_drafts/thesis_latex` has no `.git` of its own and sits inside
  the CS-DEGREE repository, so a `<project>/.git` check would have left its
  `.kehikot/` turning up in somebody's `git status` with nothing ignoring it. Git
  honours a `.gitignore` in any directory, so a rule beside the folder does the
  job without this app editing a file three levels up. A project with no `.git`
  anywhere above it gets nothing.
- **Its MCP door**, `/mcp`, with eleven tools:

```
checklists             every list; with a ref or an epic and no id, what applies to that item from
                       an angle (role, or my_roles); with an id, that list held against a target
create_checklist       start one under a name
hold_checklist         types × roles (types, roles, epic), or a ref, a paper, a file, a heading or a
                       container by hand — or release: true
checklist_for          with a ref or an epic: what applies to it, as checklists does; with a checklist
                       and module: which module's work it is for (null: every module's)
add_item_for           a line just for one item (ref, or epic for its paper)
add_checklist_item     a line on the end
check_item             answer it FOR A TARGET (state: passed | failed | na), or done: false to take your answer back
reword_checklist_item  the same item, sharper words, same id and same ticks
move_checklist_item    positions count from 1; past the end means the end
drop_checklist_item    off the list for good, with its ticks on every target (refused while a person's tick is on it)
```

`check_item` signature: `{ project, checklist, item, ref | epic [, section | path…]
| kehikko, module, epic, state?: 'passed' | 'failed' | 'na', note?, done?: boolean, agent? }`.

Every one of them refuses in a sentence that names what to do instead, and
`position: "up"` is refused rather than read as 1 — a tool that silently
reordered somebody's list would be worse than one that failed. There is no
`forget_checklist`: removing a list takes every tick anybody ever made on it and
is the one irreversible act here, so it lives on the page behind a two-press arm.

## What the tracker says, beside a ref's lists

Checking "pipeline green" or "the description explains the why" used to mean
leaving the page to read the issue or change somewhere else
(Jalez/kehikko-checklist#1). The host now reads GitHub and GitLab once for every
module, and the reading page asks it — `tracker.get`, capability `trackers:read`,
with the refs its lists are held against and `detail: 'detail'`. Under the name
of every instance held against a ref: its title (the link out), its state — with
why it closed, a person's mark from `context.dispositions` beating the tracker's
reason — draft, pipeline, review and labels, and one press down the description,
the files, who approved and the head commit. A ref not read yet says the tracker
is being asked; the page asks again when `context.tracker.at` moves
(`reacts: ['tracker']`), so a refresh pressed anywhere lands here.

On the edit page every line can name one fact as its **evidence** — state,
draft, pipeline, review, approved by, labels, files, description or links. The
reading page then shows that fact under the line, and a tick made there keeps
what it said ("pipeline: success at 4f6d7bb"). When the ref moves on — new
commits under a fact about one commit, or the fact reading differently — the
tick says it is **stale**, and stays ticked. Nothing ticks itself: a fact is a
reason to press, never a press. The rule is `list/evidence.ts`; the drawing is
`src/view/facts.tsx`. An agent reading a list is told which fact a line is
checked against, and finds out what it says itself — this app's server still
reads no tracker and holds no token. A host that does not grant `trackers:read`
gets the page as it was before, with nothing drawn from a tracker.

## Tests pass, from what ran

Any module that runs things — a test suite, a typecheck, a build — publishes what each run said
about a piece of work as `.kehikot/<its folder>/runs.json` (protocol 2.27.0, the protocol's
`docs/runs.md`). The server reads every one of them with the protocol's `readRuns`, which asks every
folder under `.kehikot/` and names none, and keeps the newest run of each label on a ref
(`latestRuns`). This module names no publisher and does not know who they are; `list/runs.ts` is the
whole of it, `GET /api/runs?project=…&refs=…` is the page's read.

Under a picked ref's angle line, above its lists, each label is one item, "Tests pass: <label>"
for a run of checks (kind `verify` or `push`) and "Passes: <label>" for any other kind (a build, a
task), with the run's state in words — Queued, Running, Passed, Failed, Cancelled — and a shape, and
"from a run" on every row. It is ticked while the newest run of that label passed and unticked
when a newer one is queued, running, failed or cancelled. It has no box: a run's item is the run's,
and the way to change it is to run it again. A person can **Hide** one; the hide is kept by (ref,
label) in `runs-hidden.json` (`POST /api/runs`, behind the page's ticket) and stays through newer
runs, and "Show N hidden" draws them again with **Show**. The page reads them again when
`context.content` moves (`reacts: ['content']`), which the host's watch of `.kehikot/` does when a
`runs.json` changes. The `checklists` and `checklist_for` tools list them for a ref, marked
automatic; `check_item` cannot tick them.

## Passed, failed, not applicable, working, blocked, unchecked

For one target, an item is in one of six states. **Passed** is a tick; **failed**
and **not applicable** (`na`) are ticks that say so; **working** (somebody is on
it now) and **blocked** (it cannot be answered yet; the note says why) say where
a line stands before it has an answer; **unchecked** is no tick at all. Each
carries its note (how the person or agent knows) and who set it. Progress counts
passed and not applicable.

- A tick stores `state: 'passed' | 'failed' | 'na' | 'working' | 'blocked'`. A
  tick written before states existed has none and reads as `passed`: every old
  tick meant exactly that. `working` and `blocked` are new values; a file that
  holds one is not read by a version before 2.11.0.
- The page draws each state with a shape and a word, never colour alone: `✓`
  Passed, `✗` Failed, `–` N/A, an empty box when unchecked (spoken as "not
  checked"). Pressing the line sets Passed (and takes it back when it is
  already Passed); the small Failed and N/A buttons beside it set those, and
  pressing the one that is on clears it — and Working (`…`) and Blocked (`‖`)
  beside them the same way. The count stays `passed/total`, with
  `N failed · N blocked · N working · N n/a` said in words beside it, so a
  failure never reads as nearly done. View → Storage counts ticks of every state alike.
- MCP `check_item` takes `state` (`passed`, the default, `failed`, `na`,
  `working` or `blocked`);
  `done: false` still takes the tick back and has no state (the two together are
  refused). `checklists` for a target prints `[x]` passed, `[!]` failed, `[-]` n/a,
  `[~]` working, `[/]` blocked and `[ ]` unchecked, each with `(by, over MCP: note)`, then one line
  `passed N · failed N · n/a N · unchecked N` under the heading.
- **A tick the person made is theirs.** One made on the page (`viaMcp: false`)
  cannot be changed or taken back over MCP, and neither can the item that holds
  it be dropped that way: the agent is refused in a sentence and the file is not
  written. The page may overwrite any tick, and an agent may change its own. A
  disagreement is something to say in words. The rule is in `change()`
  (`list/checklists.ts`), so it holds for every caller of the MCP door.

## An agent may tick, and may never do it anonymously

An earlier version of this module had a hardcoded `agreed` item that an agent was
refused, in words, because an item asking whether a PERSON has agreed to
something, which the party doing the asking can tick, is a formality with a box
beside it.

That gate is gone with the hardcoded lists, and this is what it meant. Every item
here is a line somebody typed, and an agent is very often the one who did the
work — refusing the tick would leave a person hand-ticking work they watched
somebody else do. What survives is the half that was doing the actual work: the
tick is never anonymous about its origin. Every tick names its author and carries
`viaMcp`; `check_item` answers the agent with "… is ticked for `<target>`, by
`<name>`"; and one press takes it back. Somebody who wants an item only they may
tick writes it as a question and unticks what they disagree with.

**The row no longer prints it.** It used to read "ticked by claude, over MCP",
and the owner's judgement is that in a 220-pixel column that is not information:

> "in checklist, information about what checklist items is and isn't written by
> Claude is not important information, get rid of it."

So the display went and the record did not — `by` and `viaMcp` are still written,
still stored, still in the file and still in what the MCP door says back. What
made an agent's tick safe was never the badge under it; it was that the claim is
reversible by the person who can judge it, and that is a property of the row,
which still has it at every size. See the essay on `ItemRow` in
`src/view/here.tsx` for which half of the old argument that overtakes.

## Nothing is remembered per kehikko, and `state:keep` is no longer declared

This module used to remember which checklist was picked, per kehikko, through
the host's kept state (`list/keep.ts`), and open on it. There is no pick any
more: what a container shows is every checklist held against what the reader is
looking at, and the holding is stored on the list in the project's own file. A
remembered pick beside that would be a second answer to "which list is in front
of me", and the two would disagree the first time the reader scrolled. So
`list/keep.ts` is gone, `state:keep` is not declared, the kept string a host may
still hold for this module is ignored on the greeting, and a null kehikko needs
no screen of its own — nothing is keyed by it.

## What was deleted, and why it was safe

This module used to hold three kinds of list. Two were DERIVED and hardcoded —
what a merge request owes and what an issue owes, whose items were `case` arms in
a `derive()` function and whose wording shipped in the program — with a settings
store on top for rewording them, exempting them per tracker and adding items. The
third was hand-written, one per paper, keyed by epic.

The derived half is **deleted**: `derive/`, `list/shipped.ts`, `list/store.ts`,
`list/view.ts`, `list/ticks.ts`, `src/live/`, the `mr_checklist` and `check_mr`
tools, `/api/standings`, `/api/known`, `/api/lists`, `/api/tick`, the seven
verdicts and the `live:read` capability. It was safe because **nobody typed any
of it**: the items were this program's own opinion about somebody else's work,
and the ticks against them were ticks on that opinion. Every mechanism that made
the opinion bearable existed only to soften it, so removing the opinion left
nothing with a subject.

The paper half is **migrated**, once and idempotently, on read: a hand-written
list of what a paper owes is not a special kind of thing under the new model — it
is an ordinary checklist held against a paper target. Every line, every id, every
tick with its author, its time, its `viaMcp` and its note comes across, and
`papers.json` is left on disk. See `list/checklists.ts` and
`test/migration.test.ts`. Under assignment such a list comes across **held
against its paper**, ticks or no ticks, because being about one paper was the
whole meaning of the old store's key.

**Targets are migrated the same way**, on read, once. A file written before
`targets` was stored has no such field on any list, and under that version a
tick WAS the assignment — so every list gets exactly the targets its tick map
already named, and a list with no ticks gets `[]`, which is the truth of the
owner's own file: seven chapter lists, held against nothing, waiting to be held
on their edit pages. No tick is touched. The field is `optional()` in the schema
rather than defaulted, deliberately, so that an absent array (an older file)
and an empty one (somebody released every target) stay two different facts and
a release does not undo itself on the next read. `test/targets.test.ts` opens a
copy of the owner's real store and asserts all of it.

The move out of `data/` is a second one, and it is a script rather than a read
because this store has no project column — nothing in the old file says which
project any of it belongs to, so a program that picked one would be guessing:

```bash
bun dev/migrate.ts /absolute/path/to/project           # says what would move
bun dev/migrate.ts /absolute/path/to/project --apply   # moves it
```

It copies, reads the new file back **off disk**, checks every checklist, item
and tick survived, and only then renames `data/checklists.json` to
`data/checklists.json.migrated` — renamed, never deleted. A migration that
half-happens leaves somebody's lists in two places with nothing to say which is
current, which is worse than one that never started. See `test/migrate.test.ts`.

Two arguments from the deleted files were carried rather than deleted with them,
because they are still true: the store **refuses to write when its file will not
parse** (for authored prose, "empty" and "broken" must not be indistinguishable,
and there is no shipped list to fall back to), and **ordering is the array's
order and not an `order` column** (two sources for one fact, and a partial write
leaves two items claiming position 3).

## Removal is a two-press arm, not `window.confirm()`

Measured, in the host's own frame:

```
[console] Ignored call to 'confirm()'. The document is sandboxed, and the
          'allow-modals' keyword is not set.
confirm() inside the checklist frame returns: false
```

The host frames modules with `allow-scripts allow-forms allow-popups
allow-same-origin` and no `allow-modals`, which is a reasonable sandbox and not
something this module should ask to widen for one dialog. `confirm` returns
`false`, the handler returns early, the button does nothing at all, and there is
nothing on screen saying why. So the second press is asked for in the row, where
it can be seen, and it says the same sentence the dialog used to.

## Storage and Purge

### The layout, and why the one file was split

Up to layout 1 the folder held one file, `checklists.json`, read whole on every
context a canvas sent and written whole on every tick — which is why a list was
capped at 10,000 targets. Layout 2 (`list/book.ts`) removes the cap by making a
read pay only for what is in front:

```
.kehikot/checklist/
  lists.json                   what every list SAYS: name, items, whose work,
                               how many targets it is held against
  targets/<list>/<00..ff>.json one list's holds and ticks, in 256 buckets
  purged/<when>.json           what a purge took out, kept 30 days
  runs-hidden.json             the "Tests pass" items a person hid, by ref and label
  papers.json                  the old paper store, read once, never written
```

A target's bucket is a hash of its **group**: a ref on its own, a paper by its
epic, a module's container by (kehikko, module). So a context opens, per list,
one bucket per reference in front plus one for the paper and one per container,
and a tick rewrites only the bucket it lands in. Every write is atomic (written
beside itself and renamed over), and `lists.json` is written only when what a
list says, or how many targets it is held against, changed. Everything is under
`.kehikot/checklist/`, so what this module takes up is that folder's size.

**On the tree of spaces.** Once Kehikot has moved a project's `.kehikot/` to the
tree of spaces, checklists are the whole project's and so Root's: the same
layout lives in `.kehikot/modules/checklist/`, beside a `moved.json`. The flat
`.kehikot/checklist/` moves there once, whole, on the first read after that
(copied, read back, then switched), and is kept untouched for the person to
remove.

**Migration** runs on the first read of a layout-1 folder, once: the old file is
renamed `checklists.v1.json` (the backup), the buckets are written, then
`lists.json` last — its presence is what says layout 2 is in force. The new
layout is read back and compared with the old file (every list, every hold in
order, every tick count); only then is the backup removed. A failed comparison
takes out what was written and puts the old file back. Idempotent: an
interrupted migration starts again from the backup. A hold migrated from layout
1 takes its list's `at` as `since`, the earliest it can have been made.

**Measured** (`test/storage.test.ts`): one list held
against 50,000 references with 5,000 ticks — a 1.1 MB layout-1 file — migrates
in ~120 ms; then a context asking about two references takes ~0.4 ms, the list
of every checklist ~0.1 ms, a tick ~0.8 ms and a hold ~0.6 ms, and a tick
changes exactly one bucket file. The same data as one file costs ~9 ms just to
parse and serialise on every tick, before the 1.9 MB write.

### Storage

View → Storage shows, per checklist: the bytes it takes (its bucket files and
its share of `lists.json`), how many targets it is held against, released
targets whose ticks are kept, ticks, the last activity (last tick, hold,
release or edit), and — from the host's shared tracker reading
(`tracker.get` with `project: true`) — how many of its targets are finished
(closed or merged). Then the project total, and any purge backups. Without a
tracker reading, *finished* is not counted rather than guessed.

An agent reads the same with the **`storage`** tool (read-only).

### Purge: choose, preview, confirm

Choose a scope and an age, in days or months:

- **Kept ticks of released targets** with no activity for more than N;
- **Finished issues and changes**, finished more than N ago — released, and
  their ticks removed (needs the tracker reading);
- **Whole checklists** with no activity for more than N.

**Preview** says which lists, how many targets and ticks, and the bytes it frees,
and writes nothing. **Purge…** arms and a second press confirms. The preview
carries a digest of exactly what it would remove; if the folder no longer plans
the same (somebody ticked in between), the purge is refused and asks for a new
preview. Changing any choice drops the preview.

**A backup is kept for 30 days by default**, in `purged/<when>.json`, listed in
Storage with its size and expiry, with *Put back* (restores what is not there
now; what was made since wins) and *Delete* (now, for good). Expired backups are
removed by the next purge. The reason it is the default: ticks are records of
work done, and an age is easy to get wrong once. Untick *Keep a backup* and the
page says, before the confirm, that the purge is permanent.

**Purging is a person's.** No MCP tool purges, restores or deletes a backup (a
call asking for one is answered with why), the `/api/storage` POST is behind
this page's ticket, and the View switch is not marked `agents`.

## Prompts

`declares.prompt` is **false**, deliberately. A prompt is prose the host composes
and delivers in a context: unstamped, unversioned, unaddressable, and gone when
the canvas moves. A checklist here is items in this app's own store, each with an
id an agent can name, an author, a time, and a tick per target that says who made
it and whether it came through the MCP door. `manifest.ts` has the argument in
full and names what would have to become true for it to change.

## Security

`declares.storage: true`, and **no `server.cors`**. Framed opaque, this page's
own `/api` calls would be cross-origin, forcing a permissive
`Access-Control-Allow-Origin` — which lets any page in any tab read this origin,
including `/app`, including the write ticket printed into it. With a real origin
the page's fetches are ordinary same-origin requests, no CORS header is offered
to anybody, and the ticket is unreadable from outside. Measured:

```
$ curl -sI -H 'Origin: https://evil.example' http://127.0.0.1:7860/app | grep -i access-control
                                                       # nothing at all

$ curl -s -X POST -H 'content-type: application/json' -d '{"op":"create","name":"x"}' http://127.0.0.1:7860/api/checklist
{ "ok": false, "error": "that press did not come from this app’s own page" }
```

## Measured, not assumed

`bun run test` covers the wire-independent half — 370 tests across the store,
where it lives and what it refuses (a null project, a relative path, and either
level of the folder — `.kehikot/` or `checklist/` — resolving outside the project
after `realpath`), the move out of `data/`, the migration of a real
`papers.json`, target identity, holding and releasing (`test/targets.test.ts`,
which also opens a copy of the owner's real store — seven chapter lists and no
ticks — and asserts every list, item and tick survives the read and comes
across held against nothing), every MCP tool's argument validation, `/api/here`
against a project with two chapters and two lists, the components (with every
case on the reading page asserting the absence of the old `Reading` /
`change` / "not held here" row beside whatever it asserts the presence of), the
section scanner against the owner's real thesis, the scope ladder as a table of
cases, which lists are in front of a reader as another one
(`test/holding.test.ts`, whose fixture is a paper with several chapters, a list
per chapter and one for the whole thing, and a reader who walks out of the
chapter a list is about and back into it, because the bug it exists to prevent
cannot happen in a document with one section in it), and the fence —
`test/confine.test.ts` exists entirely to try to get past it.

happy-dom performs no layout, so what fits at a size is measured in a browser
or not at all. Two Playwright probes are in the repository; a third needs no
Playwright:

```bash
PLAYWRIGHT=/path/to/playwright CHROME=/path/to/chrome-headless-shell \
  node dev/room.probe.mjs     # what fits at 220x300, 320x200, 460x360, 900x700
                              # (drives the previous page's selectors; its numbers
                              #  are the reading `src/view/room.ts` was written on)
  node dev/theme.probe.mjs    # the host's theme, both ways, at both machine settings

# A copy of a real thesis project, a scratch server kept out of the real module registry, and
# the headless shell alone — see the header of dev/here.probe.html.
KEHIKOT_MODULES_DIR=/tmp/ck-probe-registry PORT=7899 bunx vite
chrome-headless-shell --headless --disable-gpu --no-sandbox --virtual-time-budget=40000 \
  --dump-dom 'http://127.0.0.1:7899/dev/here.probe.html?project=/private/tmp/ck-probe-project' \
  | grep -o 'PROBE:[^<]*'
```

`here.probe.html` is what this model was actually driven with, in Chromium,
against a copy of the owner's thesis with its seven real chapter lists. It held
chapter 1's list against chapter 1, chapter 3's against chapter 3 and against
`gh#105`, and the thesis-wide list against the paper, all through the app's own
door, then walked a reader through the paper at 220x300 and printed what was on
screen:

```
main.tex                                -> Thesis paper checklist @ the whole paper 0/0
chapters/1_introduction.tex             -> Thesis paper checklist @ the whole paper 0/0 | Chapter 1 … @ 1_introduction.tex 0/7
chapters/3_methods.tex, §Research design-> Thesis paper checklist @ the whole paper 0/0 | Chapter 3 … @ 3_methods.tex 0/13
chapters/3_methods.tex, §Study context  -> the same two
chapters/5_discussion.tex               -> Thesis paper checklist @ the whole paper 0/0
nothing open                            -> Thesis paper checklist @ the whole paper 0/0
chapters/3_methods.tex, gh#105 selected -> Chapter 3 … @ gh#105 0/13 | Thesis paper checklist | Chapter 3 … @ 3_methods.tex 0/13
nothing open, gh#105 selected           -> Chapter 3 … @ gh#105 0/13 | Thesis paper checklist @ the whole paper 0/0
nothing open, gh#900 selected           -> Thesis paper checklist @ the whole paper 0/0
```

None of the old row was on screen at any move. A line ticked in chapter 3 read
`1/13`, still read `1/13` after walking to chapter 1 (where chapter 1's list
read `0/7`) and back, and the thesis-wide instance beside it was untouched. The
edit page listed `3_methods.tex` and `gh#105` as the holdings, its picker opened
over the frame with the seven real files and the held one marked, and releasing
and re-holding `3_methods.tex` from it changed the count from 2 to 1 to 2. `All
checklists` listed 8 rows; `Back` and `Done` both led back to the same two
instances. `document.scrollWidth` equalled the frame's width at 900, and the
console carried no error. The one thing that probe could not settle is the
900x700 label of the edit press, because a `ResizeObserver` under virtual time
did not fire before the dump; at 220x300 it is the glyph, as `room.ts` says.

Three probes went with the model they measured — `passage.probe.mjs` (one list
following a reader, which is the thing the owner asked to stop), `filters.probe.mjs`
(the grain filter) and `picker.probe.mjs` (the target switcher on the reading
page). One finding from the last of them survives in `file/outline.ts`: the file
declaring `\documentclass` leads the list, because alphabetically `main.tex` came
third under two files that sort ahead of it. And one from the filters probe
survives as a rule in `src/app.tsx`: an empty `kehikot.filters` offer is a CLAIM
the host acts on by pruning the container's stored choice, which is why it is
sent now — once, when it is true at every moment — and was withheld before.

`room.probe.mjs` is the reading `src/view/room.ts` is built on. At 220x300 with
six ordinary items this module used to spend 160 of its 300 pixels above the
first item and show none of them whole; it now spends 78, the items own the rest
of the frame and scroll inside it with the name and the target pinned above, and
a small scroll settles one pixel off an item boundary rather than through the
middle of a line. A component test cannot say any of that: happy-dom has no
layout, so `test/room.test.ts` holds the thresholds and the probe holds the
pixels they came from.

## No second frame, because the host already drew the first one

The page used to draw itself a card — `rounded-lg border bg-card` on the section
— inside a container the host had already given a border, a header and rounded
corners of its own, and the shell around it added `p-2` on top. That is a box in
a box, and the gap between the two edges is space taken off the thing somebody is
reading. The owner said it of a sibling first ("the Learning module doesn't need
a separate container inside it — none of the other modules have that either") and
then of this one, so it is a standing rule rather than one module's taste.

Both are gone: the card's border, its corners, its `bg-card`, and the shell's
padding. What stayed is every `border-t` — the rules **between** rows, between
the header and the target strip, above a refusal. Those are not the frame being
complained about; they are what makes a list read as rows instead of one block,
and they now run the full width of the container the way the host's own do. The
`relative overflow-hidden` pair stayed too, and neither half is decoration: see
the essay on it in `src/view/edit.tsx`.

Padding survives in exactly four places, each drawn only on the screen that needs
it: the `<h1>` block, which exists only when nothing is framing this page and
would otherwise sit against the window edge; the store's refusal and the
no-kehikko note, both bordered boxes of their own that read as the host's chrome
if they touch the host's edge; the "reading that checklist" sentence and the
no-project screen, which are loose prose with no row to carry the inset for them.

Measured with `dev/room.probe.mjs`, six items, before → after:

```
              chrome above item 1   asked   fully visible   item row   item text
  220x300     83 → 74               545→527   2 → 2         202 → 220  164 → 182
  320x200     83 → 74               405→387   1 → 2         302 → 320  264 → 282
  460x360     83 → 74               376→376   6 → 6         442 → 460  404 → 422
  900x700    101 → 92               343→325   6 → 6         882 → 900  844 → 862
```

Nine pixels of fixed chrome at every size (the shell's eight, the border's one)
and eighteen pixels of width on every row, at every size, paid on every item —
which is why 320x200 shows two whole items where it showed one. The edit page
gained the same nine (129 → 120 above its first row). `document.scrollWidth`
equals the frame's width at all four sizes, so nothing overflows sideways.
