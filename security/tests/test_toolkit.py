"""Unit test untuk logika security toolkit FMK (tidak memerlukan server)."""
import os

import pytest

import common
import risk_register
from audit_analyzer import analyze

SAMPLE = os.path.join(os.path.dirname(__file__), "..", "samples", "audit-sample.csv")


# ---------- common.py ----------
@pytest.mark.parametrize("url", [
    "http://localhost:5000/api/health",
    "http://127.0.0.1:5173/",
    "https://[::1]/",
])
def test_target_lokal_diterima(url):
    assert common.is_local_target(url) is True


@pytest.mark.parametrize("url", [
    "http://evil.example.com/",
    "http://192.168.0.104:5173/",
    "ftp://localhost/",
    "bukan-url",
])
def test_target_nonlokal_ditolak(url):
    assert common.is_local_target(url) is False


def test_require_local_target_melempar():
    with pytest.raises(common.SecurityToolError):
        common.require_local_target("http://attacker.test/")


def test_request_budget_membatasi():
    budget = common.RequestBudget(limit=2)
    budget.spend()
    budget.spend()
    with pytest.raises(common.SecurityToolError):
        budget.spend()


def test_sanitize_menyembunyikan_token():
    teks = "Authorization: Bearer abc.def.ghi"
    assert "abc.def.ghi" not in common.sanitize(teks)
    assert "<redacted>" in common.sanitize(teks)


def test_mask_value_hanya_prefiks():
    assert common.mask_value("v1:abcdefghijklmnop") == "v1:abc..."
    assert common.mask_value("pendek") == "pendek"


# ---------- audit_analyzer.py ----------
def test_analyze_menghitung_outcome_dan_alert():
    hasil = analyze(SAMPLE)
    assert hasil["total"] >= 10
    assert set(hasil["outcome"]) <= {"success", "failure", "denied"}
    # Sampel sintetis sengaja memuat kegagalan berulang -> minimal satu alert.
    assert hasil["alert_berulang"] >= 1


# ---------- risk_register.py ----------
def test_level_risiko():
    assert risk_register.level(6) == "Tinggi"
    assert risk_register.level(3) == "Sedang"
    assert risk_register.level(1) == "Rendah"


def test_build_menurunkan_risiko_bila_ada_bukti(tmp_path):
    # tanpa bukti
    reg0 = risk_register.build(str(tmp_path))
    assert all(r["sisa"] <= r["awal"] for r in reg0)
    # dengan bukti access.json
    (tmp_path / "access.json").write_text("{}", encoding="utf-8")
    (tmp_path / "headers.json").write_text("{}", encoding="utf-8")
    reg1 = risk_register.build(str(tmp_path))
    pakai_bukti = [r for r in reg1 if r["ada_bukti"]]
    assert pakai_bukti and all(r["sisa"] < r["awal"] for r in pakai_bukti)
