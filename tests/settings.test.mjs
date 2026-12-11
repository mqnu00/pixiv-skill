// Settings file + proxy normalization. Run: node --test tests/
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  configDir, cookieFile, normalizeProxy, readCookieState, readSettings, settingsFile, writeSettings,
} from '../dsh/settings.js'

test('paths follow PIXIV_SKILL_HOME first', () => {
  const env = { PIXIV_SKILL_HOME: '/tmp/pxs-home', XDG_CONFIG_HOME: '/tmp/xdg' }
  assert.equal(configDir(env), '/tmp/pxs-home')
  assert.equal(settingsFile(env), '/tmp/pxs-home/settings.json')
  assert.equal(cookieFile(env), '/tmp/pxs-home/cookie.json')
})

test('paths fall back to XDG_CONFIG_HOME', () => {
  const env = { XDG_CONFIG_HOME: '/tmp/xdg' }
  assert.equal(configDir(env), join('/tmp/xdg', 'pixiv-skill'))
})

test('empty and direct words mean no proxy', () => {
  for (const value of ['', '   ', 'none', 'OFF', 'direct', 'null', '-', null, undefined]) {
    assert.deepEqual(normalizeProxy(value), { ok: true, value: '' })
  }
})

test('bare host:port gets an http scheme', () => {
  assert.deepEqual(normalizeProxy('127.0.0.1:7890'), { ok: true, value: 'http://127.0.0.1:7890' })
})

test('supported schemes survive', () => {
  assert.equal(normalizeProxy('socks5://10.0.0.2:1080').value, 'socks5://10.0.0.2:1080')
  assert.equal(normalizeProxy('https://proxy.local:8443').value, 'https://proxy.local:8443')
})

test('bad values are rejected with a reason', () => {
  assert.equal(normalizeProxy('ftp://127.0.0.1:21').ok, false)
  assert.equal(normalizeProxy('http://127.0.0.1:7890').ok, true)
  assert.equal(normalizeProxy('nonsense value').ok, false)
  assert.equal(normalizeProxy('http://').ok, false)
  // a proxy without a port is almost always a typo
  assert.equal(normalizeProxy('http://127.0.0.1').ok, false)
})

test('unusable settings file degrades to {}', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pxs-'))
  const env = { PIXIV_SKILL_HOME: dir }
  await writeFile(settingsFile(env), '{broken', 'utf8')
  assert.deepEqual(await readSettings(env), {})
  assert.deepEqual(await readCookieState(env), { present: false, updatedAt: null })
})

test('write then read round-trips and merges', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pxs-'))
  const env = { PIXIV_SKILL_HOME: dir }
  await writeSettings({ proxy: 'http://127.0.0.1:7890' }, env)
  assert.deepEqual(await readSettings(env), { proxy: 'http://127.0.0.1:7890' })
  await writeSettings({ proxy: '' }, env)
  assert.deepEqual(await readSettings(env), {})
  const raw = await readFile(settingsFile(env), 'utf8')
  assert.ok(raw.endsWith('\n'))
})

test('cookie presence is reported without leaking the value', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pxs-'))
  const env = { PIXIV_SKILL_HOME: dir }
  await writeFile(cookieFile(env), JSON.stringify({ cookies: { PHPSESSID: '1_secret' } }), 'utf8')
  const state = await readCookieState(env)
  assert.equal(state.present, true)
  assert.equal(JSON.stringify(state).includes('1_secret'), false)
})
