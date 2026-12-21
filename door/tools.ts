import { testsElsewhere, ITEM_TYPES } from '../list/standing.ts'
import { workQueueNow } from '../workQueue.ts'
import { PROJECT_PROPERTY, TARGET_PROPERTIES, ANGLE_PROPERTIES } from './properties.ts'
import { CHECKLIST_JSON } from 'kehikot-module-protocol'
import { MAX_NAME, MAX_TEXT } from '../list/checklists.ts'
import { TICK_STATES } from '../list/shapes.ts'

/**
 * The nine tools, which are the whole of what an agent can do here.
 *
 * Streamable HTTP, one request one answer — no sessions and no stream, because
 * nothing here pushes.
 *
 * ## What is NOT here, and why
 *
 * `mr_checklist` and `check_mr` are gone. They named a merge request because the
 * list they read was a merge request's, hardcoded in this program; there is no
 * such list now and a tool named after one would be a tool about nothing. The
 * six `*_paper_item` tools are gone the same way — a paper's list was a second
 * KIND of list, and there is one kind now, so a second family of tools for it
 * would be two names for one thing.
 *
 * There is no `forget_checklist` either, and that omission is deliberate rather
 * than an oversight. Removing a list takes every tick anybody ever made on it,
 * against every target, and it is the one irreversible act in this app. It is
 * available on the page, behind a two-press arm, where a person is doing it to
 * their own material. An agent that wanted it can say so and be told no by
 * somebody.
 */
/*
 * There is deliberately no `import_checklist` tool, and the absence is a
 * decision rather than an omission.
 *
 * The store answers `{ op: 'import', from, id }`, and the argument that makes
 * that safe is not in the store: it is that `from` is a path A PERSON JUST
 * PICKED, in a dialog the host drew, out of projects this module cannot
 * enumerate. That protection lives entirely in the page's route to it.
 *
 * An agent holding this tool would supply `from` itself. It would then be a
 * tool that reads an arbitrary folder on this machine and reports whether there
 * are checklists in it — an existence oracle over the disk, reachable from a
 * loopback port, wearing the name of a copy operation. Every other tool here
 * takes `project` because the caller is already working in one; `from` is
 * different in kind, because nothing about the work says which project it is.
 *
 * If an agent should ever be able to do this, the thing to give it is not this
 * tool: it is a way for a person to hand over the second path, which is what
 * `projects.pick` already is for the page.
 */
/**
 * What each tool says it does, in MCP's own hints. Destructive is where something is removed or
 * overwritten: a tick taken back, an item's words replaced or dropped, a hold released. Adding and
 * reordering lose nothing.
 */
const ANNOTATIONS: Record<string, Record<string, boolean>> = {
  checklists: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  create_checklist: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  /* With release: true it stops holding the list against a target, so it can remove one. Every tick is kept. */
  hold_checklist: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  checklist_for: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  add_checklist_item: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  add_item_for: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  /* With done: false it takes a tick back, and the tick's record goes with it. A person's tick is refused. */
  check_item: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  reword_checklist_item: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  move_checklist_item: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  drop_checklist_item: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  storage: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}

/**
 * The person's words, which a change to a standing checklist needs through this
 * door (`standardIsThePersons` in `list/standing.ts`): the standards are the
 * person's, and an agent changes one only when asked to.
 */
const PERSON_ASKED = {
  person_asked: {
    type: 'string',
    description:
      'Only when the PERSON asked for this change to a standing checklist (one that applies to a kind of item): '
      + 'their words, quoted. Standing checklists are the person\'s expectations; without this a change to one is '
      + 'refused. Not needed to tick, or for a one-off list.',
  },
} as const

/** Where test steps go instead of a checklist, in the words of the work queue the host names now (workQueue.ts). */
export const elsewhere = (): string => testsElsewhere(workQueueNow())

export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)

export function tools() {
  return listed().map((tool) => ({ ...tool, annotations: ANNOTATIONS[tool.name] }))
}

function checklistsTool() {
  return {
    name: 'checklists',
    description:
      'Every checklist in the project, what applies to one item, or one list in full. Standing checklists come '
      + 'first: the person\'s generic, overarching guidelines for every item of a type (pull requests, merge requests, '
      + 'issues, tasks, papers) — ONE chosen per type by the person, in front of every such item. One-off lists, held '
      + 'against particular items by hand, come after. Give a ref (or an epic, for its paper) and no checklist to get '
      + 'the one checklist its type uses and everything else for that item, with what is answered there. Give a checklist id to read that list, and a ref or '
      + 'an epic with it to see what is answered on it FOR that item — two issues keep two separate sets. Read this '
      + 'before starting work and again before saying you are done.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id. Omit to list every checklist, or — with a ref or an epic — to read what applies to that item.' },
        ...TARGET_PROPERTIES,
        ...ANGLE_PROPERTIES,
        format: {
          type: 'string',
          enum: [CHECKLIST_JSON],
          description: 'For a program: "json" answers JSON instead of the print — every list as { lists: [{ id, name, held }] } with no checklist, '
            + 'or one list as { id, name, held, items } with a checklist (items as answered for the ref when one is given). Leave it out to read.',
        },
      },
      required: ['project'],
    },
  }
}

function createChecklistTool() {
  return {
    name: 'create_checklist',
    description:
      'Rarely the right call. A checklist here is the PERSON\'s standing expectations for a kind of item — give '
      + 'types (and roles) to make one: "pull request standards" for types ["pr", "mr"] is in front of every pull '
      + 'and merge request from then on. Making a standing checklist is the person\'s decision: do it only when '
      + 'they asked, and pass person_asked with their words. Without types this makes a ONE-OFF list that is shown '
      + 'nowhere until held — almost never what is wanted: '
      + `${elsewhere()} For a line one item still owes, use add_item_for. Look at what exists first (checklists): `
      + 'two lists saying nearly the same thing is the failure this app is most likely to suffer.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        name: { type: 'string', description: `What this list is for: "what a pull request owes before merge". Up to ${MAX_NAME} characters.` },
        types: {
          type: 'array',
          items: { type: 'string', enum: [...ITEM_TYPES] },
          description:
            'The kinds of item it is the standard for: "issue", "mr" (merge request), "pr" (pull request), "paper", '
            + '"task". Needs person_asked. Leave out only for a one-off list.',
        },
        roles: TARGET_PROPERTIES.roles,
        epic: { type: 'string', description: 'With types: only the refs this epic names, instead of the whole project\'s.' },
        ...PERSON_ASKED,
        agent: { type: 'string', description: 'Your own name, so the list says who started it' },
      },
      required: ['project', 'name'],
    },
  }
}

function holdChecklistTool() {
  return {
    name: 'hold_checklist',
    description:
      'Say what a checklist applies to. Making a list apply to a kind of item, or changing what a standing '
      + 'checklist applies to, is the person\'s decision: pass person_asked with their words. Mostly: types and '
      + 'roles — types ["mr"] with roles ["reviewer"] puts it in '
      + 'front of a person on every merge request they read as reviewer, including ones opened later (types: '
      + 'issue, mr, pr, paper, task — a GitLab task; roles: assignee, reviewer, author, any; with epic, only the refs '
      + 'that epic names). '
      + 'Each item still keeps its own ticks. As an exception, hold it against one item by hand — an issue, merge '
      + 'request or pull request (ref); a paper, one of its files or one heading in it; or one module\'s container '
      + 'in one space (instance), whatever kehikko shows it. With release: true, take a rule or a hold away; every tick made '
      + 'there is kept and comes back if it applies again. A list that applies to nothing is shown nowhere. On a '
      + 'paper, give path (and from/to) to mean the file or heading being looked at, exactly as check_item does.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id, as the checklists tool prints it' },
        ...TARGET_PROPERTIES,
        release: { type: 'boolean', description: 'true to stop holding it against this target. Defaults to false.' },
        ...PERSON_ASKED,
        agent: { type: 'string' },
      },
      required: ['project', 'checklist'],
    },
  }
}

function checklistForTool() {
  return {
    name: 'checklist_for',
    description:
      'Two questions. (1) With a ref (or an epic, for its paper) and no module: the checklists FOR that item — '
      + 'first the ONE standing checklist its type uses (the person chose it; when none is chosen this says so and '
      + 'names none — never make one up or choose one), then the one-off lists held against it by hand, then its own '
      + 'lines, with what is answered there, and the automatic results of its queued runs (tests, builds). Read-only. (2) With a '
      + 'checklist and module (person_asked for a standing one): say which module’s work that checklist is for, or — with module: '
      + 'null — that it is for every module’s. Several modules can show the same place in a paper; said to be for '
      + 'one module, a list is in front of a PERSON only while that module’s container is among the ones they '
      + 'picked out, or while they have picked none. Nothing else about the list changes.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'With module: the checklist id, as the checklists tool prints it' },
        ref: TARGET_PROPERTIES.ref,
        epic: TARGET_PROPERTIES.epic,
        ...ANGLE_PROPERTIES,
        module: {
          type: ['string', 'null'],
          description:
            'The module’s id as the host spells it, e.g. "kehikot.<name>" — its short name, "<name>", is '
            + 'read as that id when one module here has it. Or null, to say the list is for every module’s work '
            + 'again. Leave it out to ask what applies to a ref or an epic instead.',
        },
        ...PERSON_ASKED,
        agent: { type: 'string' },
      },
      required: ['project'],
    },
  }
}

function addItemForTool() {
  return {
    name: 'add_item_for',
    description:
      'Add a line for ONE item only — an issue, merge request or pull request (ref), or the paper an epic is '
      + 'aimed at (epic) — on top of the standing checklists for its kind. It is shown under them as a one-off, '
      + '"Only for <ref>", is answered with check_item like any line (the checklist id comes back with it), and is '
      + `kept whatever happens to the other lists. Use it for something the person expects of this item alone. ${elsewhere()} `
      + 'Something every such item owes belongs on the standing checklist for the kind: suggest it to the person.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        ref: { type: 'string', description: 'The issue, merge request or pull request, e.g. "gh#105", "!44". Or give epic.' },
        epic: { type: 'string', description: 'Instead of ref: the epic whose paper the line is for.' },
        text: { type: 'string', description: `What this one item still owes. Up to ${MAX_TEXT} characters.` },
        agent: { type: 'string', description: 'Your own name, so the line says who wrote it' },
      },
      required: ['project', 'text'],
    },
  }
}

function addChecklistItemTool() {
  return {
    name: 'add_checklist_item',
    description:
      'Add one line to a checklist. On a standing checklist (one that applies to a kind of item) only when the '
      + `person asked for that line: pass person_asked with their words. ${elsewhere()} `
      + 'It goes on the end, which is where a new thing belongs until somebody says '
      + 'otherwise — move_checklist_item is how it gets somewhere else. Write what is owed, in a line somebody else '
      + 'could act on. The id it comes back with is how you address it afterwards; the words and the position both '
      + 'move. Adding an item adds it for every target this list is held against, because it is the LIST that '
      + 'changed.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id, as the checklists tool prints it' },
        text: { type: 'string', description: `What is owed. Up to ${MAX_TEXT} characters.` },
        ...PERSON_ASKED,
        agent: { type: 'string', description: 'Your own name, so the list says who wrote the line' },
      },
      required: ['project', 'checklist', 'text'],
    },
  }
}

function checkItemTool() {
  return {
    name: 'check_item',
    description:
      'Answer one item FOR ONE TARGET: state passed (the default), failed or na (not applicable), with a note '
      + 'saying how you know; or, before you have an answer, working (you are on it now — the person sees what is '
      + 'being worked on) or blocked (it cannot be answered yet; say why in note). Take your answer back with done: '
      + 'false. Agents answer the lines of every checklist, standing or one-off. This is the tool the module exists for: '
      + 'a tick belongs to the checklist, the item and the target together, so answering item 3 for gh#105 says '
      + 'nothing at all about gh#106. The record says it was you and that it came through this door. A tick a '
      + 'PERSON set on the page is theirs: you cannot change or remove it, and you are told so — say what you '
      + 'found in your own words instead. Answer what you have actually checked and leave what you cannot judge '
      + 'unchecked, saying that you did.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id' },
        item: { type: 'string', description: 'The item id, as the checklists tool prints it beside the line' },
        ...TARGET_PROPERTIES,
        state: {
          type: 'string',
          enum: [...TICK_STATES],
          description:
            'passed (the default), failed, na for not applicable, working while you are on it, or blocked when it '
            + 'cannot be answered yet. Not allowed with done: false.',
        },
        note: { type: 'string', description: 'How you know — the test name, what you changed, where it is' },
        done: { type: 'boolean', description: 'Defaults to true. false takes your answer back and has no state.' },
        agent: { type: 'string' },
      },
      required: ['project', 'checklist', 'item'],
    },
  }
}

function rewordChecklistItemTool() {
  return {
    name: 'reword_checklist_item',
    description:
      'Change what one item says, keeping its id, its position and every tick made on it against every target. For '
      + 'sharpening a line somebody wrote in a hurry. To say a different thing, add a different item. On a standing '
      + 'checklist only when the person asked: pass person_asked with their words.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id' },
        item: { type: 'string', description: 'The item id' },
        text: { type: 'string', description: `The new wording. Up to ${MAX_TEXT} characters.` },
        ...PERSON_ASKED,
        agent: { type: 'string' },
      },
      required: ['project', 'checklist', 'item', 'text'],
    },
  }
}

function moveChecklistItemTool() {
  return {
    name: 'move_checklist_item',
    description:
      'Put one item somewhere else in the order. The order of a hand-written list is a person’s judgement about '
      + 'what comes first, so move something because the work has an order, not to tidy. Positions count from 1, as '
      + 'the checklists tool prints them; a number past the end means the end. On a standing checklist only when the '
      + 'person asked: pass person_asked with their words.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id' },
        item: { type: 'string', description: 'The item id' },
        position: { type: 'integer', description: 'Where it should end up, counting from 1' },
        ...PERSON_ASKED,
        agent: { type: 'string' },
      },
      required: ['project', 'checklist', 'item', 'position'],
    },
  }
}

function dropChecklistItemTool() {
  return {
    name: 'drop_checklist_item',
    description:
      'Take one item off a checklist for good, along with every tick made on it against every target. This is not '
      + 'the same as ticking it and it is not reversible from here — an item that was done is ticked, and an item '
      + 'that turned out not to be owed is dropped. If you are unsure which, leave it and say so. On a standing '
      + 'checklist only when the person asked: pass person_asked with their words.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PROJECT_PROPERTY,
        checklist: { type: 'string', description: 'The checklist id' },
        item: { type: 'string', description: 'The item id' },
        ...PERSON_ASKED,
        agent: { type: 'string' },
      },
      required: ['project', 'checklist', 'item'],
    },
  }
}

function storageTool() {
  return {
    name: 'storage',
    description:
      'How much space this project’s checklists take on disk, per checklist: bytes, how many targets each is held '
      + 'against, released targets whose ticks are kept, ticks, and the last activity. Read-only. There is no '
      + 'limit on how many targets a list is held against; when the folder grows, a PERSON decides what to purge, '
      + 'on the page under View → Storage. No tool purges.',
    inputSchema: { type: 'object', properties: { ...PROJECT_PROPERTY }, required: ['project'] },
  }
}

function listed() {
  return [
    checklistsTool(),
    createChecklistTool(),
    holdChecklistTool(),
    checklistForTool(),
    addItemForTool(),
    addChecklistItemTool(),
    checkItemTool(),
    rewordChecklistItemTool(),
    moveChecklistItemTool(),
    dropChecklistItemTool(),
    storageTool(),
  ]
}
