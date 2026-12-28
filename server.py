#!/usr/bin/env python3
"""Limit Monitor — cek sisa kuota Ollama Cloud (jendela 5 jam + mingguan).

Server lokal, hanya memakai standard library Python.
API key tidak pernah ditulis ke disk, tidak pernah dicetak ke log,
dan tidak pernah dipakai untuk hal lain selain header Bearer ke ollama.com.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8787"))
UPSTREAM = "https://ollama.com"
TIMEOUT = 15
MAX_KEYS = 10
MAX_BODY = 4096
KEY_RE = re.compile(r"^[A-Za-z0-9_.\-]{8,512}$")

# Hanya berkas di daftar ini yang boleh dilayani: tidak ada path dari URL yang menyentuh disk.
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/css/style.css": ("css/style.css", "text/css; charset=utf-8"),
    # Hasil build TypeScript: dibuat lokal oleh `npm run build`, tidak masuk repo.
    "/app.js": ("dist/app.js", "text/javascript; charset=utf-8"),
}
# Fonta self-host: hanya berkas yang benar-benar ada di folder fonts/.
STATIC |= {f"/fonts/{f.name}": (f"fonts/{f.name}", "font/woff2") for f in (ROOT / "fonts").glob("*.woff2")}
CSP = (
    "default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; "
    "connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"
)


class UpstreamError(Exception):
    def __init__(self, status: int, retry_after: str | None = None):
        self.status = status
        self.retry_after = retry_after


def clean_key(raw: object) -> str | None:
    if not isinstance(raw, str):
        return None
    key = raw.strip()
    return key if KEY_RE.match(key) else None


def mask(key: str) -> str:
    return f"••••{key[-4:]}" if len(key) > 8 else "••••"


def window(part: object) -> dict | None:
    if not isinstance(part, dict):
        return None
    return {
        "remaining_percent": part.get("remaining_percent"),
        "resets_at": part.get("resets_at"),
    }


def normalize(balance: dict, usage: dict | None) -> dict:
    included = balance.get("included") or {}
    out = {
        "session": window(included.get("session")),
        "weekly": window(included.get("weekly")),
        "purchased_usd": (balance.get("purchased") or {}).get("balance_usd", 0),
        "usage": None,
    }
    if isinstance(usage, dict):
        out["usage"] = {
            "range": usage.get("range"),
            "totals": usage.get("totals") or {},
            "buckets": usage.get("buckets") or [],
        }
    return out


def upstream(path: str, key: str) -> dict:
    req = urllib.request.Request(
        UPSTREAM + path,
        headers={"Authorization": f"Bearer {key}", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise UpstreamError(exc.code, exc.headers.get("Retry-After")) from None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        raise UpstreamError(502) from None


def check_one(key: str) -> dict:
    with ThreadPoolExecutor(max_workers=2) as pool:
        bal = pool.submit(upstream, "/api/balance", key)
        use = pool.submit(upstream, "/api/usage?range=7d&group_by=model", key)
        balance, usage = bal.result(), use.result()
    return {"ok": True, "key": mask(key), "data": normalize(balance, usage)}


def describe(exc: UpstreamError) -> str:
    if exc.status in (401, 403):
        return "API key ditolak (tidak valid atau sudah dicabut)."
    if exc.status == 429:
        return f"Terlalu banyak permintaan ke Ollama, coba lagi dalam {exc.retry_after or 60} detik."
    if exc.status == 502:
        return "Gagal menghubungi ollama.com (jaringan/timeout)."
    return f"ollama.com membalas HTTP {exc.status}."


class Handler(BaseHTTPRequestHandler):
    server_version = "LimitMonitor"

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write(f"[{self.log_date_time_string()}] {self.command} {self.path}\n")

    def send_html(self, status: int, html: str) -> None:
        body = html.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        entry = STATIC.get(self.path)
        if entry is None:
            self.send_json(404, {"error": "not found"})
            return
        name, ctype = entry
        if ctype.startswith("text/html") and not (ROOT / "dist/app.js").exists():
            self.send_html(
                503,
                "<!doctype html><meta charset='utf-8'>"
                "<h1>Halaman belum dibangun</h1>"
                "<p>Buka terminal di folder ini, lalu jalankan sekali:</p>"
                "<pre>npm install\nnpm run build</pre>"
                "<p>Setelah itu muat ulang halaman ini.</p>",
            )
            return
        body = (ROOT / name).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if ctype.startswith("text/html"):
            self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        if self.path != "/api/check":
            self.send_json(404, {"error": "not found"})
            return
        # Wajib JSON: form lintas-situs tidak bisa mengirim header ini tanpa preflight.
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            self.send_json(415, {"error": "content-type harus application/json"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not 0 < length <= MAX_BODY:
            self.send_json(413, {"error": "body terlalu besar atau kosong"})
            return
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            raw_keys = payload.get("keys") or []
            if not isinstance(raw_keys, list):
                raise ValueError
        except (ValueError, AttributeError):
            self.send_json(400, {"error": "body harus {\"keys\": [\"...\"]}"})
            return

        keys = [k for k in (clean_key(x) for x in raw_keys if isinstance(x, str)) if k]
        if not keys:
            self.send_json(400, {"error": "tidak ada API key yang valid"})
            return
        if len(keys) > MAX_KEYS:
            self.send_json(400, {"error": f"maksimal {MAX_KEYS} key per pengecekan"})
            return

        results = []
        for key in keys:
            try:
                results.append(check_one(key))
            except UpstreamError as exc:
                results.append({"ok": False, "key": mask(key), "error": describe(exc), "status": exc.status})
        self.send_json(200, {"results": results})


def selftest() -> None:
    assert clean_key("  abc12345xyz  ") == "abc12345xyz"
    assert clean_key("bad key") is None
    assert clean_key("short") is None
    assert clean_key(123) is None
    assert mask("abcdefgh1234") == "••••1234"
    data = normalize(
        {"included": {"session": {"remaining_percent": 99.17, "resets_at": "2026-12-27T04:00:00Z"},
                      "weekly": {"remaining_percent": 47.2, "resets_at": "2026-12-28T00:00:00Z"}},
         "purchased": {"balance_usd": 0}},
        {"range": "7d", "totals": {"request_count": 3}, "buckets": [{"request_count": 1}]},
    )
    assert data["session"]["remaining_percent"] == 99.17
    assert data["usage"]["totals"]["request_count"] == 3
    assert data["purchased_usd"] == 0
    assert normalize({}, None)["usage"] is None
    print("selftest ok")


def main() -> None:
    if "--selftest" in sys.argv:
        selftest()
        return
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Limit Monitor jalan di http://{HOST}:{PORT}  (Ctrl+C untuk berhenti)")
    if HOST not in ("127.0.0.1", "localhost"):
        print("PERINGATAN: server terbuka ke jaringan. Jangan pakai di jaringan publik.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nberhenti.")


if __name__ == "__main__":
    main()
