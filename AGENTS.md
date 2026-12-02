# AGENTS.md

A PlayCanvas app in TypeScript, built with Vite. The scene is declared in HTML with `@playcanvas/web-components`, custom elements that drive the PlayCanvas Engine. `README.md` describes the starter this project began from and how to control it.

## Commands

- `npm install` installs dependencies.
- `npm run dev` starts the dev server, usually at <http://localhost:5173>, with hot reload and the PlayCanvas Inspector.
- `npm run typecheck` checks types.
- `npm run lint` runs ESLint, and `npm run lint:fix` fixes what it can.
- `npm run fmt` checks formatting, and `npm run fmt:fix` applies Prettier.
- `npm run build` builds the production site into `dist/`, and `npm run start` serves it.
- `npm run dev` and `npm run start` open the page in the default browser.

## Layout

- `index.html` holds the scene: `<pc-app>` wraps a `<pc-scene>` of `<pc-entity>` elements, with components such as `<pc-camera>`, `<pc-light>` and `<pc-render>` inside them.
- `src/scripts/` holds the behaviours, one script class per file (see Conventions).
- `src/register-scripts.ts` registers every class in `src/scripts/` with the app, so `index.html` can attach it by name.
- `src/main.ts` loads the web components, registers the scripts and does what HTML can't, such as handling input.
- `src/starter.css` styles the page and the starter's panels.
- `src/inspector.ts` loads the Inspector. `vite.config.ts` adds it in the dev server only, so production builds leave it out.
- `public/` holds files copied into the build as they are, such as models and textures.

## Conventions

- Attribute values are strings, such as `position="0 0 3"` and `clear-color="#8099e6"`. `node_modules/@playcanvas/web-components/dist/custom-elements.json` lists every element and its attributes.
- Behaviours live in `src/scripts/`, one file per script, like components in the A-Frame projects. A script is a class extending `Script` from `playcanvas`, with a static `scriptName` (otherwise the file name in camelCase, `float-and-spin.ts` becomes `floatAndSpin`). Fields marked `@attribute` can be set from HTML; their type comes from the default value.
- Attach scripts in `index.html`, not in code: `<pc-script><pc-script-instance name="rotate" speed="45"></pc-script-instance></pc-script>` inside a `<pc-entity>`. Attribute names are kebab-case (`gravity-scale` sets `gravityScale`). `src/register-scripts.ts` makes the bundled classes known to the app, so no `<pc-asset>` is needed for them.
- `src/scripts/animate.ts` covers simple motion without code, like A-Frame's `animation` component: `<pc-script-instance name="animate" property="rotation" to="0 360 0" dur="8000" loop></pc-script-instance>`.
- `<pc-app>` dispatches ordinary pointer events, such as `pointerup`, on the `<pc-entity>` under the pointer, so listen for them on the element. Only entities with a listener receive them.
- Builds use relative URLs (`base: './'` in `vite.config.ts`), so they run from any folder. Load files in `public/` with relative paths such as `./model.glb`, not `/model.glb`.
- The engine ships ready-made scripts, such as camera controls and character controllers, under `playcanvas/scripts/esm/`. Use one before writing the same behavior yourself.
- `node_modules/playcanvas/build/playcanvas.d.ts` documents the installed engine's API.
- For guides, start from the [Web Components guides index](https://developer.playcanvas.com/user-manual/web-components/llms.txt), which links a Markdown version of every page.
- TypeScript is strict, and unused locals and parameters are errors.

## Checking your work

- Run `npm run typecheck`, `npm run lint` and `npm run build` before you finish. All three must pass.
- To see the result, run `npm run dev` and open the page in a browser. The console should show `Powered by PlayCanvas` and no errors. Press the backquote key for the Inspector, which shows the hierarchy, assets, materials, textures, frame graph and physics. <kbd>F9</kbd> pauses and <kbd>F10</kbd> steps a frame.

## Agent skills

`.claude/skills/` and `.agents/skills/` hold PlayCanvas skills for coding agents. Use them rather than working from memory: `build-app` when restructuring the app, `find-examples` for a feature the project doesn't use yet, `reuse-scripts` before writing a behavior, `inspect-glb` before placing a model, `inspect-runtime` to read state from the running app, and `verify-pixels` to prove a refactor leaves the image unchanged.
