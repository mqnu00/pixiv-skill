// The settings route. Run: node --test tests/
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createHandler, hostnameOf, originMatchesHost } from '../dsh/routes.js'

function fakeReq({ method = 'GET', headers = {}, body = '' } = {}) {
  const listeners = {}
  const req = {
    method,
    headers,
    on(event, fn) {
      listeners[event] = listeners[event] || []
      listeners[event].push(fn)
      return req
    },
    destroy() {},
  }
  setImmediate(() => {
    if (body) (listeners.data || []).forEach((fn) => fn(Buffer.from(body)))
    ;(listeners.end || []).forEach((fn) => fn())
  })
  return req
}

function fakeRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(key, value) { this.headers[key.toLowerCase()] = value },
    end(chunk) { this.body = chunk || '' ; this.done = true },
  }
  return res
}

const OK_HEADERS = { host: '127.0.0.1:3080', 'x-dsh-pixiv-skill': '1' }
const STATE = { ok: true, proxy: { raw: '', effective: '', valid: true }, cookie: { present: false }, login: { running: false } }

function deps(overrides = {}) {
  return {
    getState: async () => STATE,
    saveProxy: async (value) => (value === 'bad' ? { ok: false, error: 'bad proxy' } : { ok: true, proxy: value }),
    test: async () => ({ ok: true, test: { ok: true, status: 200, ms: 12, proxy: '' } }),
    login: async () => ({ ok: true, login: { running: true } }),
    cancelLogin: () => ({ running: false }),
    check: async () => ({ ok: true, loginResult: { ok: true, account: { name: 'tester' } } }),
    logout: async () => ({ ok: true, cookie: { present: false } }),
    log: () => {},
    ...overrides,
  }
}

async function call(handler, req, res) {
  await handler(req, res)
  return JSON.parse(res.body)
}

test('GET returns state', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()), fakeReq(), res)
  assert.equal(res.statusCode, 200)
  assert.equal(payload.ok, true)
  assert.equal(payload.proxy.valid, true)
})

test('POST without the action header is refused', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: { host: '127.0.0.1:3080' }, body: '{"action":"save","proxy":"x"}' }), res)
  assert.equal(res.statusCode, 403)
  assert.equal(payload.ok, false)
})

test('POST from a foreign origin is refused', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: { ...OK_HEADERS, origin: 'https://evil.example' }, body: '{"action":"save"}' }), res)
  assert.equal(res.statusCode, 403)
})

test('POST with a matching origin runs the action', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: { ...OK_HEADERS, origin: 'http://127.0.0.1:3080' }, body: '{"action":"save","proxy":"http://127.0.0.1:7890"}' }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(payload.ok, true)
  assert.equal(payload.proxy, 'http://127.0.0.1:7890')
})

test('a rejected value keeps ok:false and the reason', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"save","proxy":"bad"}' }), res)
  assert.equal(payload.ok, false)
  assert.equal(payload.error, 'bad proxy')
})

test('unknown action is reported, not silently accepted', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"nope"}' }), res)
  assert.equal(payload.ok, false)
  assert.match(payload.error, /未知操作/)
})

test('broken JSON is a 400', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{oops' }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(payload.ok, false)
})

test('setCookie hands the pasted value to the host', async () => {
  let seen = null
  const handler = createHandler(deps({
    setCookie: async (value) => {
      seen = value
      return { ok: true, saved: true, loginResult: { ok: true, account: { name: 'tester' } } }
    },
  }))
  const payload = await call(handler,
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: JSON.stringify({ action: 'setCookie', cookie: '1_abc' }) }), fakeRes())
  assert.equal(seen, '1_abc')
  assert.equal(payload.loginResult.account.name, 'tester')
})

test('check returns the account', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps()),
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"check"}' }), res)
  assert.equal(payload.loginResult.ok, true)
  assert.equal(payload.loginResult.account.name, 'tester')
})

test('login and cancel reach the login process', async () => {
  const handler = createHandler(deps())
  const started = await call(handler, fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"login"}' }), fakeRes())
  assert.equal(started.login.running, true)
  const cancelled = await call(handler, fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"cancel"}' }), fakeRes())
  assert.equal(cancelled.login.running, false)
})

test('a throwing action becomes a 500, never an unhandled rejection', async () => {
  const res = fakeRes()
  const payload = await call(createHandler(deps({ saveProxy: async () => { throw new Error('disk full') } })),
    fakeReq({ method: 'POST', headers: OK_HEADERS, body: '{"action":"save","proxy":"x"}' }), res)
  assert.equal(res.statusCode, 500)
  assert.equal(payload.error, 'disk full')
})

test('unsupported methods are refused', async () => {
  const res = fakeRes()
  await call(createHandler(deps()), fakeReq({ method: 'DELETE' }), res)
  assert.equal(res.statusCode, 405)
})

test('host helpers keep IPv6 and ports straight', () => {
  assert.equal(hostnameOf('127.0.0.1:3080'), '127.0.0.1')
  assert.equal(hostnameOf('[::1]:3080'), '::1')
  assert.equal(hostnameOf('::1'), '::1')
  assert.equal(originMatchesHost(undefined, 'x'), true)
  assert.equal(originMatchesHost('http://127.0.0.1:3080', '127.0.0.1:3080'), true)
  assert.equal(originMatchesHost('http://127.0.0.1:3080', '127.0.0.1:9999'), false)
  assert.equal(originMatchesHost('not a url', 'x'), false)
})
