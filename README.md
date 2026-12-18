# Progress (Orca plugin)

Shows the progress and estimated end of long-running work in a right-sidebar panel and in the status bar.

It also shows how much of the weekly NanoGPT quota the Pi agent has used, on a device (or Orca server)
where the user variable `NANOGPT_API_KEY` is set. The key stays on that device; only the numbers are forwarded.

## Install on a device

1. Run `orca plugin install aptaheri94-ai/orca-progress-panel`.
2. Run the same command again with the `--approve` value it prints.
3. Only on a device that works against an Orca server: in Orca's right sidebar open Ports, press Add,
   and forward Remote Port `47600` to Local Port `47601`. The panel then shows the server's work too.

Later versions arrive with `orca plugin update --all`, or Orca's own plugin updates.

## How work gets reported

Agents run `progress.js` (kept beside this folder on the server). It writes one small file per task into
`~/.orca-progress`; this plugin reads that folder every 2 seconds and serves it on `127.0.0.1:47600` only.

Tests: `node --test`
