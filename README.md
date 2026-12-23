# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
pnpm dlx sv create --template minimal --types ts --add prettier eslint vitest="usages:unit,component" playwright tailwindcss="plugins:typography" sveltekit-adapter="adapter:auto" devtools-json mcp="ide:opencode+setup:remote" --install pnpm langonoww
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

## Offline production preview

The offline-capable target is the built production entry, not `pnpm dev` (Vite development remains online-only).

```sh
pnpm build && pnpm preview
```

`pnpm preview` runs `node build/productionEntry.js`, serving the built app with the sync WebSocket server mounted on the local SQLite database (`db/sync.sqlite`). Override with `PORT`, `HOST` or `SYNC_DATABASE_PATH` if needed. Open the production URL once online to install the offline app shell, then stop and restart the server to exercise offline shell, local reading, Dictionary recovery and sync reconnect locally.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.
