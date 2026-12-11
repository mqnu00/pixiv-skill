// Settings file shared with scripts/pixiv_skill/config.py.
//
// Both halves must resolve the SAME directory, otherwise the settings page
// would write a proxy the CLI never reads. The rules mirror config_dir() there:
//   PIXIV_SKILL_HOME  >  %APPDATA%/pixiv-skill on Windows  >  $XDG_CONFIG_HOME/pixiv-skill
//
// Nothing in this file prints or returns cookie values: the route layer only
// ever asks whether a cookie file exists.

import { promises as fs } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PROXY_SCHEMES = new Set(['http:', 'https:', 'socks5:', 'socks4:'])
const DIRECT_WORDS = /^(none|off|direct|null|-)$/i

function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homedir(), value.slice(2))
  return value
}

export function configDir(env = process.env) {
  const custom = String(env.PIXIV_SKILL_HOME || '').trim()
  if (custom) return expandHome(custom)
  if (process.platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'pixiv-skill')
  const base = String(env.XDG_CONFIG_HOME || '').trim() || join(homedir(), '.config')
  return join(base, 'pixiv-skill')
}

export function settingsFile(env = process.env) {
  return join(configDir(env), 'settings.json')
}

export function cookieFile(env = process.env) {
  return join(configDir(env), 'cookie.json')
}

/**
 * Normalize one proxy value the way the CLI does.
 * Empty (or none/off/direct) means "connect without a proxy".
 * @returns {{ok: boolean, value?: string, error?: string}}
 */
export function normalizeProxy(input) {
  const raw = String(input ?? '').trim()
  if (!raw || DIRECT_WORDS.test(raw)) return { ok: true, value: '' }
  const withScheme = raw.includes('://') ? raw : `http://${raw}`
  let url
  try {
    url = new URL(withScheme)
  } catch {
    return { ok: false, error: '代理地址格式不对，例如 http://127.0.0.1:7890' }
  }
  if (!PROXY_SCHEMES.has(url.protocol)) {
    return { ok: false, error: `不支持的代理协议 ${url.protocol}//（可用 http、https、socks5、socks4）` }
  }
  if (!url.hostname) return { ok: false, error: '代理地址缺少主机名，例如 http://127.0.0.1:7890' }
  if (!url.port && !url.protocol.startsWith('socks')) {
    // A proxy without a port is almost always a typo (a proxy is not a site).
    return { ok: false, error: '代理地址缺少端口，例如 http://127.0.0.1:7890' }
  }
  const normalized = `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
  return { ok: true, value: normalized }
}

export async function readSettings(env = process.env) {
  try {
    const text = await fs.readFile(settingsFile(env), 'utf8')
    const data = JSON.parse(text)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    const proxy = typeof data.proxy === 'string' ? data.proxy.trim() : ''
    return proxy ? { proxy } : {}
  } catch {
    return {}
  }
}

export async function writeSettings(patch, env = process.env) {
  const current = await readSettings(env)
  const next = { ...current }
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === null || value === undefined) delete next[key]
    else next[key] = value
  }
  const file = settingsFile(env)
  const tmp = `${file}.tmp`
  await fs.mkdir(configDir(env), { recursive: true })
  await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await fs.rename(tmp, file)
  return next
}

/** Whether a saved login cookie exists, plus when it was written. */
export async function readCookieState(env = process.env) {
  try {
    const stat = await fs.stat(cookieFile(env))
    return { present: true, updatedAt: stat.mtime.toISOString() }
  } catch {
    return { present: false, updatedAt: null }
  }
}
