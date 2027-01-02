# AGENTS.md: rules for AI agents working on Prevu

Read this file and `PLAN.md` before doing anything.

## What Prevu is
A read-only Markdown previewer. Go + Wails v3, React + Vite + JavaScript, pnpm. Windows, macOS, Linux.
The project moved from Rust + Tauri. Do not add Rust or Tauri code.

## Workflow
1. Inspect the repository.
2. Explain your plan, the files you will change and any new dependency.
3. **Wait for approval.**
4. Do only the approved phase.
5. Run all checks, fix failures, update docs.
6. Summarize, then wait.

## Git
- Never commit, push, merge, tag, switch branches or rewrite history without permission.
- Never work on `main` unless told to.

## Hard rules
- Never write to, rename or delete the user's documents.
- No editing features, database, Electron or own HTTP server.
- Never execute scripts from Markdown. Always sanitize before inserting HTML.
- Expose as few Go methods as possible. Each one that takes a path must run the access check.
- Never serve user files as HTML or JavaScript.
- No telemetry and no CDN assets. The app works offline.
- No CGO-only dependencies. Windows must build without a C compiler.
- Do not write your own Markdown parser.
- Do not install system software without asking.

## Architecture
- Only `frontend/src/services/backend.js` imports `@wailsio/runtime` or `frontend/bindings/`.
- Never edit `frontend/bindings/`; regenerate with `wails3 generate bindings`.
- `frontend/src/markdown/` has no React code.
- Disk access lives in `internal/`. `main.go` only wires things together.
- Platform code goes in `_windows.go`, `_darwin.go`, `_linux.go` files.
- Use `path/filepath`; never join paths as strings.

## Style
- Go: `gofmt`, `go vet` clean, wrap errors with `%w`, no `panic` on user input.
- Stop goroutines, timers and watchers when done.
- JavaScript ES modules, function components, JSDoc for shared data shapes.
- Components `PascalCase.jsx`; other JS files `camelCase.js`.
- Colors only in `themes/`.
- Simple code first. No abstraction until used twice.

## Dependencies
- Ask before adding one and say why and how big it is.
- Check the official **Wails v3** docs. v2 examples do not work in v3.
- Use `pnpm` in `frontend/`. Set `"packageManager"` in `frontend/package.json`.
- Keep Wails CLI, Go module and `@wailsio/runtime` on the same version.

## Commands
```bash
wails3 dev                         # run the app
wails3 generate bindings -clean=true
cd frontend && pnpm lint && pnpm test && pnpm build && cd ..
gofmt -l .                         # must print nothing
go vet ./...
go test ./...
wails3 build
```
If a check cannot run, say so. Never claim it passed.

## Tests and docs
- New behavior needs a test. A bug fix needs a test that failed before.
- Keep `README.md` and `docs/` up to date.
- Whenever you add features, add-ons, or changes not already listed in `PLAN.md`, update `PLAN.md` to match.
