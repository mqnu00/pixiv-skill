"""Where the cookie, the settings file and downloads live.

The cookie and settings are kept outside the skill folder so updating or
re-cloning the skill never deletes them, and they can never be committed by
accident. The settings page in DeepSeek Harness writes the same files, so the
CLI and the plugin always agree on proxy and login state.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

PROXY_SCHEMES = ("http", "https", "socks5", "socks5h", "socks4")


def config_dir() -> Path:
    custom = os.environ.get("PIXIV_SKILL_HOME", "").strip()
    if custom:
        return Path(custom).expanduser()
    if sys.platform == "win32" and os.environ.get("APPDATA"):
        return Path(os.environ["APPDATA"]) / "pixiv-skill"
    base = os.environ.get("XDG_CONFIG_HOME", "").strip() or "~/.config"
    return Path(base).expanduser() / "pixiv-skill"


def cookie_file() -> Path:
    return config_dir() / "cookie.json"


def parse_cookie_string(text: str) -> dict:
    """Accept ``PHPSESSID=xxx; other=yyy`` or just the bare PHPSESSID value."""
    text = text.strip().strip('"').strip("'")
    if text.lower().startswith("cookie:"):
        text = text[7:].strip()
    if "=" not in text:
        return {"PHPSESSID": text} if text else {}
    cookies = {}
    for pair in text.split(";"):
        name, sep, value = pair.strip().partition("=")
        if sep and name.strip():
            cookies[name.strip()] = value.strip()
    return cookies


def load_cookies() -> tuple[dict, str]:
    """Return (cookies, source). Environment variables win over the saved file."""
    for var in ("PIXIV_COOKIE", "PIXIV_PHPSESSID"):
        value = os.environ.get(var, "").strip()
        if value:
            cookies = parse_cookie_string(value)
            if cookies:
                return cookies, f"环境变量 {var}"
    path = cookie_file()
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}, ""
        cookies = data.get("cookies") if isinstance(data, dict) else None
        if isinstance(cookies, dict) and cookies:
            return {str(k): str(v) for k, v in cookies.items()}, str(path)
    return {}, ""


def save_cookies(cookies: dict) -> Path:
    path = cookie_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps({"cookies": cookies}, ensure_ascii=False, indent=2),
                   encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, path)
    return path


def clear_cookies() -> bool:
    path = cookie_file()
    if path.exists():
        path.unlink()
        return True
    return False


# ── settings (proxy) ─────────────────────────────────────────────────
#
# The plugin's settings page owns this file. The CLI only reads it unless the
# user runs ``pixiv.py config --proxy ...``. Environment proxies are never used:
# the whole point of the setting is that dsh's own proxy (or the shell's) must
# not leak into Pixiv requests.

def settings_file() -> Path:
    return config_dir() / "settings.json"


def load_settings() -> dict:
    """Return the stored settings; unknown or broken content degrades to {}."""
    path = settings_file()
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    out: dict = {}
    proxy = data.get("proxy")
    if isinstance(proxy, str):
        out["proxy"] = proxy.strip()
    return out


def normalize_proxy(value: str | None) -> str:
    """Normalize a proxy value; '' means direct. Raises ValueError when invalid.

    Accepts ``127.0.0.1:7890`` (scheme defaults to http) and the schemes in
    :data:`PROXY_SCHEMES`. ``none`` / ``off`` / ``direct`` mean direct.
    """
    text = (value or "").strip()
    if not text:
        return ""
    if text.lower() in ("none", "off", "direct", "null", "-"):
        return ""
    if "://" not in text:
        text = "http://" + text
    parsed = urlparse(text)
    if parsed.scheme.lower() not in PROXY_SCHEMES:
        raise ValueError(f"不支持的代理协议：{parsed.scheme}（可用：{', '.join(PROXY_SCHEMES)}）")
    if not parsed.hostname:
        raise ValueError("代理地址缺少主机名，例如：http://127.0.0.1:7890")
    try:
        parsed.port
    except ValueError:
        raise ValueError("代理端口不是合法数字") from None
    return text


def save_settings(patch: dict) -> Path:
    """Merge ``patch`` into the settings file and write it back (0600)."""
    data = load_settings()
    for key, value in patch.items():
        if value is None:
            data.pop(key, None)
        else:
            data[key] = value
    path = settings_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, path)
    return path


def proxy_url() -> str:
    """The configured proxy ('' = direct). Broken values are ignored."""
    try:
        return normalize_proxy(load_settings().get("proxy", ""))
    except ValueError:
        return ""


def proxies_for(proxy: str) -> dict:
    """requests ``proxies`` mapping for one proxy URL ('' = no proxy at all)."""
    return {"http": proxy, "https": proxy} if proxy else {}


def download_dir(override: str | None = None) -> Path:
    value = override or os.environ.get("PIXIV_DOWNLOAD_DIR", "").strip()
    return Path(value).expanduser() if value else Path.cwd() / "pixiv-downloads"
