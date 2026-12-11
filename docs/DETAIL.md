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

- **打开登录窗口**：在这台机器上启动一个临时浏览器窗口（Chrome / Edge / Brave / Chromium），走的是上面配置的代理。你在窗口里自己登录，密码不经过插件。
- 登录成功后窗口自动关闭，Cookie 存进 `cookie.json`，插件随即自动检测一次并显示账号名。
- **检测登录**随时可点：它会真的拿 Cookie 请求一次 Pixiv 接口，返回「已登录 / Cookie 失效」而不是只看文件在不在。
- **退出登录**删除保存的 Cookie。
- R-18 作品还需要在 Pixiv 网页端账号设置里打开 R-18 显示。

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

- 登录窗口需要图形界面与本机浏览器；纯服务器环境请改用 `cookie --set -` 手动粘贴 `PHPSESSID`。
- 搜索 `-o popular|male|female` 需要 Pixiv Premium，否则 Pixiv 会静默按最新排序。
- 代理只作用于本插件的请求（含登录窗口），不影响 dsh 其他插件的网络。
- 下载仅供个人使用，请勿未经作者许可转载。
