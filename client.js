// Browser half of the pixiv-skill bundle: the 设置 → Pixiv 页面.
//
// It talks to the same-origin route /_dsh/pixiv-skill (GET = state, POST = one
// action) and renders with the host's theme tokens only. No host UI primitives
// are required: controls here are plain elements so a host-side refactor of the
// primitives package cannot blank the page.
window.__ModuleLoader__.load({
  id: 'dsh-pixiv-skill',
  factory(require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')
    var h = React.createElement

    var NS = 'pixiv-skill'
    var API = '/_dsh/pixiv-skill'
    var HEADER = { 'Content-Type': 'application/json', 'x-dsh-pixiv-skill': '1' }
    var LOGIN_URL = 'https://accounts.pixiv.net/login?return_to=https%3A%2F%2Fwww.pixiv.net%2F&lang=zh'

    var css = [
      '.pxs-root{display:flex;flex-direction:column;gap:16px;padding:2px 0 8px;max-width:760px}',
      '.pxs-title{font-size:18px;font-weight:650;margin:0 0 4px;color:var(--dsw-alias-label-primary)}',
      '.pxs-intro{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-tertiary);margin:0}',
      '.pxs-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2);padding:16px;display:flex;flex-direction:column;gap:12px}',
      '.pxs-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px}',
      '.pxs-card-head h3{font-size:13px;font-weight:600;margin:0;color:var(--dsw-alias-label-primary)}',
      '.pxs-badge{white-space:nowrap;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:500;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary)}',
      '.pxs-badge.ok{color:var(--dsw-alias-label-success)}',
      '.pxs-badge.warn{color:var(--dsw-alias-label-warning)}',
      '.pxs-field{display:flex;flex-direction:column;gap:6px}',
      '.pxs-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}',
      '.pxs-input{font:inherit;font-size:13px;padding:7px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);outline:none;width:100%;box-sizing:border-box}',
      '.pxs-input:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.pxs-hint{font-size:11px;line-height:1.55;color:var(--dsw-alias-label-tertiary)}',
      '.pxs-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.pxs-btn{font:inherit;font-size:12.5px;padding:6px 14px;border-radius:8px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}',
      '.pxs-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}',
      '.pxs-btn:disabled{opacity:.55;cursor:default}',
      '.pxs-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:#fff}',
      '.pxs-btn.quiet{border-color:transparent;background:transparent;color:var(--dsw-alias-label-tertiary)}',
      '.pxs-alert{border-radius:8px;padding:8px 12px;font-size:12px;line-height:1.5}',
      '.pxs-alert.ok{background:rgba(46,204,113,.12);color:var(--dsw-alias-label-success)}',
      '.pxs-alert.err{background:rgba(231,76,60,.12);color:var(--dsw-alias-label-danger)}',
      '.pxs-alert.info{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}',
      '.pxs-kv{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.pxs-kv b{font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.pxs-log{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.6;max-height:120px;overflow:auto;white-space:pre-wrap;word-break:break-all;background:var(--dsw-alias-bg-layer-1);border-radius:8px;padding:8px 10px;color:var(--dsw-alias-label-tertiary);margin:0}',
      '.pxs-dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:5px;vertical-align:middle;background:var(--dsw-alias-label-tertiary)}',
      '.pxs-dot.ok{background:var(--dsw-alias-label-success)}',
      '.pxs-dot.warn{background:var(--dsw-alias-label-warning)}',
    ].join('\n')

    function useStyles() {
      React.useEffect(function () {
        var id = 'pxs-style'
        if (!document.getElementById(id)) {
          var tag = document.createElement('style')
          tag.id = id
          tag.setAttribute('data-plugin-css', 'dsh-pixiv-skill')
          tag.textContent = css
          ;(document.head || document.documentElement).appendChild(tag)
        }
      }, [])
    }

    function post(body) {
      return fetch(API, { method: 'POST', headers: HEADER, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status } }) })
        .catch(function (err) { return { ok: false, error: String(err && err.message ? err.message : err) } })
    }

    function get() {
      return fetch(API, { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status } }) })
        .catch(function (err) { return { ok: false, error: String(err && err.message ? err.message : err) } })
    }

    function fmtTime(iso) {
      if (!iso) return ''
      try {
        var d = new Date(iso)
        return d.toLocaleString()
      } catch {
        return iso
      }
    }

    function PixivSection(props) {
      var t = props.t
      useStyles()
      var [state, setState] = React.useState(null)
      var [loadErr, setLoadErr] = React.useState('')
      var [proxyInput, setProxyInput] = React.useState('')
      var [dirty, setDirty] = React.useState(false)
      var [saveMsg, setSaveMsg] = React.useState(null)
      var [testing, setTesting] = React.useState(false)
      var [testMsg, setTestMsg] = React.useState(null)
      var [checking, setChecking] = React.useState(false)
      var [loginResult, setLoginResult] = React.useState(null)
      var [checkErr, setCheckErr] = React.useState('')
      var [busy, setBusy] = React.useState('')
      var [pasteOpen, setPasteOpen] = React.useState(false)
      var [cookieInput, setCookieInput] = React.useState('')

      var applyState = function (s) {
        if (!s || s.ok === false) {
          setLoadErr((s && s.error) || t('loadFail'))
          return
        }
        setLoadErr('')
        setState(s)
        setProxyInput(function (prev) { return dirty ? prev : (s.proxy && s.proxy.raw) || '' })
      }

      var refresh = function () {
        return get().then(applyState)
      }

      var runCheck = function () {
        setChecking(true)
        setCheckErr('')
        return post({ action: 'check' }).then(function (res) {
          setChecking(false)
          if (res.ok && res.loginResult) {
            setLoginResult(res.loginResult)
            if (res.loginResult.ok) setState(function (prev) { return prev ? Object.assign({}, prev, { cookie: { present: true } }) : prev })
          } else {
            setCheckErr(res.error || t('checkFail'))
          }
        })
      }

      React.useEffect(function () { refresh() }, [])
      React.useEffect(function () {
        if (!state) return undefined
        if (!(state.login && state.login.running)) return undefined
        var timer = setInterval(function () {
          get().then(function (s) {
            applyState(s)
            if (s && s.login && !s.login.running && s.login.result) {
              setLoginResult(s.login.result)
              clearInterval(timer)
            }
          })
        }, 2000)
        return function () { clearInterval(timer) }
      }, [state && state.login && state.login.running])

      var save = function () {
        setBusy('save')
        setSaveMsg(null)
        post({ action: 'save', proxy: proxyInput }).then(function (res) {
          setBusy('')
          if (res.ok) {
            setDirty(false)
            setSaveMsg({ kind: 'ok', text: t('saved') })
            refresh()
          } else {
            setSaveMsg({ kind: 'err', text: res.error || t('saveFail') })
          }
        })
      }

      var test = function () {
        setTesting(true)
        setTestMsg(null)
        post({ action: 'test', proxy: proxyInput }).then(function (res) {
          setTesting(false)
          if (res.ok && res.test) {
            setTestMsg({ kind: 'ok', text: t('testOk', { ms: res.test.ms, status: res.test.status, proxy: res.test.proxy || t('direct') }) })
          } else if (res.test) {
            setTestMsg({ kind: 'err', text: t('testFail', { err: res.test.error || ('HTTP ' + res.test.status) }) })
          } else {
            setTestMsg({ kind: 'err', text: res.error || t('testFail', { err: '?' }) })
          }
        })
      }

      var startLogin = function () {
        setBusy('login')
        setLoginResult(null)
        setCheckErr('')
        post({ action: 'login' }).then(function (res) {
          setBusy('')
          if (res.ok) refresh()
          else setCheckErr(res.error || t('loginStartFail'))
        })
      }

      var cancel = function () {
        post({ action: 'cancel' }).then(function () { refresh() })
      }

      var logout = function () {
        setBusy('logout')
        post({ action: 'logout' }).then(function (res) {
          setBusy('')
          setLoginResult({ ok: false, account: {} })
          if (!res.ok && res.error) setCheckErr(res.error)
          refresh()
        })
      }

      var openBrowserLogin = function () {
        try { window.open(LOGIN_URL, '_blank', 'noopener,noreferrer') } catch (e) {}
        setPasteOpen(true)
      }

      var saveCookie = function () {
        var value = cookieInput.trim()
        if (!value) return
        setBusy('cookie')
        setCheckErr('')
        post({ action: 'setCookie', cookie: value }).then(function (res) {
          setBusy('')
          setCookieInput('')
          if (res.ok && res.loginResult) {
            setLoginResult(res.loginResult)
            setPasteOpen(false)
            refresh()
          } else {
            setCheckErr(res.error || t('checkFail'))
          }
        })
      }

      var proxy = state && state.proxy ? state.proxy : { raw: '', effective: '', valid: true }
      var login = state && state.login ? state.login : { running: false }
      var cookie = state && state.cookie ? state.cookie : { present: false }
      var account = (loginResult && loginResult.account) || {}
      var accountLabel = [account.name, account.account ? '@' + account.account : ''].filter(Boolean).join(' ')
      var loggedIn = Boolean(loginResult && loginResult.ok)
      var loginKnown = Boolean(loginResult) || Boolean(login.result)
      var running = Boolean(login.running)
      var canOpenLocal = Boolean(login.canOpenLocal)

      var statusBadge = running
        ? h('span', { className: 'pxs-badge warn' }, t('statusWaiting'))
        : checking
          ? h('span', { className: 'pxs-badge' }, t('statusChecking'))
          : loggedIn
            ? h('span', { className: 'pxs-badge ok' }, t('statusLoggedIn'))
            : loginKnown || !cookie.present
              ? h('span', { className: 'pxs-badge warn' }, t('statusLoggedOut'))
              : h('span', { className: 'pxs-badge' }, t('statusUnknown'))

      return h('div', { className: 'pxs-root' },
        h('div', null,
          h('h2', { className: 'pxs-title' }, t('title')),
          h('p', { className: 'pxs-intro' }, t('intro')),
        ),
        loadErr ? h('div', { className: 'pxs-alert err' }, loadErr) : null,

        h('section', { className: 'pxs-card' },
          h('div', { className: 'pxs-card-head' },
            h('h3', null, t('proxyTitle')),
            h('span', { className: proxy.effective ? 'pxs-badge ok' : 'pxs-badge' },
              proxy.effective ? t('proxyOn') : t('proxyDirect')),
          ),
          h('div', { className: 'pxs-field' },
            h('label', { className: 'pxs-label', htmlFor: 'pxs-proxy' }, t('proxyLabel')),
            h('input', {
              id: 'pxs-proxy',
              className: 'pxs-input',
              type: 'text',
              spellCheck: false,
              value: proxyInput,
              placeholder: 'http://127.0.0.1:7890',
              disabled: testing || busy === 'save',
              onChange: function (e) { setProxyInput(e.target.value); setDirty(true) },
              onKeyDown: function (e) { if (e.key === 'Enter' && dirty) save() },
            }),
            h('div', { className: 'pxs-hint' }, t('proxyHint')),
            proxy.valid === false ? h('div', { className: 'pxs-hint' }, proxy.error) : null,
          ),
          h('div', { className: 'pxs-row' },
            h('button', { className: 'pxs-btn primary', disabled: !dirty || busy === 'save', onClick: save },
              busy === 'save' ? t('saving') : t('save')),
            h('button', { className: 'pxs-btn', disabled: testing, onClick: test },
              testing ? t('testing') : t('test')),
            dirty ? h('span', { className: 'pxs-hint' }, t('unsaved')) : null,
          ),
          saveMsg ? h('div', { className: 'pxs-alert ' + saveMsg.kind }, saveMsg.text) : null,
          testMsg ? h('div', { className: 'pxs-alert ' + testMsg.kind }, testMsg.text) : null,
        ),

        h('section', { className: 'pxs-card' },
          h('div', { className: 'pxs-card-head' },
            h('h3', null, t('loginTitle')),
            statusBadge,
          ),
          h('div', { className: 'pxs-kv' },
            h('span', null, t('accountLabel'), ': ',
              h('b', null, loggedIn ? (accountLabel || t('accountUnknown')) : '—')),
            h('span', null, t('cookieLabel'), ': ',
              h('b', null, cookie.present ? fmtTime(cookie.updatedAt) : t('cookieNone'))),
            account && typeof account.x_restrict === 'number'
              ? h('span', null, t('r18Label'), ': ',
                  h('b', null, account.x_restrict > 0 ? t('r18On') : t('r18Off')))
              : null,
          ),
          h('div', { className: 'pxs-hint' }, t('loginHint')),
          h('div', { className: 'pxs-row' },
            h('button', { className: 'pxs-btn primary', onClick: openBrowserLogin },
              t(pasteOpen ? 'openAgain' : 'openInBrowser')),
            h('button', { className: 'pxs-btn', disabled: running || checking, onClick: runCheck },
              checking ? t('statusChecking') : t('loginCheck')),
            cookie.present ? h('button', { className: 'pxs-btn quiet', disabled: busy === 'logout', onClick: logout }, t('logout')) : null,
          ),
          pasteOpen
            ? h('div', { className: 'pxs-field' },
                h('label', { className: 'pxs-label', htmlFor: 'pxs-cookie' }, t('pasteLabel')),
                h('input', {
                  id: 'pxs-cookie',
                  className: 'pxs-input',
                  type: 'password',
                  autoComplete: 'off',
                  spellCheck: false,
                  value: cookieInput,
                  placeholder: t('pastePlaceholder'),
                  disabled: busy === 'cookie',
                  onChange: function (e) { setCookieInput(e.target.value) },
                  onKeyDown: function (e) { if (e.key === 'Enter' && cookieInput.trim()) saveCookie() },
                }),
                h('div', { className: 'pxs-hint' }, t('pasteHint')),
                h('div', { className: 'pxs-row' },
                  h('button', {
                    className: 'pxs-btn primary',
                    disabled: busy === 'cookie' || !cookieInput.trim(),
                    onClick: saveCookie,
                  }, busy === 'cookie' ? t('saveChecking') : t('saveCheck')),
                  h('button', {
                    className: 'pxs-btn quiet',
                    onClick: function () { setPasteOpen(false); setCookieInput('') },
                  }, t('pasteCancel')),
                ),
              )
            : h('button', { className: 'pxs-btn quiet', onClick: function () { setPasteOpen(true) } }, t('pasteToggle')),
          running
            ? h('div', null,
                h('div', { className: 'pxs-alert info' },
                  h('span', { className: 'pxs-dot warn' }), t('loginWaiting')),
                login.tail && login.tail.length
                  ? h('pre', { className: 'pxs-log' }, login.tail.slice(-6).join('\n'))
                  : null,
              )
            : null,
          loginResult && loginResult.ok
            ? h('div', { className: 'pxs-alert ok' }, t('loginOk', { who: accountLabel || t('accountUnknown') }))
            : null,
          loginResult && !loginResult.ok && loginResult.error
            ? h('div', { className: 'pxs-alert err' }, t('loginBad', { err: loginResult.error }))
            : null,
          checkErr ? h('div', { className: 'pxs-alert err' }, checkErr) : null,
          running ? h('button', { className: 'pxs-btn quiet', onClick: cancel }, t('loginCancel')) : null,
          canOpenLocal
            ? h('button', {
                className: 'pxs-btn quiet',
                disabled: running || busy === 'login',
                onClick: startLogin,
              }, t('serverLogin'))
            : null,
        ),
        state && state.paths
          ? h('div', { className: 'pxs-hint' }, t('paths', { settings: state.paths.settings, cookie: state.paths.cookie }))
          : null,
      )
    }

    var zh = {
      nav: 'Pixiv',
      title: 'Pixiv 技能',
      intro: 'Pixiv 插件在这里设置代理和登录。设置页和命令行共用同一份配置文件，所以模型执行命令时用的就是这里的代理。',
      proxyTitle: '网络代理',
      proxyOn: '已设置代理',
      proxyDirect: '直连',
      proxyLabel: '代理地址',
      proxyHint: '留空表示直连。插件不会使用 dsh 或系统环境变量里的代理（HTTPS_PROXY 等），只认这里保存的地址。支持 http://、https://、socks5://。',
      save: '保存',
      saving: '保存中…',
      saved: '已保存，之后的命令都走这个代理。',
      saveFail: '保存失败',
      test: '测试连接',
      testing: '测试中…',
      testOk: '通：{proxy}，HTTP {status}，{ms} ms',
      testFail: '不通：{err}',
      direct: '直连',
      unsaved: '有未保存的改动',
      loginTitle: 'Pixiv 登录',
      loginHint: '登录用你自己的浏览器完成——在新标签页打开 Pixiv 登录页，登录后把 PHPSESSID 交回这里。密码全程只在 Pixiv 官方页面输入，插件碰不到。要下载 R-18 作品，还需在 Pixiv 网页端把 R-18 显示打开。',
      openInBrowser: '在我的浏览器里登录 Pixiv',
      openAgain: '再打开一次 Pixiv 登录页',
      pasteToggle: '我登录好了，粘贴 PHPSESSID',
      pasteLabel: 'PHPSESSID',
      pastePlaceholder: '粘贴 PHPSESSID 的值',
      pasteHint: '获取方式：在刚才那个标签页按 F12 → Application（应用）→ Cookies → https://www.pixiv.net → 复制 PHPSESSID 的值。它是 HttpOnly 的，所以只能在这里取，document.cookie 看不到。它等同于你的登录状态，只会保存在这台 dsh 上。',
      saveCheck: '保存并检测',
      saveChecking: '保存中…',
      pasteCancel: '取消',
      serverLogin: '改用服务器上的浏览器（需要图形界面）',
      loginOpen: '打开登录窗口',
      loginOpening: '窗口已打开',
      loginWaiting: '等你在这个浏览器窗口里完成登录…窗口关闭后会自动检测结果。',
      loginCheck: '检测登录',
      loginCancel: '取消',
      loginOk: '登录成功：{who}',
      loginBad: '登录未完成：{err}',
      loginStartFail: '登录窗口没有启动成功',
      statusLoggedIn: '已登录',
      statusLoggedOut: '未登录',
      statusUnknown: '未检测',
      statusChecking: '检测中…',
      statusWaiting: '等待登录…',
      accountLabel: '账号',
      r18Label: 'R-18 显示',
      r18On: '已开启',
      r18Off: '未开启',
      accountUnknown: '已登录（未读到用户名）',
      cookieLabel: 'Cookie 保存时间',
      cookieNone: '没有保存',
      logout: '退出登录',
      checkFail: '检测失败',
      loadFail: '读不到设置',
      paths: '设置文件：{settings}｜Cookie 文件：{cookie}',
    }

    var en = {
      nav: 'Pixiv',
      title: 'Pixiv skill',
      intro: 'Proxy and login settings for the Pixiv skill. The settings page and the CLI share one file, so the model\'s commands use the proxy saved here.',
      proxyTitle: 'Network proxy',
      proxyOn: 'Proxy set',
      proxyDirect: 'Direct',
      proxyLabel: 'Proxy address',
      proxyHint: 'Empty means direct. dsh\'s and the shell\'s proxy variables (HTTPS_PROXY and friends) are ignored; only the address saved here is used. http://, https:// and socks5:// are supported.',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved. Commands now use this proxy.',
      saveFail: 'Could not save',
      test: 'Test connection',
      testing: 'Testing…',
      testOk: 'Reachable through {proxy}: HTTP {status}, {ms} ms',
      testFail: 'Unreachable: {err}',
      direct: 'direct',
      unsaved: 'Unsaved changes',
      loginTitle: 'Pixiv login',
      loginHint: 'Log in with your own browser: open the Pixiv login page in a new tab, then hand the PHPSESSID back here. The password is only ever typed into Pixiv\'s own page. R-18 works also needs R-18 display enabled in your Pixiv account settings.',
      openInBrowser: 'Log in to Pixiv in my browser',
      openAgain: 'Open the Pixiv login page again',
      pasteToggle: 'I signed in — paste PHPSESSID',
      pasteLabel: 'PHPSESSID',
      pastePlaceholder: 'Paste the PHPSESSID value',
      pasteHint: 'To find it: on that tab press F12 → Application → Cookies → https://www.pixiv.net → copy the PHPSESSID value. It is HttpOnly, so document.cookie cannot see it. It is equivalent to being signed in; it is stored only on this dsh host.',
      saveCheck: 'Save and check',
      saveChecking: 'Saving…',
      pasteCancel: 'Cancel',
      serverLogin: 'Use a browser on the server instead (needs a desktop)',
      loginOpen: 'Open login window',
      loginOpening: 'Window opened',
      loginWaiting: 'Waiting for you to finish signing in. The result is checked as soon as the window closes.',
      loginCheck: 'Check login',
      loginCancel: 'Cancel',
      loginOk: 'Signed in as {who}',
      loginBad: 'Login did not finish: {err}',
      loginStartFail: 'The login window did not start',
      statusLoggedIn: 'Signed in',
      statusLoggedOut: 'Not signed in',
      statusUnknown: 'Unknown',
      statusChecking: 'Checking…',
      statusWaiting: 'Waiting…',
      accountLabel: 'Account',
      r18Label: 'R-18 display',
      r18On: 'enabled',
      r18Off: 'disabled',
      accountUnknown: 'Signed in (name unavailable)',
      cookieLabel: 'Cookie saved',
      cookieNone: 'none',
      logout: 'Sign out',
      checkFail: 'Check failed',
      loadFail: 'Could not read settings',
      paths: 'Settings: {settings} | Cookie: {cookie}',
    }

    function apply(ctx) {
      var t = ctx.locale.bind(NS)
      var format = function (text, vars) {
        if (!vars) return text
        return Object.keys(vars).reduce(function (acc, key) {
          return acc.split('{' + key + '}').join(String(vars[key]))
        }, text)
      }
      ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }) }, 'pixiv-skill: dictionaries')
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({
          name: 'settings.section',
          id: 'pixiv-skill',
          order: 45,
          label: function () { return t('nav') },
          locale: NS,
          inject: function () { return { t: function (key, vars) { return format(t(key), vars) } } },
        }, PixivSection)
      })
    }

    exports.inject = ['slots', 'locale']
    exports.apply = apply
    return module.exports
  },
})
