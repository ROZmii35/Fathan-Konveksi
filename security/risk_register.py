"""Menyusun risk register FMK: menggabungkan ancaman STRIDE dengan status bukti.

Membaca laporan JSON hasil pengujian (jika ada) di security/reports, lalu
menilai tingkat risiko sisa per kategori STRIDE.
Contoh: python security/risk_register.py --reports security/reports
"""
from __future__ import annotations

import argparse
import json
import os
import sys

# Ancaman STRIDE pada aplikasi FMK beserta kontrol dan bukti yang menurunkannya.
RISKS = [
    {"id": "R-01", "stride": "Spoofing", "ancaman": "Pengambilalihan akun / token dipalsukan",
     "kontrol": "JWT bertandatangan, refresh rotation, lockout, OIDC PKCE",
     "bukti": "access.json", "awal": 6},
    {"id": "R-02", "stride": "Tampering", "ancaman": "Manipulasi data/parameter & SQL injection",
     "kontrol": "Validasi zod, query parameter Knex, AES-GCM",
     "bukti": "access.json", "awal": 6},
    {"id": "R-03", "stride": "Repudiation", "ancaman": "Penyangkalan aksi / log diubah",
     "kontrol": "Audit trail hash-chain HMAC", "bukti": None, "awal": 4},
    {"id": "R-04", "stride": "Information", "ancaman": "Kebocoran data pribadi",
     "kontrol": "Enkripsi AES-256-GCM, scrypt, masking kontak (ABAC)",
     "bukti": "access.json", "awal": 6},
    {"id": "R-05", "stride": "DoS", "ancaman": "Banjir request / brute force",
     "kontrol": "Rate limit, lockout, batas body & upload",
     "bukti": "headers.json", "awal": 4},
    {"id": "R-06", "stride": "Elevation", "ancaman": "Naik hak akses melebihi peran/tugas",
     "kontrol": "RBAC + ABAC deny-by-default, token_version",
     "bukti": "access.json", "awal": 6},
]


def _residual(awal: int, ada_bukti: bool) -> int:
    """Risiko sisa turun bila kontrol didukung bukti pengujian."""
    return max(1, awal - (3 if ada_bukti else 1))


def level(score: int) -> str:
    return "Tinggi" if score >= 6 else ("Sedang" if score >= 3 else "Rendah")


def build(reports_dir: str) -> list:
    out = []
    for r in RISKS:
        has = bool(r["bukti"]) and os.path.isfile(os.path.join(reports_dir, r["bukti"]))
        sisa = _residual(r["awal"], has)
        out.append({**r, "ada_bukti": has, "sisa": sisa,
                    "level_awal": level(r["awal"]), "level_sisa": level(sisa)})
    return out


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Risk register FMK")
    parser.add_argument("--reports", default="security/reports")
    args = parser.parse_args(argv)

    register = build(args.reports)
    print(f"{'ID':4} {'STRIDE':12} {'Awal':10} {'Sisa':10} Bukti")
    for r in register:
        print(f"{r['id']:4} {r['stride']:12} {r['level_awal']:10} {r['level_sisa']:10} "
              f"{'ada' if r['ada_bukti'] else 'belum'}")
    os.makedirs(args.reports, exist_ok=True)
    with open(os.path.join(args.reports, "risk-register.json"), "w", encoding="utf-8") as h:
        json.dump(register, h, indent=2, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
