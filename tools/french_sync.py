"""Record that the French pages match the English ones.

15 December 2026: "Be sure that future edits in english version always cause french updates".
tests/test_i18n.py fails when an English page (app/static/name.html) has changed since its French
twin (name.fr.html) was last brought up to date, or the other way round. After making the same
change in the other language and checking both for clarity (see AGENTS.md), run:

    python tools/french_sync.py

It records both pages of each pair as they are now in app/static/french-sync.json. Only run it after
the two really say the same thing.
"""
import hashlib
import json
from pathlib import Path

STATIC = Path(__file__).parent.parent / "app" / "static"
RECORD = STATIC / "french-sync.json"


def fingerprints():
    """Both pages of each pair: a change may start in either language (17 December:
    "changes could come in french or english")."""
    pairs = [p for p in sorted(STATIC.glob("*.html"))
             if not p.name.endswith(".fr.html") and p.with_name(p.stem + ".fr.html").exists()]
    return {q.name: hashlib.sha256(q.read_bytes()).hexdigest()[:16]
            for p in pairs for q in (p, p.with_name(p.stem + ".fr.html"))}


if __name__ == "__main__":
    RECORD.write_text(json.dumps(fingerprints(), indent=1) + "\n", encoding="utf-8")
    print("Recorded:", ", ".join(fingerprints()))
