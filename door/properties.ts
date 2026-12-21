import { ITEM_TYPES, TASKS_KNOWN, NO_TASKS, ROLES } from '../list/standing.ts'

/* ------------------------------------------------------------------ *
 * The agent's door
 * ------------------------------------------------------------------ */

/**
 * How a tool says which target it means, written once because several tools
 * would otherwise say it several slightly different ways.
 *
 * The three arguments are the two kinds of target `list/targets.ts` defines: a
 * tracker reference, or an epic and optionally a section of the paper it is
 * aimed at. They are separate arguments rather than one opaque string so that a
 * caller cannot spell a target wrong and have it silently become a new one —
 * `epic` without `ref` is unambiguous, and a typo in a section id produces a new
 * section rather than a new kind of thing.
 */
/**
 * How every tool says which project it means, written once for the same reason
 * the target properties are.
 *
 * On every tool and required by every tool, including the read. A read that
 * defaulted would answer with some other project's lists, which is worse than
 * refusing: an agent shown the wrong checklist has no way to tell, and will tick
 * items off it.
 */
export const PROJECT_PROPERTY = {
  project: {
    type: 'string',
    description:
      'The absolute path of the project folder these checklists belong to, e.g. "/Users/you/Projects/thing". '
      + 'Checklists live inside the project, in its .kehikot/checklist folder, so every call needs to say which '
      + 'project. This is the same path the host shows for the open project.',
  },
} as const

/**
 * How a reading tool says which angle an item is read from: one role, or the
 * person's own roles as the host reads them, or neither — then any role. This
 * door reads no tracker, so it cannot know a person's roles itself.
 */
export const ANGLE_PROPERTIES = {
  role: {
    type: 'string',
    enum: ['assignee', 'reviewer', 'author', 'any'],
    description:
      'Accepted for older callers and ignored: an item\'s standing checklist is the one its type uses, from every '
      + 'role.',
  },
  my_roles: {
    type: 'array',
    items: { type: 'string' },
    description:
      'Accepted for older callers and ignored, like role.',
  },
  type: {
    type: 'string',
    enum: ['issue', 'mr', 'pr'],
    description:
      'What kind of item the ref is, when its spelling does not say: gh#41 is an issue or a pull request, and '
      + 'this door reads no tracker. !7 is a merge request and #12 a GitLab issue by their spelling.',
  },
} as const

export const TARGET_PROPERTIES = {
  ref: {
    type: 'string',
    description:
      'The issue, merge request or pull request this list is being held against, e.g. "gh#105", "!44", "#12". '
      + 'Give this OR an epic, not both.',
  },
  epic: {
    type: 'string',
    description:
      'The epic whose paper this list is being held against, as list_epics spells it. Give this OR a ref. With '
      + 'kehikko and module, the epic whose run of that container is being ticked or read instead. With types, '
      + 'the epic whose refs the list applies to, instead of the whole project\'s.',
  },
  /*
   * Types of item × roles, of the project or of one epic: a rule, held once
   * and in front of every such item. See the fourth kind in `list/targets.ts`
   * and `list/standing.ts`.
   */
  types: {
    type: 'array',
    items: { type: 'string', enum: [...ITEM_TYPES] },
    description:
      'hold_checklist only, instead of a ref, a paper or a container: the TYPES of item the list applies to, '
      + 'across the project — "issue", "mr" (merge request), "pr" (pull request), "paper", "task" (a GitLab task, '
      + 'which is not an issue here). With roles, and with epic to narrow it to the refs that epic names. The list is '
      + 'then in front of a person on any such item, including ones opened later, read from that role. Which type a '
      + 'ref is, is the host\'s tracker reading\'s to say.'
      + `${TASKS_KNOWN ? '' : ` "task" is not available yet: ${NO_TASKS}`} Ticks stay per item: to tick one, give its ref.`,
  },
  roles: {
    type: 'array',
    items: { type: 'string', enum: [...ROLES] },
    description:
      'hold_checklist only, with types: the roles the list is for — "assignee", "reviewer", "author", or "any" '
      + '(every role, the default). A role is the person\'s angle on an item, not a fact about it.',
  },
  every: {
    type: 'string',
    enum: ['issue', 'change'],
    description:
      'The older spelling of types: "issue" is types ["issue"], "change" is types ["mr", "pr"], for any role.',
  },
  /*
   * A module's container on one kehikko, whichever epic is open
   * (Jalez/kehikko-checklist#27): the target for a list about how a module's
   * work is run in every epic. See the third kind in `list/targets.ts`.
   */
  instance: {
    type: 'string',
    description:
      'Instead of a ref or a paper: one module\'s container in one space, by its instance key — the space\'s ids '
      + 'joined by "/", a colon, and the module id the host spells, e.g. "billing:kehikot.<name>", or ":kehikot.<name>" '
      + 'for the project itself (the root space). The list is then in front of a person in that space whenever the '
      + 'container is, whatever kehikko shows it, and ticks are that space\'s.',
  },
  kehikko: {
    type: 'string',
    description:
      'With module: an older release\'s hold on one module\'s container on one kehikko (its key). Still read, '
      + 'ticked (give the epic) and released; a new hold names instance instead.',
  },
  module: {
    type: 'string',
    description:
      'With kehikko: the module whose container it is, by the id the host spells, e.g. "kehikot.<name>" — its '
      + 'short name, "<name>", is read as that id when one module here has it.',
  },
  section: {
    type: 'string',
    description:
      'Optional, and only with an epic: a file of the paper or one heading in it, by the id this app prints for '
      + 'it. A file is its path without the extension and with ":" for "/" — "chapters:3_methods" — spelled from '
      + "the paper's own folder or from the project's. A heading is that, then \"#\", then the heading's "
      + '\\label{} — "chapters:3_methods#sec:meth-design". A bare label, a page number or the words of a heading '
      + 'is NOT one: an id that names no file or heading on disk is refused, because a list held against it '
      + 'would be shown nowhere. If you do not know the id, give path (with from and to) and this app works it '
      + 'out. Omit it to hold the list against the whole paper, which is a different target from any section in it.',
  },
  /*
   * The passage arguments, which are how an agent asks about the place a person
   * is actually standing rather than about the whole paper.
   *
   * They exist because the page grew the same ability and the two doors have to
   * be answerable in the same terms. A person moving between chapters of their
   * thesis sees the checklist follow them; an agent that could only ask about
   * the whole paper would be looking at a different list from the one on the
   * owner's screen, and would tick against a target nobody is reading.
   *
   * `path` and `section` are two spellings of one thing and `section` wins when
   * both are given, deliberately: a named section is somebody's decision and a
   * path is this program's derivation from one, and a derivation must not
   * overrule a decision. See `resolve()` below.
   */
  path: {
    type: 'string',
    description:
      'Optional, and only with an epic: the file of the paper being looked at — "chapters/3_methods.tex" as the '
      + "paper's own folder spells it, the same file from the project folder, or its absolute path. This app "
      + 'opens the file and works out which section the offsets below fall in, so you do not have to know the '
      + 'section id. A path that is not a file of this project is refused; it is never read as the whole paper. '
      + "Where the paper's folder and the project both have that relative path, the paper's is taken and the "
      + 'answer says so. Ignored if section is given.',
  },
  from: {
    type: 'number',
    description:
      'Optional, with path: the first BYTE of what is being looked at in that file. Give both from and to, or '
      + 'neither — with neither, the target is the file rather than a section in it.',
  },
  to: {
    type: 'number',
    description: 'Optional, with path and from: one byte past the last.',
  },
} as const
