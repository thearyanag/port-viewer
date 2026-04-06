# Port Viewer

Small local website for inspecting listening ports and sending a `SIGTERM` to the process that owns a port.

## Why

I often run multiple git worktrees and multiple LLM sessions at the same time.
That setup regularly leaves ports open or processes half-cleaned-up, and checking
what is listening usually turns into a chain of terminal commands before I can
close the right thing. Port Viewer reduces that into one command and one local
page.

## Install

```bash
pnpm install
npm link
```

After that you can run:

```bash
port-viewer
```

The command reuses the existing production build unless app/config files changed, starts a local server on `127.0.0.1`, and opens the browser automatically.

## Notes

- Port discovery uses `lsof`, so this is intended for macOS and Linux.
- The UI hides the port-viewer server process so you do not terminate the dashboard itself.
- Some system services cannot be stopped without elevated permissions.
