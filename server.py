#!/usr/bin/env python3
"""
Локальный сервер для Twitch-симулятора.

Отдаёт статику (index.html / style.css / app.js) и маленький прокси,
чтобы браузер мог брать метаданные бейджей Twitch без CORS-ошибок.
"""
import json
import os
import re
import secrets
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(ROOT, "twitch-app.json")
SESSION_PATH = os.path.join(ROOT, "twitch-session.json")
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

SCOPES = "user:read:follows user:read:email user:read:subscriptions"


def read_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return default


def write_json(path, data):
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception:  # noqa: BLE001
        pass


def request_json(url, method="GET", data=None, headers=None, timeout=12):
    body = None
    hdrs = {"User-Agent": UA, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    if data is not None:
        body = urllib.parse.urlencode(data).encode()
        hdrs["Content-Type"] = "application/x-www-form-urlencoded"
    req = urllib.request.Request(url, data=body, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))



def fetch(url, timeout=10):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):  # тихий лог
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, payload):
        data = payload if isinstance(payload, (bytes, bytearray)) else json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    # ---------------- API ----------------
    def base_url(self):
        port = self.server.server_address[1]
        return f"http://localhost:{port}"

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/auth/login":
            return self.oauth_login()
        if u.path == "/auth/callback":
            return self.oauth_callback(parse_qs(u.query))
        if u.path.startswith("/api/oauth/"):
            return self.oauth_api(u.path, parse_qs(u.query))
        if not u.path.startswith("/api/"):
            return super().do_GET()
        q = parse_qs(u.query)
        try:
            if u.path == "/api/badges/global":
                return self.badges_global()
            if u.path == "/api/badges/channel":
                return self.badges_channel(q)
            if u.path == "/api/twitch/info":
                return self.twitch_info(q)
            if u.path == "/api/twitch/live":
                return self.twitch_live(q)
            return self._json(404, {"error": "not found"})
        except Exception as e:  # noqa: BLE001
            return self._json(500, {"error": str(e)[:200]})

    def do_POST(self):
        u = urlparse(self.path)
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            try:
                body = json.loads(raw.decode("utf-8", "replace") or "{}")
            except Exception:  # noqa: BLE001
                body = {}
            if u.path == "/api/oauth/config":
                return self.save_config(body)
            if u.path == "/api/oauth/logout":
                return self.oauth_logout()
            return self._json(404, {"error": "not found"})
        except Exception as e:  # noqa: BLE001
            return self._json(500, {"error": str(e)[:200]})

    # ---------------- OAuth ----------------
    def _config(self):
        return read_json(CONFIG_PATH, {})

    def _session(self):
        return read_json(SESSION_PATH, {})

    def _redirect(self, location):
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def save_config(self, body):
        cid = str(body.get("client_id") or "").strip()
        secret = str(body.get("client_secret") or "").strip()
        if not cid or not secret:
            return self._json(400, {"error": "client_id и client_secret обязательны"})
        write_json(CONFIG_PATH, {"client_id": cid, "client_secret": secret})
        return self._json(200, {"ok": True, "redirect_uri": self.base_url() + "/auth/callback"})

    def oauth_login(self):
        cfg = self._config()
        if not cfg.get("client_id") or not cfg.get("client_secret"):
            return self._redirect("/?oauth=setup")
        state = secrets.token_urlsafe(16)
        write_json(os.path.join(ROOT, ".oauth-state"), {"state": state})
        params = {
            "client_id": cfg["client_id"],
            "redirect_uri": self.base_url() + "/auth/callback",
            "response_type": "code",
            "scope": SCOPES,
            "state": state,
        }
        return self._redirect("https://id.twitch.tv/oauth2/authorize?" + urllib.parse.urlencode(params))

    def oauth_callback(self, q):
        cfg = self._config()
        code = (q.get("code") or [""])[0]
        state = (q.get("state") or [""])[0]
        saved = read_json(os.path.join(ROOT, ".oauth-state"), {})
        if not code or not cfg.get("client_id"):
            return self._redirect("/?oauth=error")
        if saved.get("state") and state and saved.get("state") != state:
            return self._redirect("/?oauth=error")
        try:
            tok = request_json(
                "https://id.twitch.tv/oauth2/token",
                method="POST",
                data={
                    "client_id": cfg["client_id"],
                    "client_secret": cfg["client_secret"],
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": self.base_url() + "/auth/callback",
                },
            )
            access = tok.get("access_token")
            if not access:
                return self._redirect("/?oauth=error")
            me = self.helix_get("/users", access)
            user = (me.get("data") or [{}])[0]
            write_json(
                SESSION_PATH,
                {
                    "access_token": access,
                    "refresh_token": tok.get("refresh_token"),
                    "user": user,
                },
            )
            return self._redirect("/?connected=1")
        except Exception:  # noqa: BLE001
            return self._redirect("/?oauth=error")

    def helix_get(self, path, token=None):
        cfg = self._config()
        token = token or self._session().get("access_token")
        if not token or not cfg.get("client_id"):
            return {}
        return request_json(
            "https://api.twitch.tv/helix" + path,
            headers={
                "Client-Id": cfg["client_id"],
                "Authorization": "Bearer " + token,
            },
        )

    def oauth_api(self, path, q):
        if path == "/api/oauth/status":
            s = self._session()
            cfg = self._config()
            return self._json(
                200,
                {
                    "connected": bool(s.get("access_token")),
                    "configured": bool(cfg.get("client_id") and cfg.get("client_secret")),
                    "user": s.get("user") or None,
                    "redirect_uri": self.base_url() + "/auth/callback",
                },
            )
        if path == "/api/oauth/me":
            s = self._session()
            if not s.get("access_token"):
                return self._json(401, {"error": "not connected"})
            user = s.get("user") or {}
            follows = []
            try:
                data = self.helix_get("/channels/followed?user_id=" + str(user.get("id")) + "&first=100")
                for item in data.get("data") or []:
                    follows.append(
                        {
                            "login": item.get("broadcaster_login"),
                            "name": item.get("broadcaster_name"),
                            "game": item.get("game_name"),
                            "title": item.get("title"),
                        }
                    )
            except Exception:  # noqa: BLE001
                pass
            return self._json(200, {"user": user, "follows": follows})
        if path == "/api/oauth/logout":
            return self.oauth_logout()
        return self._json(404, {"error": "not found"})

    def oauth_logout(self):
        try:
            if os.path.exists(SESSION_PATH):
                os.remove(SESSION_PATH)
        except Exception:  # noqa: BLE001
            pass
        return self._json(200, {"ok": True})

    def badges_global(self):
        sources = (
            "https://api.ivr.fi/v2/twitch/badges/global",
            "https://badges.twitch.tv/v1/badges/global/display",
        )
        last = None
        for url in sources:
            try:
                raw = fetch(url)
                json.loads(raw)
                return self._json(200, raw)
            except Exception as e:  # noqa: BLE001
                last = e
        raise RuntimeError(f"badges unavailable: {last}")

    def badges_channel(self, q):
        cid = re.sub(r"\D", "", (q.get("id") or [""])[0])
        if not cid:
            return self._json(400, {"error": "id required"})
        sources = (
            f"https://badges.twitch.tv/v1/badges/channels/{cid}/display",
            f"https://api.ivr.fi/v2/twitch/badges/channel?id={cid}",
        )
        for url in sources:
            try:
                raw = fetch(url)
                json.loads(raw)
                return self._json(200, raw)
            except Exception:  # noqa: BLE001
                continue
        return self._json(200, {"badge_sets": {}})

    def twitch_info(self, q):
        ch = clean_channel((q.get("channel") or [""])[0])
        if not ch:
            return self._json(400, {"error": "channel required"})
        out = {"channel": ch}
        for key, ep in (
            ("uptime", "uptime"),
            ("title", "title"),
            ("game", "game"),
            ("avatar", "avatar"),
        ):
            try:
                out[key] = fetch(f"https://decapi.me/twitch/{ep}/{ch}", timeout=8).decode(
                    "utf-8", "replace"
                ).strip()
            except Exception:  # noqa: BLE001
                out[key] = ""
        return self._json(200, out)

    def twitch_live(self, q):
        channels = [clean_channel(c) for c in (q.get("channels") or [""])[0].split(",")]
        channels = [c for c in channels if c][:24]
        out = {}
        for ch in channels:
            try:
                txt = fetch(f"https://decapi.me/twitch/uptime/{ch}", timeout=6).decode(
                    "utf-8", "replace"
                ).strip()
                out[ch] = not re.search(r"offline|не в сети", txt, re.I)
            except Exception:  # noqa: BLE001
                out[ch] = None
        return self._json(200, out)


def clean_channel(value):
    return re.sub(r"[^a-z0-9_]", "", str(value).lower())


def free_port(start=8777, end=8799):
    for port in range(start, end):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise SystemExit("Не нашёл свободный порт 8777-8798")


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else free_port()
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://localhost:{port}/"
    print("Twitch-симулятор запущен:")
    print("  " + url)
    print("Остановить: Ctrl+C")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nОстановлено.")


if __name__ == "__main__":
    main()
