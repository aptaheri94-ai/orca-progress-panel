// Reads the task files that progress.js writes and shows them in the panel and the status bar.
// One JSON file per task in ~/.orca-progress, so agents writing at the same time never collide.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const DIR = path.join(os.homedir(), '.orca-progress')
const POLL_MS = 2000
// Every device serves its own tasks on SERVE_PORT, to itself only (127.0.0.1).
// A device that works against an Orca server forwards the server's SERVE_PORT to its own
// REMOTE_PORT in Orca's Ports panel; the worker then shows the server's tasks too.
const SERVE_PORT = 47600
const REMOTE_PORT = 47601
const KEEP_FINISHED_MS = 10 * 60 * 1000
// shortcut: a running task with no update for 3 hours is treated as abandoned and removed;
// raise this if real work ever goes longer between updates.
const KEEP_SILENT_MS = 3 * 60 * 60 * 1000

function readTasks() {
  let names = []
  try { names = fs.readdirSync(DIR).filter(n => n.endsWith('.json')) } catch { return [] }
  const now = Date.now()
  const tasks = []
  for (const name of names) {
    const file = path.join(DIR, name)
    try {
      const t = JSON.parse(fs.readFileSync(file, 'utf8'))
      const age = now - (t.updated || 0)
      if (age > (t.state === 'running' ? KEEP_SILENT_MS : KEEP_FINISHED_MS)) { fs.rmSync(file, { force: true }); continue }
      tasks.push(t)
    } catch { /* half-written file: picked up on the next poll */ }
  }
  return tasks.sort((a, b) => b.updated - a.updated)
}

async function readRemoteTasks() {
  try {
    const answer = await fetch(`http://127.0.0.1:${REMOTE_PORT}/tasks`, { signal: AbortSignal.timeout(1500) })
    const tasks = (await answer.json()).tasks
    return Array.isArray(tasks) ? tasks.filter(t => t && typeof t.title === 'string' && typeof t.pct === 'number') : []
  } catch { return [] } // nothing forwarded, or the server is unreachable: show local tasks only
}

const allTasks = async () => [...readTasks(), ...(await readRemoteTasks())].sort((a, b) => b.updated - a.updated)

const hhmm = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

function statusText(t) {
  if (t.state === 'done') return `${t.title} done`
  if (t.state === 'failed') return `${t.title} failed`
  return `${t.title} ${Math.floor(t.pct)}%` + (t.end ? `, ends ${hhmm(t.end)}` : '')
}

export default function activate(orca) {
  let last = ''
  orca.panels.handle('tasks.get', async () => ({ tasks: await allTasks() }))

  const server = http.createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/tasks') { response.writeHead(404).end(); return }
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ tasks: readTasks() }))
  })
  server.on('error', error => orca.log(`cannot serve tasks on port ${SERVE_PORT}: ${error.message}`))
  server.listen(SERVE_PORT, '127.0.0.1')

  let busy = false
  const poll = async () => {
    if (busy) return
    busy = true
    const tasks = await allTasks().finally(() => { busy = false })
    const json = JSON.stringify(tasks)
    if (json === last) return
    last = json
    orca.panels.post('tasks.changed', { tasks })
    const top = tasks[0]
    const running = tasks.filter(t => t.state === 'running').length
    orca.host.call('statusBar.update', top
      ? {
          id: 'progress',
          visible: true,
          text: statusText(top) + (running > 1 ? ` +${running - 1}` : ''),
          tone: top.state === 'done' ? 'success' : top.state === 'failed' ? 'danger' : 'neutral',
          tooltip: 'Long-running work. Open the Progress panel for details.'
        }
      : { id: 'progress', visible: false }
    ).catch(error => orca.log('statusBar.update: ' + error.message))
  }
  poll()
  setInterval(poll, POLL_MS)
}
