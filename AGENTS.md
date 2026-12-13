# Dakar Run

Dakar Run is a French-language, single-player endless runner inspired by Dakar. It uses TanStack Start, React, TypeScript, and Three.js on Netlify.

- `src/routes/index.tsx` renders the game shell; `src/routes/__root.tsx` sets the document language and share metadata.
- `src/components/dakar-run.tsx` owns the UI phases, inputs, session best, and sound. `src/components/dakar-run.css` contains the responsive arcade design.
- `src/lib/dakar-game.ts` owns simulation, collision rules, obstacle pooling, and renderer lifecycle. `src/lib/dakar-scenery.ts` creates reusable geometry, procedural textures, and instanced scenery.
- `public/img/` contains the title-screen artwork. Serve it through Netlify Image CDN in production; local Vite development loads the original asset.

Keep browser APIs out of SSR. Import the engine dynamically when a round starts and keep per-frame state outside React. Express positions and distance in world units; obstacles have lane indices of −1, 0 or +1. Leave at least one unobstructed lane per row. Dispose of active renderers, textures, observers and animation frames when the view unmounts.

Use PascalCase for components and camelCase for functions and state. Keep player-facing copy in French. The session best resets on reload by design; there are no accounts, server routes, or persistent scores. Do not edit the generated `src/routeTree.gen.ts`.
