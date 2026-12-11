// HTTP surface behind the plugin's settings page.
//
// One same-origin route: GET reports state, POST runs one action. It is a plain
// function table so tests can drive it with fake request/response objects.
//
// Guard rules (they must hold with the page open in any tab):
//   1. POST must carry `x-dsh-pixiv-skill: 1`. A cross-site "simple request"
//      cannot add a custom header, and this route never answers OPTIONS, so the
//      preflight a cross-site fetch would need always fails.
//   2. When `Origin` is present it must match `Host` — a foreign page cannot
//      drive the action, and a remote (authenticated) GUI still works because
//      the browser sends its own origin.
// Nothing here returns the cookie value, only whether one exists.

const MAX_BODY = 16 * 1024
const ACTION_HEADER = 'x-dsh-pixiv-skill'

export function hostnameOf(value) {
  if (!value) return ''
  let host = String(value).trim().toLowerCase()
  if (host.startsWith('[')) {
    const close = host.indexOf(']')
    return close === -1 ? host : host.slice(1, close)
  }
  const first = host.indexOf(':')
  if (first !== -1 && first === host.lastIndexOf(':') && /^\d+$/.test(host.slice(first + 1))) {
    host = host.slice(0, first)
  }
  return host
}

export function originMatchesHost(origin, hostHeader) {
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    return parsed.host === String(hostHeader || '')
  } catch {
    return false
  }
}

function send(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('请求体太大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/**
 * @param {object} deps
 * @param {() => Promise<object>} deps.getState
 * @param {(value: string) => Promise<object>} deps.saveProxy
 * @param {() => Promise<object>} deps.check
 * @param {(proxy?: string) => Promise<object>} deps.test
 * @param {(options?: object) => Promise<object>} deps.login
 * @param {() => object} deps.cancelLogin
 * @param {() => Promise<object>} deps.logout
 * @param {(message: string) => void} [deps.log]
 */
export function createHandler(deps) {
  const log = deps.log || (() => {})

  async function runAction(action, body) {
    switch (action) {
      case 'save': {
        const saved = await deps.saveProxy(body.proxy)
        return { ok: true, ...saved }
      }
      case 'test': {
        return await deps.test(body.proxy)
      }
      case 'login': {
        return await deps.login({ timeout: body.timeout })
      }
      case 'cancel': {
        return { ok: true, login: deps.cancelLogin() }
      }
      case 'check': {
        return await deps.check()
      }
      case 'setCookie': {
        return await deps.setCookie(body.cookie)
      }
      case 'logout': {
        return await deps.logout()
      }
      default:
        return { ok: false, error: `未知操作：${action || '(空)'}` }
    }
  }

  return async function handle(req, res) {
    const method = (req.method || 'GET').toUpperCase()
    let payload
    try {
      if (method === 'GET' || method === 'HEAD') {
        payload = await deps.getState()
        send(res, 200, payload)
        return
      }
      if (method !== 'POST') {
        send(res, 405, { ok: false, error: '只支持 GET 和 POST' })
        return
      }
      if (!originMatchesHost(req.headers.origin, req.headers.host)) {
        send(res, 403, { ok: false, error: '拒绝跨来源请求' })
        return
      }
      if (String(req.headers[ACTION_HEADER] || '') !== '1') {
        send(res, 403, { ok: false, error: `缺少 ${ACTION_HEADER} 请求头` })
        return
      }
      const raw = await readBody(req)
      let body
      try {
        body = raw ? JSON.parse(raw) : {}
      } catch {
        send(res, 400, { ok: false, error: '请求体不是合法 JSON' })
        return
      }
      if (!body || typeof body !== 'object') body = {}
      const result = await runAction(String(body.action || ''), body)
      send(res, result.ok === false && result.status === 'bad-request' ? 400 : 200, result)
    } catch (err) {
      log(`[pixiv-skill] 设置路由出错：${err && err.message ? err.message : err}`)
      send(res, 500, { ok: false, error: err && err.message ? err.message : String(err) })
    }
  }
}
