"""Uji kontrol akses (RBAC/ABAC/IDOR) terhadap API FMK.

Mensimulasikan Red Team: akses tanpa login, pelanggan membuka data orang lain,
pelanggan membuka fitur pemilik, dan admin bertindak di luar tugasnya.
Kata sandi uji TIDAK disimpan di berkas ini: diambil dari variabel lingkungan
FMK_TEST_PASSWORD atau ditanyakan secara interaktif.

Contoh: python security/access_control_test.py --target http://localhost:5000
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

import requests

from common import RequestBudget, require_local_target, write_report

ACCOUNTS = {
    "owner": "owner@fmk.id",
    "nadia": "nadia.sehati@email.com",
    "siti": "siti@fmk.id",
    "dewi": "dewi@fmk.id",
}


def get_password() -> str:
    """Ambil sandi uji dari env atau prompt; tidak pernah dari argumen/CLI."""
    pwd = os.environ.get("FMK_TEST_PASSWORD")
    if not pwd:
        pwd = getpass.getpass("Kata sandi akun uji demo: ")
    return pwd


def login(session, target, email, password, budget):
    budget.spend()
    r = session.post(f"{target}/api/auth/login", json={"identifier": email, "password": password},
                     timeout=5, verify=True, allow_redirects=False)
    return r.status_code, (r.json().get("access_token") if r.status_code == 200 else None)


def api(session, target, path, token, budget, method="GET", body=None):
    budget.spend()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    r = session.request(method, f"{target}/api{path}", headers=headers, json=body,
                        timeout=5, verify=True, allow_redirects=False)
    return r.status_code


def run(target: str, password: str) -> dict:
    require_local_target(target)
    budget = RequestBudget()
    checks = []

    def record(name, got, expected):
        checks.append({"uji": name, "status": got, "diharapkan": expected,
                       "hasil": "PASS" if got == expected else "PERIKSA"})

    with requests.Session() as s:
        record("Akses /api/orders tanpa login", api(s, target, "/orders", None, budget), 401)

        _, owner = login(s, target, ACCOUNTS["owner"], password, budget)
        _, nadia = login(s, target, ACCOUNTS["nadia"], password, budget)
        _, siti = login(s, target, ACCOUNTS["siti"], password, budget)
        _, dewi = login(s, target, ACCOUNTS["dewi"], password, budget)
        if not all([owner, nadia, siti, dewi]):
            raise SystemExit("Login akun uji gagal. Pastikan server menyala & sandi benar.")

        # IDOR: Nadia membuka pesanan yang bukan miliknya
        mine = requests.get(f"{target}/api/orders", headers={"Authorization": f"Bearer {nadia}"},
                            timeout=5).json()
        mine_ids = {o["id"] for o in mine}
        all_ids = {o["id"] for o in requests.get(
            f"{target}/api/orders", headers={"Authorization": f"Bearer {owner}"}, timeout=5).json()}
        other = next(iter(all_ids - mine_ids), None)
        if other is not None:
            record(f"IDOR: Nadia buka pesanan #{other}",
                   api(s, target, f"/orders/{other}", nadia, budget), 403)

        # RBAC: pelanggan ke endpoint pemilik
        for ep in ("/finance/dashboard", "/users", "/audit-logs"):
            record(f"RBAC: Nadia buka {ep}", api(s, target, ep, nadia, budget), 403)

        # ABAC: admin di luar tugas
        orders = requests.get(f"{target}/api/orders",
                              headers={"Authorization": f"Bearer {owner}"}, timeout=5).json()
        diproses = next((o for o in orders if o["status"] == "diproses"), None)
        if diproses:
            oid = diproses["id"]
            record("ABAC: admin pembayaran (Siti) majukan produksi",
                   api(s, target, f"/orders/{oid}/advance", siti, budget, "POST",
                       {"target": "finishing"}), 403)
            record("ABAC: admin produksi (Dewi) catat pembayaran",
                   api(s, target, f"/orders/{oid}/payments", dewi, budget, "POST",
                       {"amount": 1000, "type": "Cicilan"}), 403)

    passed = sum(1 for c in checks if c["hasil"] == "PASS")
    return {"target": target, "passed": passed, "total": len(checks), "checks": checks}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Uji kontrol akses FMK")
    parser.add_argument("--target", default="http://localhost:5000")
    parser.add_argument("--report", default="security/reports/access.json")
    args = parser.parse_args(argv)

    summary = run(args.target, get_password())
    for c in summary["checks"]:
        print(f"[{c['hasil']}] {c['uji']}  -> HTTP {c['status']} (diharapkan {c['diharapkan']})")
    print(f"Ringkasan: {summary['passed']}/{summary['total']} PASS")
    write_report(args.report, summary)
    return 0 if summary["passed"] == summary["total"] else 1


if __name__ == "__main__":
    sys.exit(main())
