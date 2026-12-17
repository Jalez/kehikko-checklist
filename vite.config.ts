import { resolve } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { doors, serves } from 'kehikot-module-protocol/serve'
import { defineConfig } from 'vite'

import { BUILD, MANIFEST, TICKET, answer, stream } from './doors.ts'
import { forRefDoor } from './forRef.ts'
import { ID, PREFERRED_PORT } from './manifest.ts'
import { startWorkQueue } from './workQueue.ts'

/**
 * The dev server.
 *
 * - `serves()` first: it decides the port from `PREFERRED_PORT` (or $PORT from a host) and keeps
 *   the registration true, so there is no `server.port` here. This module already answering
 *   there ends the start cleanly rather than making a second writer on one project's files.
 * - `doors()` is every door this app answers on, served by the one process that serves the page:
 *   the manifest, `/app` with the write ticket and the build printed into it, and `/healthz`,
 *   `/mcp` and `/api/*` through `answer` in doors.ts. A module is ONE ORIGIN — the page fetches
 *   `/api/checklists` and `/api/here` as relative paths, which is how the app works with nothing
 *   else running at all — and `/app` has to be claimed before Vite's resolver sees it, because
 *   this repository has a `src/app.tsx`. See the protocol's docs/module-plumbing.md.
 * - No `server.cors`: this module declares storage instead. It owns data and takes writes gated
 *   on the ticket printed into `/app`; a permissive `Access-Control-Allow-Origin` would let any
 *   page in any tab read that document, and the ticket, off loopback. With `storage: true` the
 *   page has a real origin, its `/api` calls are same-origin, and nothing is offered to strangers.
 * - No alias for `kehikot-module-protocol`: it resolves through its exports, as the host's does.
 *   The `@` alias points at `src`, which is what shadcn's generated components import through.
 * - `base: './'`, because a host frames this page at whatever address it wrote down.
 */
export default defineConfig({
  base: './',
  plugins: [
    serves({ id: ID, prefer: PREFERRED_PORT }),
    /* Before `doors()`, as `run({ before })` in serve.ts: an answer pressed in another module's page (forRef.ts). */
    forRefDoor(),
    doors({ manifest: MANIFEST, answer, stream, build: BUILD, page: { title: 'Checklist', ticket: TICKET } }),
    /* Where test steps go, in the words of the work queue the host names (workQueue.ts): asked by the dev server, never by a build. */
    { name: 'work-queue', configureServer: () => void startWorkQueue() },
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  build: { outDir: 'dist', emptyOutDir: true },
})
