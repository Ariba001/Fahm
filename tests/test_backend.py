"""Checks on backend/worker.js, which gives the site its verses."""

import shutil
import subprocess
from pathlib import Path

import pytest

from quran_tutor.db import DATA_DIR

BACKEND = Path(__file__).parents[1] / "backend"
RAW = DATA_DIR / "raw"

if not (RAW / "chapters.json").exists():
    pytest.skip("source files not downloaded", allow_module_level=True)


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_the_backend():
    script = Path(__file__).with_name("backend_check.mjs")
    done = subprocess.run(["node", script, BACKEND / "worker.js", RAW], capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr[-2000:]
    assert done.stdout.startswith("ok")


def test_no_secret_is_in_the_backend_files():
    settings = (BACKEND / "wrangler.toml").read_text("utf-8")
    assigned = [line for line in settings.splitlines() if line.startswith(("QF_CLIENT", "GROQ"))]
    assert assigned == []
