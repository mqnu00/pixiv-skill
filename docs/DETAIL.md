# Pixiv 技能

给 dsh 接上 Pixiv：模型可以搜索、看排行、查详情、下载插画 / 漫画 / 动图 / 小说。多页作品合成 PDF，小说系列合并成一个 TXT。真实工作全在 `scripts/pixiv.py`，插件负责两件事——把这个技能注册给模型，以及提供设置页。

## 设置页

**设置 → Pixiv**（侧栏里的 `Pixiv` 一节）。

### 网络代理

- 只认这里保存的地址。插件**不会**读取 `HTTPS_PROXY` / `https_proxy` 等环境变量，也不会借用 dsh 自己的代理——这正是它存在的理由：装了 dsh-net-proxy 或在代理环境里跑 dsh 时，Pixiv 命令不该被别的出口劫持。
- 留空 = 直连；支持 `http://`、`https://`、`socks5://`、`socks4://`，不写协议时按 `http://` 处理。
- **测试连接**用当前输入框里的值访问一次 `www.pixiv.net`，显示 HTTP 状态和耗时；不会落盘，只有**保存**才写文件。
- 设置写在 `~/.config/pixiv-skill/settings.json`（Windows：`%APPDATA%\pixiv-skill\`），与命令行共用同一份。

### 登录

登录在**你自己的浏览器**里完成，dsh 跑在远程服务器上也一样：

1. 点「在我的浏览器里登录 Pixiv」，新标签页打开 Pixiv 登录页（密码只输入到 Pixiv 官网，插件不接触）。
2. 在那个页面按 F12 → Application（应用）→ Cookies → `https://www.pixiv.net` → 复制 `PHPSESSID` 的值。
3. 回到设置页点「我登录好了，粘贴 PHPSESSID」，贴进去，点「保存并检测」。

保存后插件立刻拿它真的请求一次 Pixiv，成功就直接显示账号名。「检测登录」随时可点；「退出登录」删除保存的 Cookie。`PHPSESSID` 是 HttpOnly 的，所以只能在开发者工具里取，`document.cookie` 看不到；它只写入本机 `cookie.json`，不回显、不写日志。

服务器有图形界面时，底部还会多一个「改用服务器上的浏览器」，走原来那套临时浏览器窗口（带配置的代理）。

R-18 作品还需要在 Pixiv 网页端账号设置里打开 R-18 显示。

## 命令行

设置页之外，同一套能力在命令行可用：

```bash
python3 scripts/pixiv.py config --show          # 当前代理与文件位置
python3 scripts/pixiv.py config --set-proxy http://127.0.0.1:7890
python3 scripts/pixiv.py config --test          # 用生效的代理探测 Pixiv
python3 scripts/pixiv.py cookie --json          # 检测登录，输出 JSON
python3 scripts/pixiv.py search 初音ミク -n 5
python3 scripts/pixiv.py rank daily
python3 scripts/pixiv.py download 153094632 --out ~/Downloads/pixiv
```

`--proxy URL` 可以在单条命令上临时覆盖代理，`--direct` 强制直连。

## 限制

- 服务器端的登录窗口需要图形界面；纯服务器环境请用设置页的「我的浏览器」流程，或 `cookie --set -`。
- 搜索 `-o popular|male|female` 需要 Pixiv Premium，否则 Pixiv 会静默按最新排序。
- 代理只作用于本插件的请求（含登录窗口），不影响 dsh 其他插件的网络。
- 下载仅供个人使用，请勿未经作者许可转载。
