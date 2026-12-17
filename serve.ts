#!/usr/bin/env bun
import { run } from 'kehikot-module-protocol/run'

import { answer, BUILD, MANIFEST, stream, TICKET } from './doors.ts'
import { forRefBefore } from './forRef.ts'
import { ID, PREFERRED_PORT } from './manifest.ts'
import { startWorkQueue } from './workQueue.ts'

/**
 * This module over its BUILT page (`bun run build`), on the same doors and the
 * same port. `run.sh` starts this when `dist/` carries a stamp of the commit
 * checked out, and Vite otherwise.
 *
 * Nothing this module says is decided here: the doors are `answer` in
 * `doors.ts`, mounted by the protocol's `run` exactly as `doors()` mounts them
 * on Vite. A build that is not this checkout's is never served: `run` answers
 * the page with a 503 saying which commit each is, and the command to run.
 */
await run({
  id: ID,
  prefer: PREFERRED_PORT,
  dir: import.meta.dirname,
  manifest: MANIFEST,
  answer,
  stream,
  build: BUILD,
  ticket: TICKET,
  /* An answer pressed in another module's page proves its sender from headers `answer` is not given (forRef.ts). */
  before: forRefBefore(),
})

/* Where test steps go, in the words of the work queue the host names (workQueue.ts). */
void startWorkQueue()
