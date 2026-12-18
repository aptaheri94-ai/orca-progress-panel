// Reads the weekly NanoGPT quota that the Pi agent uses. Only the numbers leave this module, never the key.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const URL_USAGE = 'https://nano-gpt.com/api/subscription/v1/usage'
const STALE_MS = 30 * 60 * 1000

async function readKey() {
  if (process.platform === 'win32') {
    // Read from the registry first: Orca's own environment is as old as its last start.
    try {
      const { stdout } = await promisify(execFile)('reg', ['query', 'HKCU\\Environment', '/v', 'NANOGPT_API_KEY'], { windowsHide: true })
      const key = stdout.match(/REG_(?:EXPAND_)?SZ\s+(\S+)/)?.[1]
      if (key) return key
    } catch { /* not set for this user */ }
  }
  return process.env.NANOGPT_API_KEY?.trim() || null
}

// Keeps only well-formed numbers; anything else counts as "no usage".
export function cleanUsage(u) {
  return u && [u.used, u.limit, u.resetAt, u.at].every(Number.isFinite) && u.limit > 0
    ? { used: u.used, limit: u.limit, resetAt: u.resetAt, at: u.at }
    : null
}

export function parseUsage(body, now = Date.now()) {
  const week = body?.weeklyInputTokens
  return cleanUsage({ used: week?.used, limit: body?.limits?.weeklyInputTokens, resetAt: week?.resetAt, at: now })
}

// null: this device has no key, or the account has no weekly quota. Throws when NanoGPT cannot be read.
export async function fetchUsage() {
  const key = await readKey()
  if (!key) return null
  const answer = await fetch(URL_USAGE, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) })
  if (!answer.ok) throw new Error(`NanoGPT usage: HTTP ${answer.status}`)
  return parseUsage(await answer.json())
}

const millions = n => `${(n / 1e6).toFixed(1)}M`

export function usageItem(u, now = Date.now()) {
  if (!u) return { id: 'pi-usage', visible: false }
  if (now - u.at > STALE_MS) {
    return { id: 'pi-usage', visible: true, text: 'Pi ?', tone: 'neutral', tooltip: 'Pi usage on NanoGPT could not be read for over 30 minutes.' }
  }
  const pct = u.used / u.limit * 100
  const reset = new Date(u.resetAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return {
    id: 'pi-usage',
    visible: true,
    text: `Pi ${pct.toFixed(1)}%`,
    tone: pct >= 95 ? 'danger' : pct >= 80 ? 'warning' : 'neutral',
    tooltip: `Pi on NanoGPT: ${millions(u.used)} of ${millions(u.limit)} weekly input tokens used. Resets ${reset}.`
  }
}
