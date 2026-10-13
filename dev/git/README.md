# Develop the Git component

Run from `howcode-components`:

```sh
bun install
bun run dev:git
```

Open http://127.0.0.1:5184. This mounts the real public Git renderer and SDK bridge, without starting or rebuilding Howcode. Vite loads Git and SDK source from this workspace, so renderer and stylesheet changes use HMR. React and React Query remain shared host dependencies.

The source selector offers a sample diff, a clean repository, persistent loading and a diff error. Fixtures are read-only. Actions and file saves report that they are unavailable rather than pretending to succeed.

## Use real Git operations

Select **Live repository** to review the disposable repository created at startup. The stock-Node service uses the same public Git contribution as Howcode. File edits, commit previews and commits operate on that repository. Enter an explicit commit message. Use **Refresh Git** after changing files outside the renderer.

To select your own repository, stop the harness and run:

```sh
bun run dev:git --repo /absolute/path/to/disposable/repo
```

Live actions mutate the displayed path. Use a disposable clone or repository, not valuable work. The default temporary repository is removed when the launcher exits. An explicitly selected repository is never removed.

The frontend and service bind to loopback ports 5184 and 5185. Occupied ports fail rather than switching silently. Ctrl+C stops both processes and disposes the Git service. Service code runs under stock Node. Changes to service code require restarting the launcher, which rebuilds the components. Renderer changes do not require packing components or rebuilding Howcode.

## Deliberately absent host capabilities

- Agent chat is unavailable. Review comments cannot be sent.
- Model completion is unavailable. Commits require an explicit message.
- Push, remote-origin changes and branch switching are unavailable. Branch switching can fetch remote branches in the real service.
- Preferences, component layout and Git mode metadata last only for the current harness session. There is no Howcode conversation or persistence store.
- Dictation and shell integration are not supplied.

This harness checks the component itself. Use Howcode separately for chat integration and managed installation acceptance.

```sh
bun run check
bun run lint
bun run build:git-harness
```

The frontend build is a compilation check, not a deployed app. Its output and the temporary service bundle live under `node_modules/.cache/git-harness`. Nothing is packed or published.
