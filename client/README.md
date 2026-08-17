# TI4 Lookup

SvelteKit app and Effect TypeScript server for searching Twilight Imperium 4 component data through REST, MCP, and browser routes.

## Run

Requires Node 20.19+.

```bash
npm install
npm run dev
```

Then open the URL shown (e.g. http://localhost:5173).

## How search works

- Exact substring matches render first.
- Fuzzy matches use the `fzf` package across card names, ids, categories, and full search text.
- Browser routes apply filters locally for responsive typing, while REST/MCP APIs use the same fzf-backed matching behavior.

## Server

```bash
npm run server
```

For MCP stdio:

```bash
npm run mcp:stdio
```
