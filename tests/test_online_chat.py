"""Checks on backend/chat.js, the chat of the site. Its data comes from python -m quran_tutor.export_chat"""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from quran_tutor.db import DB_PATH

BACKEND = Path(__file__).parents[1] / "backend"

if not DB_PATH.exists() or not (BACKEND / "chat.sql").exists():
    pytest.skip("chat data not built", allow_module_level=True)

from quran_tutor import export_chat


def test_both_chats_follow_the_same_instructions():
    assert (BACKEND / "shared.js").read_text("utf-8") == export_chat.shared()


@pytest.mark.skipif(not shutil.which("node"), reason="Node.js is not installed")
def test_the_online_chat():
    here = Path(__file__).parent
    done = subprocess.run(
        ["node", here / "chat_check.mjs", BACKEND, here.parent / "evals"], capture_output=True, text=True, timeout=120
    )
    assert done.returncode == 0, done.stderr[-3000:]
    scores = json.loads(done.stdout.removeprefix("ok "))
    assert scores["quran"] >= 18 and scores["hadith"] >= 14, scores
