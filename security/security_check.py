"""Pemeriksaan security header pada respons aplikasi FMK (DAST ringan).

Menguji keberadaan header keamanan penting pada sebuah endpoint lokal.
Contoh: python security/security_check.py --target http://localhost:5000 --path /api/health
"""
from __future__ import annotations

import argparse
import sys

import requests

from common import RequestBudget, require_local_target, safe_get, write_report

# Header yang diperiksa beserta nilai yang diharapkan (None = cukup ada).
EXPECTED_HEADERS = {
    "content-security-policy": None,
    "x-content-type-options": "nosniff",
    "x-frame-options": None,
    "referrer-policy": None,
    "cross-origin-resource-policy": None,
    "cache-control": None,
}
# Header yang seharusnya TIDAK ada (membocorkan teknologi server).
FORBIDDEN_HEADERS = ("x-powered-by",)


def check_headers(target: str, path: str) -> dict:
    require_local_target(target)
    url = target.rstrip("/") + path
    budget = RequestBudget()
    results = []
    with requests.Session() as session:
        response = safe_get(session, url, budget)
    for name, expected in EXPECTED_HEADERS.items():
        value = response.headers.get(name)
        if value is None:
            results.append((name, "FAIL", "header tidak ada"))
        elif expected and expected.lower() not in value.lower():
            results.append((name, "WARN", f"ada tapi bukan '{expected}' (nilai: {value[:40]})"))
        else:
            results.append((name, "PASS", value[:60]))
    for name in FORBIDDEN_HEADERS:
        if response.headers.get(name):
            results.append((name, "FAIL", "header teknologi terekspos"))
        else:
            results.append((name, "PASS", "tidak terekspos (baik)"))
    passed = sum(1 for _, status, _ in results if status == "PASS")
    return {"url": url, "http_status": response.status_code, "passed": passed,
            "total": len(results), "results": results}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Pemeriksaan security header FMK")
    parser.add_argument("--target", default="http://localhost:5000")
    parser.add_argument("--path", default="/api/health")
    parser.add_argument("--report", default="security/reports/headers.json")
    args = parser.parse_args(argv)

    summary = check_headers(args.target, args.path)
    print(f"Target: {summary['url']}  (HTTP {summary['http_status']})")
    for name, status, detail in summary["results"]:
        print(f"[{status}] {name}: {detail}")
    print(f"Ringkasan: {summary['passed']}/{summary['total']} PASS")
    write_report(args.report, summary)
    # Keluar dengan kode != 0 jika ada FAIL (berguna untuk gate CI).
    return 0 if all(s != "FAIL" for _, s, _ in summary["results"]) else 1


if __name__ == "__main__":
    sys.exit(main())
