# What Checklist is for

> **Draft for the person to review.** An agent wrote this list from the README, CLAUDE.md, the MCP door
> (`doors.ts`), the route another module's page answers through (`forRef.ts`) and the page; nothing in it has been
> decided yet. Reword, merge, split or strike a line.

The use cases, in the person's words, and the ones an agent has. An id is for good: reword a line freely, never reuse
or rename its id. Each is covered by at least one scenario in `behaviour/*.feature`, tagged `@UC-CHECKLIST-n`, or is
in `behaviour/uncovered.json` with the reason no scenario walks it yet; that file only shrinks. "Covered" means a
scenario walks the use case, not that every word of the line is tested.

## One standing checklist per kind of item

- **UC-CHECKLIST-1** I make a standing checklist for a kind of item (issues, merge requests, pull requests, tasks, papers) on the page; it becomes the checklist that kind uses and is in front of every such item.
- **UC-CHECKLIST-2** I adopt a starter (pull and merge request, issue or writing standards) with one press; it becomes that kind's checklist, and the same starter is not adopted twice.
- **UC-CHECKLIST-3** I choose which checklist each kind of item uses, or none; every item of that kind is read against that one and no other standing list.
- **UC-CHECKLIST-4** A kind with no chosen checklist shows no standard; an agent asking for one is told none is chosen and is given none.
- **UC-CHECKLIST-5** I say on a list's edit page which types of item it applies to, and it is in front of those items from then on, including ones opened later.
- **UC-CHECKLIST-6** I say a list is for one module's work; it is in front only while that module's container is picked out, or while none is.

## Reading what is in front of me

- **UC-CHECKLIST-7** With nothing picked, the page shows no checklist and no list of items to choose from.
- **UC-CHECKLIST-8** I pick an issue, merge request or pull request and see only its checklists: its kind's standard, any list held against it by hand, and its own lines.
- **UC-CHECKLIST-9** What kind an item is, is the tracker's to say: an item the tracker has not read is not guessed at, and the page says so.
- **UC-CHECKLIST-37** A GitLab task is a task: the list for tasks is in front of it, and the list for issues is not.
- **UC-CHECKLIST-10** I read an item from an angle (my own roles, assignee, reviewer, author or any role), and the item says which angle it is read from.
- **UC-CHECKLIST-11** Each item keeps its own answers: the same list in front of two items holds two separate sets.
- **UC-CHECKLIST-12** I hold a list against the paper, one of its files or one heading in it; a reader there sees it, the closer hold wins, and a reader elsewhere in the paper does not.
- **UC-CHECKLIST-13** I hold a list against one module's container in one space; it is in front in that space whenever that container is, and not in another space.
- **UC-CHECKLIST-14** I add a line just for one item; it is shown under its standard as "Only for <item>", and an agent can add one the same way.
- **UC-CHECKLIST-15** A line can name one tracker fact as its evidence; my tick keeps what the fact said, and says it is stale once the item moves on.
- **UC-CHECKLIST-16** What ran for an item (tests, builds) shows as automatic items, ticked while the newest run passed; I can hide one and show it again, and an agent reads them but cannot tick them.
- **UC-CHECKLIST-17** When I pick parts of the epic in Kehikot's bar, the page narrows to the lists about those parts.
- **UC-CHECKLIST-18** A ref I click while other containers are picked out is not shown, and the page says why, with one press to show it instead.
- **UC-CHECKLIST-19** At a glance I see progress, what is failing and what is being worked on, and more as the container grows; the footer says the same in one line.

## Answering

- **UC-CHECKLIST-20** I answer a line passed, failed, not applicable, working or blocked, and take my answer back.
- **UC-CHECKLIST-21** An agent answers a line for one item with a state and a note, is told it was recorded under its name, and can take its own answer back.
- **UC-CHECKLIST-22** A tick I made is mine: an agent cannot change or take it back, nor drop the line it is on.
- **UC-CHECKLIST-23** An agent reads every checklist, the checklists for one item with each line's answer and the counts, or one list in full; the standing ones come first.

## The standards are the person's

- **UC-CHECKLIST-24** An agent cannot make or change a standing checklist unless I asked for it, in my own words passed as `person_asked`; with them, the change is made.
- **UC-CHECKLIST-25** An agent can make a one-off list and add, reword, move and drop its lines; it is told the list is a one-off and that test steps do not belong on a checklist, and a position that is not a number is refused.
- **UC-CHECKLIST-26** An agent in a project with no checklists is told there are none and which starters I can adopt.
- **UC-CHECKLIST-27** When a work queue module is installed, an agent is told in that queue's own words where test steps go instead.

## Managing the lists

- **UC-CHECKLIST-28** I rename a list, and remove one with every answer on it, from the page only; no tool removes a list.
- **UC-CHECKLIST-29** I copy a checklist from another project into this one.
- **UC-CHECKLIST-30** I see how much room each checklist takes (bytes, targets, kept ticks, ticks, last activity); an agent reads the same with `storage`.
- **UC-CHECKLIST-31** I purge what I no longer need: preview first, then confirm; a backup is kept and can be put back; a purge is refused if what it would take changed since the preview, and no tool purges.

## Where it lives, and who may write

- **UC-CHECKLIST-32** My lists live inside the project, under `.kehikot/`, and Checklist leaves the project's `.gitignore` alone (whether `.kehikot/` is shared is Kehikot's setting); a folder Kehikot does not hold as a project is refused.
- **UC-CHECKLIST-38** Checklist opens nothing outside the project: a path or an id that climbs out with `..`, one that is absolute outside the project, and one that reaches a symlink out of it name nothing, so no list is held against it and the page's outline does not offer it.
- **UC-CHECKLIST-33** Only this module's own page can change anything from a press; a press from anywhere else is refused.
- **UC-CHECKLIST-34** A store written by an older release (one file, the paper store, the old `data/` folder) is moved to the current layout once, with nothing lost.
- **UC-CHECKLIST-35** Another module's page shows the standing checklist for one ref and takes my answers there; the record says where I pressed, and only a module's server that proves who it is may send them.
- **UC-CHECKLIST-36** An agent's answers reach my page as they happen, without the page asking on a clock.

## Keeping a checklist satisfied

- **UC-CHECKLIST-39** I can ask the host to maintain my open changes in this space and its descendants. I see the last check and the selected change’s status, and can pause, resume or stop.
- **UC-CHECKLIST-40** Maintenance reads my selected standard and existing answers. Missing evidence stays unknown, and only I can revise my judgments.
