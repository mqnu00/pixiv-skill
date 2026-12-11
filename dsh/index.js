// DeepSeek Harness (dsh) plugin shell for the pixiv skill.
//
// Two jobs:
//   1. register SKILL.md with dsh's skill registry so the model can load it;
//   2. serve the settings page (proxy + login) at /_dsh/pixiv-skill.
//
// All real work is done by scripts/pixiv.py. The settings page and the CLI read
// the same settings.json, so a proxy saved in the page is what the model's
// commands use — the plugin deliberately never inherits dsh's own proxy.

import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createHandler } from './routes.js'
import {
  cookieFile, normalizeProxy, readCookieState, readSettings, settingsFile, writeSettings,
} from './settings.js'

export const name = 'pixiv-skill'
export const inject = ['skills']

export const ROUTE_PATH = '/_dsh/pixiv-skill'
const BUNDLED_SKILL_RANK = 600
const CHECK_TIMEOUT_MS = 60_000
const LOGIN_TAIL_LINES = 8

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const skillPath = join(root, 'SKILL.md')
const scriptPath = join(root, 'scripts', 'pixiv.py')

function hostHasDisplay(env = process.env) {
  if (process.platform !== 'linux') return true
  return Boolean(env.DISPLAY || env.WAYLAND_DISPLAY)
}

function pythonPath(env = process.env) {
  return String(env.PIXIV_SKILL_PYTHON || '').trim() || (process.platform === 'win32' ? 'python' : 'python3')
}

function parse(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw)
  if (!m) throw new Error(`pixiv-skill: ${skillPath} has no frontmatter`)
  const line = /^description:\s*(.+)$/mu.exec(m[1])
  let description = line ? line[1].trim() : ''
  if (/^["']/.test(description)) description = description.slice(1, -1).replace(/\\"/g, '"')
  if (!description) throw new Error('pixiv-skill: SKILL.md has no description')
  return { description, content: raw.slice(m[0].length).trim() }
}

/** Run the CLI and collect its streams; never throws for a non-zero exit. */
function runPython(args, { timeoutMs = CHECK_TIMEOUT_MS, env = process.env, input = null } = {}) {
  return new Promise((resolve) => {
    const started = Date.now()
    let stdout = ''
    let stderr = ''
    let settled = false
    const child = spawn(pythonPath(env), [scriptPath, ...args], {
      cwd: root,
      env,
      // stdin carries values that must never appear in a process list (a cookie).
      stdio: [input === null ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    })
    if (input !== null) {
      child.stdin.on('error', () => {})
      child.stdin.end(input)
    }
    const finish = (code, error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code, stdout, stderr, error, ms: Date.now() - started })
    }
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM') } catch {}
      finish(null, `超时（${Math.round(timeoutMs / 1000)} 秒）`)
    }, timeoutMs)
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (err) => finish(null, `无法运行 ${pythonPath(env)}：${err.message}`))
    child.on('close', (code) => finish(code, null))
  })
}

/** Pick the last JSON object printed on stdout. */
function lastJson(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed)
  } catch {}
  const start = trimmed.lastIndexOf('\n{')
  if (start === -1) return null
  try {
    return JSON.parse(trimmed.slice(start + 1))
  } catch {
    return null
  }
}

export function apply(ctx, config) {
  const env = process.env
  // ── skill registration (unchanged behaviour) ───────────────────────
  const { description } = parse(readFileSync(skillPath, 'utf8'))
  const candidate = {
    name: 'pixiv',
    description,
    invocation: { modelInvocable: true, userInvocable: true },
    provider: 'pixiv-skill',
    source: 'bundled',
    rank: BUNDLED_SKILL_RANK,
    resourceBase: { kind: 'directory', path: root.split('\\').join('/') },
    locator: skillPath,
  }
  ctx.skills.registerProvider(() => ({
    name: 'pixiv-skill',
    list: () => Promise.resolve([candidate]),
    async get(c, options) {
      const { rank: _rank, locator, ...summary } = c
      const raw = await readFile(locator, { encoding: 'utf8', signal: options?.signal })
      return { ...summary, content: parse(raw).content }
    },
  }))

  // ── settings route ────────────────────────────────────────────────
  const login = {
    proc: null,
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    tail: [],
    result: null,
  }

  const loginView = () => ({
    running: Boolean(login.proc) && login.proc.exitCode === null,
    startedAt: login.startedAt,
    finishedAt: login.finishedAt,
    exitCode: login.exitCode,
    tail: login.tail.slice(-LOGIN_TAIL_LINES),
    result: login.result,
  })

  async function check() {
    const run = await runPython(['cookie', '--json'], { env })
    const data = lastJson(run.stdout)
    if (!data) {
      return {
        ok: false,
        error: run.error || (run.stderr.trim().split('\n').pop() || 'Cookie 检测没有输出'),
        loginResult: { ok: false },
      }
    }
    return {
      ok: true,
      loginResult: {
        ok: Boolean(data.ok),
        account: data.account || {},
        error: data.error || '',
        source: data.source || '',
        proxy: data.proxy || '',
      },
    }
  }

  async function setCookie(value) {
    const raw = String(value || '').trim()
    if (!raw) return { ok: false, error: '还没有粘贴 PHPSESSID' }
    if (raw.length > 8192) return { ok: false, error: '内容太长，只填 PHPSESSID 的值就够了' }
    const run = await runPython(['cookie', '--set', '-', '--json'], { env, input: `${raw}\n` })
    const data = lastJson(run.stdout)
    if (!data) {
      return { ok: false, error: run.error || (run.stderr.trim().split('\n').pop() || '保存失败') }
    }
    login.result = {
      ok: Boolean(data.ok),
      account: data.account || {},
      error: data.error || '',
      source: data.source || '',
    }
    return {
      ok: true,
      saved: true,
      loginResult: login.result,
      cookie: await readCookieState(env),
    }
  }

  function startLogin({ timeout } = {}) {
    if (login.proc && login.proc.exitCode === null) {
      return Promise.resolve({ ok: true, login: loginView() })
    }
    const seconds = Math.min(Math.max(Number(timeout) || 300, 30), 900)
    const child = spawn(pythonPath(env), [scriptPath, 'cookie', '--login', '--timeout', String(seconds)], {
      cwd: root,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    Object.assign(login, {
      proc: child, startedAt: new Date().toISOString(), finishedAt: null,
      exitCode: null, tail: [], result: null,
    })
    const push = (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (line.trim()) login.tail.push(line.trim())
      }
      if (login.tail.length > 200) login.tail = login.tail.slice(-100)
    }
    child.stdout.on('data', push)
    child.stderr.on('data', push)
    child.on('error', (err) => {
      push(`无法启动登录进程：${err.message}`)
      login.finishedAt = new Date().toISOString()
      login.exitCode = -1
    })
    child.on('close', async (code) => {
      login.finishedAt = new Date().toISOString()
      login.exitCode = code
      // A finished login is only interesting once we know the cookie works.
      if (code === 0) {
        try {
          const checked = await check()
          login.result = checked.loginResult
        } catch (err) {
          login.result = { ok: false, error: String(err && err.message ? err.message : err) }
        }
      } else {
        login.result = { ok: false, error: login.tail.slice(-1)[0] || `登录进程退出码 ${code}` }
      }
    })
    return Promise.resolve({ ok: true, login: loginView() })
  }

  function cancelLogin() {
    if (login.proc && login.proc.exitCode === null) {
      try { login.proc.kill('SIGTERM') } catch {}
      login.tail.push('已取消登录')
    }
    return loginView()
  }

  async function getState() {
    const settings = await readSettings(env)
    const raw = settings.proxy || ''
    const proxy = normalizeProxy(raw)
    return {
      ok: true,
      proxy: { raw, effective: proxy.value || '', valid: proxy.ok, error: proxy.error || '' },
      cookie: await readCookieState(env),
      login: { ...loginView(), canOpenLocal: hostHasDisplay(env) },
      paths: { settings: settingsFile(env), cookie: cookieFile(env) },
      python: pythonPath(env),
    }
  }

  async function saveProxy(value) {
    const proxy = normalizeProxy(value)
    if (!proxy.ok) return { ok: false, error: proxy.error }
    const saved = await writeSettings({ proxy: proxy.value }, env)
    return { ok: true, proxy: proxy.value, settings: saved }
  }

  async function testProxy(value) {
    const args = ['config', '--test', '--json']
    if (typeof value === 'string') {
      const proxy = normalizeProxy(value)
      if (!proxy.ok) return { ok: false, error: proxy.error }
      args.push(proxy.value ? '--proxy' : '--direct')
      if (proxy.value) args.push(proxy.value)
    }
    const run = await runPython(args, { timeoutMs: 45_000, env })
    const data = lastJson(run.stdout)
    if (!data || !data.test) {
      return {
        ok: false,
        error: run.error || (run.stderr.trim().split('\n').pop() || '探测没有输出'),
      }
    }
    return { ok: Boolean(data.test.ok), test: data.test, proxy: data.proxy || '' }
  }

  async function logout() {
    const run = await runPython(['cookie', '--clear'], { timeoutMs: 20_000, env })
    login.result = null
    return {
      ok: run.code === 0,
      error: run.code === 0 ? '' : (run.error || run.stderr.trim().split('\n').pop() || ''),
      cookie: await readCookieState(env),
    }
  }

  const handler = createHandler({
    getState, saveProxy, test: testProxy, login: startLogin, cancelLogin, check, logout, setCookie,
    log: (message) => { try { ctx.logger?.info?.(message) } catch {} },
  })

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => {
      const dispose = webCtx.webServer.register({ kind: 'exact', path: ROUTE_PATH, handler: (req, res) => handler(req, res) })
      return () => { try { dispose && dispose() } catch {} }
    }, 'pixiv-skill: settings route')
  })

  ctx.effect(() => () => {
    if (login.proc && login.proc.exitCode === null) {
      try { login.proc.kill('SIGTERM') } catch {}
    }
  }, 'pixiv-skill: login process')
}
