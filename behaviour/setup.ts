/* First: drop everything a running Kehikot leaks into the environment, so no scenario reaches the person's app. */
import 'kehikot-module-protocol/testing/setup'
/* Then the machine of this run: a module registry of its own, so the door never reads the person's. */
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MACHINE = realpathSync(mkdtempSync(join(tmpdir(), 'kehikko-checklist-behaviour-')))
process.env.KEHIKOT_MODULES_DIR = join(MACHINE, 'modules')
mkdirSync(process.env.KEHIKOT_MODULES_DIR, { recursive: true })
