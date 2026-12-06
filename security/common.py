"""Fungsi bersama security toolkit FMK.

Menerapkan prinsip secure coding untuk alat uji:
- Target dibatasi hanya localhost/loopback (menolak host eksternal).
- Timeout tetap dan batas jumlah request untuk mencegah pengujian lepas kendali.
- Verifikasi TLS aktif dan redirect tidak diikuti otomatis.
- Keluaran disanitasi agar token/secret tidak ikut tercatat.
Alat ini hanya untuk menguji aplikasi milik tim pada lingkungan yang diizinkan.
"""
from __future__ import annotations

import ipaddress
import json
import os
import re
from datetime import datetime, timezone
from urllib.parse import urlparse

try:
    import requests
except ImportError:  # requests dipasang dari requirements.txt
    requests = None

TIMEOUT_SECONDS = 5
MAX_REQUESTS = 20
_ALLOWED_HOSTNAMES = {"localhost", "127.0.0.1", "::1"}
# Menyamarkan seluruh nilai setelah kata kunci sensitif pada satu baris.
_SECRET_PATTERN = re.compile(
    r"(authorization|bearer|password|secret|token|cookie)[^\r\n]*", re.IGNORECASE
)


class SecurityToolError(RuntimeError):
    """Kesalahan penggunaan toolkit (mis. target tidak diizinkan)."""


def is_local_target(url: str) -> bool:
    """True hanya jika URL menunjuk ke localhost/loopback."""
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    host = parsed.hostname or ""
    if host in _ALLOWED_HOSTNAMES:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def require_local_target(url: str) -> str:
    """Pastikan target loopback; jika tidak, hentikan dengan jelas."""
    if not is_local_target(url):
        raise SecurityToolError(
            f"Target '{url}' ditolak. Toolkit hanya boleh menguji localhost/loopback."
        )
    return url


class RequestBudget:
    """Membatasi jumlah request agar pengujian tidak membebani server."""

    def __init__(self, limit: int = MAX_REQUESTS) -> None:
        self.limit = limit
        self.used = 0

    def spend(self) -> None:
        if self.used >= self.limit:
            raise SecurityToolError(f"Batas {self.limit} request terlampaui.")
        self.used += 1


def safe_get(session, url: str, budget: RequestBudget, **kwargs):
    """GET dengan timeout, tanpa auto-redirect, verifikasi TLS aktif."""
    if requests is None:
        raise SecurityToolError("Paket 'requests' belum terpasang (lihat requirements.txt).")
    require_local_target(url)
    budget.spend()
    kwargs.setdefault("timeout", TIMEOUT_SECONDS)
    kwargs.setdefault("allow_redirects", False)
    kwargs.setdefault("verify", True)
    return session.get(url, **kwargs)


def sanitize(text: str) -> str:
    """Hapus nilai sensitif dari teks sebelum dicatat/ditampilkan."""
    if not text:
        return text
    return _SECRET_PATTERN.sub(lambda m: m.group(1) + ": <redacted>", text)


def mask_value(value: str, keep: int = 6) -> str:
    """Tampilkan hanya prefiks nilai (untuk bukti ciphertext/hash)."""
    if value is None:
        return ""
    value = str(value)
    return value[:keep] + "..." if len(value) > keep else value


def write_report(path: str, data: dict) -> str:
    """Tulis laporan JSON ke folder reports (dikecualikan dari Git)."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    payload = {"generated_at": datetime.now(timezone.utc).isoformat(), **data}
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2, ensure_ascii=False)
    return path
