"""Settings, proxy and login-check tests. No network needed.

Run: python -m unittest discover -s tests
"""

import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from pixiv_skill import api, cli, config  # noqa: E402
from pixiv_skill.api import PixivClient, PixivError  # noqa: E402


class SettingsFileTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = mock.patch.dict(os.environ, {"PIXIV_SKILL_HOME": self.tmp.name}, clear=False)
        self.env.start()
        for var in ("XDG_CONFIG_HOME", "PIXIV_COOKIE", "PIXIV_PHPSESSID"):
            os.environ.pop(var, None)

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_paths_live_under_home(self):
        self.assertEqual(config.settings_file(), Path(self.tmp.name) / "settings.json")
        self.assertEqual(config.cookie_file(), Path(self.tmp.name) / "cookie.json")

    def test_save_and_load_roundtrip(self):
        config.save_settings({"proxy": "http://127.0.0.1:7890"})
        self.assertEqual(config.load_settings()["proxy"], "http://127.0.0.1:7890")
        self.assertEqual(config.proxy_url(), "http://127.0.0.1:7890")

    def test_proxy_can_be_cleared(self):
        config.save_settings({"proxy": "http://127.0.0.1:7890"})
        config.save_settings({"proxy": ""})
        self.assertEqual(config.proxy_url(), "")

    def test_broken_json_degrades_to_defaults(self):
        config.settings_file().write_text("{not json", encoding="utf-8")
        self.assertEqual(config.load_settings(), {})
        self.assertEqual(config.proxy_url(), "")

    def test_normalize(self):
        self.assertEqual(config.normalize_proxy(""), "")
        self.assertEqual(config.normalize_proxy("none"), "")
        self.assertEqual(config.normalize_proxy("direct"), "")
        self.assertEqual(config.normalize_proxy("127.0.0.1:7890"), "http://127.0.0.1:7890")
        self.assertEqual(config.normalize_proxy(" socks5://10.0.0.2:1080 "), "socks5://10.0.0.2:1080")
        with self.assertRaises(ValueError):
            config.normalize_proxy("ftp://127.0.0.1:21")
        with self.assertRaises(ValueError):
            config.normalize_proxy("http://")
        with self.assertRaises(ValueError):
            config.normalize_proxy("http://127.0.0.1:not-a-port")


class ClientProxyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = mock.patch.dict(os.environ, {
            "PIXIV_SKILL_HOME": self.tmp.name,
            "HTTPS_PROXY": "http://127.0.0.1:9",
            "https_proxy": "http://127.0.0.1:9",
            "HTTP_PROXY": "http://127.0.0.1:9",
            "http_proxy": "http://127.0.0.1:9",
        }, clear=False)
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_saved_proxy_is_used(self):
        config.save_settings({"proxy": "http://127.0.0.1:20171"})
        client = PixivClient({})
        self.assertEqual(client.proxy, "http://127.0.0.1:20171")
        self.assertEqual(client.session.proxies, {
            "http": "http://127.0.0.1:20171",
            "https": "http://127.0.0.1:20171",
        })

    def test_environment_proxy_is_ignored(self):
        client = PixivClient({})
        self.assertFalse(client.session.trust_env)
        self.assertEqual(client.session.proxies, {})

    def test_explicit_direct_overrides_saved_proxy(self):
        config.save_settings({"proxy": "http://127.0.0.1:20171"})
        client = PixivClient({}, proxy="")
        self.assertEqual(client.session.proxies, {})

    def test_explicit_proxy_overrides_saved_proxy(self):
        config.save_settings({"proxy": "http://127.0.0.1:20171"})
        client = PixivClient({}, proxy="socks5://10.0.0.2:1080")
        self.assertEqual(client.session.proxies["https"], "socks5://10.0.0.2:1080")

    def test_probe_uses_given_proxy(self):
        with mock.patch("requests.Session.get") as get:
            get.return_value = mock.Mock(status_code=200)
            result = api.probe("http://127.0.0.1:20171")
        self.assertTrue(result["ok"])
        self.assertEqual(result["proxy"], "http://127.0.0.1:20171")


class LoginStateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = mock.patch.dict(os.environ, {"PIXIV_SKILL_HOME": self.tmp.name}, clear=False)
        self.env.start()
        for var in ("PIXIV_COOKIE", "PIXIV_PHPSESSID"):
            os.environ.pop(var, None)

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_verify_reports_missing_cookie(self):
        result = PixivClient({}).verify()
        self.assertFalse(result["ok"])
        self.assertEqual(result["kind"], "auth")

    def test_verify_surfaces_account(self):
        client = PixivClient({"PHPSESSID": "1_abc"})
        with mock.patch.object(PixivClient, "logged_in", return_value=True), \
             mock.patch.object(PixivClient, "account", return_value={"name": "tester", "account": "tester_id"}):
            result = client.verify()
        self.assertTrue(result["ok"])
        self.assertEqual(result["account"]["name"], "tester")

    def test_cookie_json_without_cookie(self):
        out = io.StringIO()
        with redirect_stdout(out), redirect_stderr(io.StringIO()):
            code = cli.main(["cookie", "--json"])
        self.assertEqual(code, 3)
        payload = json.loads(out.getvalue())
        self.assertFalse(payload["ok"])

    def test_cookie_set_from_stdin_is_saved_and_verified(self):
        out = io.StringIO()
        with mock.patch.object(PixivClient, "verify", return_value={"ok": True, "account": {"name": "tester"}}), \
                mock.patch("sys.stdin", io.StringIO("1_fromstdin\n")), \
                redirect_stdout(out), redirect_stderr(io.StringIO()):
            code = cli.main(["cookie", "--set", "-", "--json"])
        self.assertEqual(code, 0)
        self.assertEqual(config.load_cookies()[0], {"PHPSESSID": "1_fromstdin"})
        payload = json.loads(out.getvalue())
        self.assertTrue(payload["ok"])
        self.assertNotIn("1_fromstdin", out.getvalue())

    def test_cookie_json_with_valid_cookie(self):
        config.save_cookies({"PHPSESSID": "1_abc"})
        out = io.StringIO()
        with mock.patch.object(PixivClient, "verify", return_value={"ok": True, "account": {"name": "tester"}}), \
             redirect_stdout(out), redirect_stderr(io.StringIO()):
            code = cli.main(["cookie", "--json"])
        self.assertEqual(code, 0)
        payload = json.loads(out.getvalue())
        self.assertTrue(payload["ok"])
        self.assertEqual(payload["account"]["name"], "tester")


class AccountFieldsTest(unittest.TestCase):
    def test_reads_the_self_endpoint(self):
        client = PixivClient({"PHPSESSID": "123_x"})
        payload = {"userData": {"id": "123", "name": "tester", "pixivId": "user_abc",
                                "xRestrict": 1, "adult": True, "premium": False}}
        with mock.patch.object(PixivClient, "_get", return_value=payload) as get:
            account = client.account()
        self.assertEqual(account["name"], "tester")
        self.assertEqual(account["account"], "user_abc")
        self.assertEqual(account["id"], "123")
        self.assertEqual(account["x_restrict"], 1)
        self.assertTrue(account["adult"])
        self.assertEqual(get.call_args[0][0], "/ajax/user/self")

    def test_falls_back_to_the_id_inside_the_cookie(self):
        client = PixivClient({"PHPSESSID": "456_x"})
        calls = []

        def fake_get(path, *args, **kwargs):
            calls.append(path)
            if path == "/ajax/user/self":
                raise PixivError("没有", "not_found")
            return {"userId": "456", "name": "tester2", "pixivId": "user_x"}

        with mock.patch.object(PixivClient, "_get", side_effect=fake_get):
            account = client.account()
        self.assertEqual(account["name"], "tester2")
        self.assertEqual(calls, ["/ajax/user/self", "/ajax/user/456"])

    def test_extra_endpoint_alone_yields_no_name(self):
        # /ajax/user/extra carries counts only; it must not be treated as a profile.
        client = PixivClient({"PHPSESSID": "garbage"})
        payload = {"following": 1, "followers": 2, "mypixivCount": 3, "background": None}
        with mock.patch.object(PixivClient, "_get", return_value=payload):
            self.assertEqual(client.account(), {})

    def test_no_cookie_means_no_account(self):
        self.assertEqual(PixivClient({}).account(), {})


class ConfigCommandTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = mock.patch.dict(os.environ, {"PIXIV_SKILL_HOME": self.tmp.name}, clear=False)
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_set_proxy_writes_file(self):
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            code = cli.main(["config", "--set-proxy", "127.0.0.1:7890"])
        self.assertEqual(code, 0)
        self.assertEqual(config.load_settings()["proxy"], "http://127.0.0.1:7890")

    def test_show_reports_direct_by_default(self):
        out = io.StringIO()
        with redirect_stdout(out), redirect_stderr(io.StringIO()):
            code = cli.main(["config", "--json"])
        self.assertEqual(code, 0)
        payload = json.loads(out.getvalue())
        self.assertEqual(payload["proxy"], "")
        self.assertTrue(payload["direct"])

    def test_rejects_bad_proxy(self):
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            code = cli.main(["config", "--set-proxy", "ftp://x:1"])
        self.assertEqual(code, 2)

    def test_test_action_reports_failure(self):
        with mock.patch("pixiv_skill.api.probe", return_value={"ok": False, "status": 0, "ms": 1, "error": "boom"}), \
             redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            code = cli.main(["config", "--test"])
        self.assertEqual(code, 5)

    def test_proxy_flag_overrides_for_one_run(self):
        config.save_settings({"proxy": ""})
        args = cli.build_parser().parse_args(["config", "--proxy", "127.0.0.1:20171"])
        self.assertEqual(cli.effective_proxy(args), "http://127.0.0.1:20171")

    def test_direct_and_proxy_conflict(self):
        args = cli.build_parser().parse_args(["config", "--direct", "--proxy", "127.0.0.1:20171"])
        with self.assertRaises(cli.UsageError):
            cli.effective_proxy(args)


class LoginWindowTest(unittest.TestCase):
    def test_headless_machine_refuses_before_launching_a_browser(self):
        from pixiv_skill import login
        with mock.patch.object(login, "has_display", return_value=False), \
             mock.patch.object(login, "find_browser", side_effect=AssertionError("browser must not be looked up")):
            with self.assertRaises(login.LoginError) as ctx:
                login.browser_login()
        self.assertEqual(ctx.exception.kind, "auth")
        self.assertIn("图形界面", str(ctx.exception))

    def test_has_display_reads_linux_session_variables(self):
        from pixiv_skill import login
        with mock.patch.dict(os.environ, {"DISPLAY": ":0"}, clear=False):
            self.assertTrue(login.has_display())

    def test_login_window_gets_the_configured_proxy(self):
        from pixiv_skill import login
        self.assertEqual(login.proxy_args("http://127.0.0.1:7890"),
                         ("--proxy-server=http://127.0.0.1:7890",))
        self.assertEqual(login.proxy_args(""), ())


if __name__ == "__main__":
    unittest.main()
