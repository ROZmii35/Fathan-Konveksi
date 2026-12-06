"""Analisis berkas CSV Audit Trail FMK.

Menghitung jumlah per outcome dan mendeteksi aktivitas berulang yang
mencurigakan (mis. >=5 kegagalan/penolakan dalam 15 menit).
Contoh: python security/audit_analyzer.py security/samples/audit-sample.csv
"""
from __future__ import annotations

import csv
import sys
from collections import Counter, defaultdict
from datetime import datetime

WINDOW_MINUTES = 15
ALERT_THRESHOLD = 5


def _parse_time(value: str):
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S"):
        try:
            return datetime.strptime(value.strip()[:19], fmt)
        except ValueError:
            continue
    return None


def analyze(path: str) -> dict:
    rows = []
    with open(path, newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            rows.append({k.strip().lower(): (v or "").strip() for k, v in row.items()})

    outcomes = Counter(r.get("outcome", "") for r in rows)

    # Deteksi alert: outcome gagal/ditolak yang berulang dalam jendela waktu.
    suspicious = [r for r in rows if r.get("outcome") in ("failure", "denied")]
    times = sorted(t for r in suspicious if (t := _parse_time(r.get("time", ""))))
    alerts = 0
    for i in range(len(times)):
        window = [t for t in times[i:] if (t - times[i]).total_seconds() <= WINDOW_MINUTES * 60]
        if len(window) >= ALERT_THRESHOLD:
            alerts += 1
            break

    by_event = defaultdict(int)
    for r in rows:
        by_event[r.get("event", "")] += 1

    return {"total": len(rows), "outcome": dict(outcomes),
            "alert_berulang": alerts, "per_event": dict(by_event)}


def main(argv=None) -> int:
    argv = argv if argv is not None else sys.argv[1:]
    if not argv:
        print("Penggunaan: python security/audit_analyzer.py <berkas.csv>")
        return 2
    result = analyze(argv[0])
    print(f"Total record: {result['total']}")
    print(f"Outcome: {result['outcome']}")
    print(f"Alert berulang: {result['alert_berulang']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
