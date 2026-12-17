"""The site in French and English (15 December 2026: "make the entire site completely
bilingual including back end")."""
import re
from html.parser import HTMLParser
from pathlib import Path

import aiohttp

from app import i18n
from app.show import _span
from tests.test_server import FIX, client, sign_in  # noqa: F401  (client is a fixture)

STATIC = Path(__file__).parent.parent / "app" / "static"
TWINS = ["login", "setup", "captions", "passwords", "next", "help", "demo", "ai"]


class Shape(HTMLParser):
    """What scripts and forms rely on: ids, field names, scripts, links (other than the language link)."""
    def __init__(self):
        super().__init__()
        self.ids, self.names, self.scripts, self.links, self.lang = [], [], [], [], None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
        if "id" in a:
            self.ids.append(a["id"])
        if "name" in a and tag in ("input", "select", "textarea"):
            self.names.append(a["name"])
        if tag == "script":
            self.scripts.append(a.get("src"))
        if tag == "a" and not (a.get("href") or "").startswith("/lang/"):
            self.links.append(a.get("href"))


def shape(path):
    p = Shape()
    p.feed(path.read_text(encoding="utf-8"))
    return p


def test_every_staff_page_has_a_french_twin_with_the_same_shape():
    for name in TWINS:
        en, fr = shape(STATIC / f"{name}.html"), shape(STATIC / f"{name}.fr.html")
        assert (en.lang, fr.lang) == ("en", "fr"), name
        assert en.ids == fr.ids, name
        assert en.names == fr.names, name
        assert en.scripts == fr.scripts, name
        assert en.links == fr.links, name
        en_text, fr_text = (STATIC / f"{name}.html").read_text(), (STATIC / f"{name}.fr.html").read_text()
        assert 'href="/lang/fr?next=__HERE__"' in en_text and 'href="/lang/en?next=__HERE__"' in fr_text, name


def test_scripts_of_french_pages_have_french_words():
    """Each staff script chooses its words with T('English', 'Français')."""
    for name in ["login", "setup", "captions", "passwords", "next", "demo"]:
        text = (STATIC / f"{name}.js").read_text(encoding="utf-8")
        assert "const T = (en, fr) =>" in text, name
        assert text.count("T('") + text.count("T(`") >= 2, name


async def test_language_follows_the_browser_then_the_choice(client):
    r = await client.get("/login", headers={"Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8"})
    assert '<html lang="fr">' in await r.text()
    r = await client.get("/login", headers={"Accept-Language": "en-CA,en;q=0.9,fr;q=0.8"})
    assert '<html lang="en">' in await r.text()
    r = await client.get("/lang/fr?next=/help%3Fx%3D1", allow_redirects=False)
    assert r.status == 302 and r.headers["Location"] == "/help?x=1"
    assert "odc_lang=fr" in r.headers["Set-Cookie"]
    text = await (await client.get("/help", headers={"Accept-Language": "en"})).text()
    assert '<html lang="fr">' in text and "Aide : comment utiliser" in text
    assert 'href="/lang/en?next=/help"' in text          # comes back to the same page
    r = await client.get("/lang/en?next=//evil.example", allow_redirects=False)
    assert r.headers["Location"] == "/"
    assert (await client.get("/lang/de", allow_redirects=False)).status == 404


async def test_guest_pages_stay_bilingual_whatever_the_choice(client):
    """Phones and the sign show French and English before a language is chosen (19 November)."""
    client.session.cookie_jar.update_cookies({"odc_lang": "en"})
    text = await (await client.get("/guest")).text()
    assert "Choisissez la pièce" in text and "Choose the play" in text


async def test_staff_pages_in_french(client):
    await sign_in(client)
    client.session.cookie_jar.update_cookies({"odc_lang": "fr"})
    for path, words in [("/setup", "Démarrer les sous-titres"), ("/setup/captions", "Ajouter une production"),
                        ("/setup/passwords", "Mots de passe"), ("/next", "Avance manuelle de secours")]:
        text = await (await client.get(path)).text()
        assert '<html lang="fr">' in text and words in text, path
    # A copy with no theatre name says so in French on staff screens.
    await client.post("/api/settings", json={"theatre_name": ""})
    text = await (await client.get("/setup")).text()
    assert "Nom du théâtre manquant" in text and "Odyssey" not in text
    template = await client.get("/setup/template.csv")
    assert (await template.text()).startswith("personnage Français,Français,personnage English,English")


async def test_server_messages_in_french(client):
    await sign_in(client)
    client.session.cookie_jar.update_cookies({"odc_lang": "fr"})
    r = await client.post("/api/productions", json={"title": " "})
    assert r.status == 400 and await r.text() == "Donnez un nom à la production."
    p = await (await client.post("/api/productions", json={"title": "Test", "spoken": "fr"})).json()
    form = aiohttp.FormData()
    form.add_field("file", (FIX / "sample-english-only.csv").read_bytes(), filename="e.csv")
    check = await (await client.post(f"/api/productions/{p['id']}/check", data=form)).json()
    assert not check["ok"]
    assert any(x.startswith("Les comédiens parlent Français") for x in check["problems"])
    # Someone who chose English gets English.
    client.session.cookie_jar.update_cookies({"odc_lang": "en"})
    r = await client.post("/api/productions", json={"title": " "})
    assert await r.text() == "Give the production a name."


# Every message the server writes for people to read. A new message needs its French in app/i18n.py.
MESSAGES = [
    "Please sign in.", "This needs the manager sign-in.", "This needs the admin sign-in.", "Wrong origin.",
    "You can't change that password.", "Use at least 10 characters.",
    "Choose a password that is different from the admin password.",
    "Choose a password that is different from the operator password.",
    "No production chosen.", "No such production.", "Give the production a name.",
    "Captions are running for this production. Stop them first.", "No file.", "Please check the file again.",
    "The file could not be read: The file could not be read as text.",
    "Human captioning is turned off in Settings.", "Choose a production with captions first.",
    "Choose a play on the setup page first.", "No run for that play yet.",
    "Comparing models needs OPENROUTER_API_KEY in the server settings.",
    "Translation needs OPENROUTER_API_KEY in the server settings.",
    "Give up to 6 OpenRouter model names, separated by commas.",
    "That doesn't look like an OpenRouter model name, such as google/gemini-3.5-flash-lite.",
    "This play's caption table has no English column, so captions could not follow the actors. Upload a table with it first.",
    "The speech service key is not set.", "Captions for this production are already running on another device.",
    "Replaced by a new connection.", "The listening service closed the connection.",
    "The listening service is not answering. Still trying.",
    "OpenRouter refused the request (402): check the key and credit.",
    "This try has ended. Choose a scene again.", "That scene isn't available.",
    "Too many tries from this connection. Please wait an hour.",
    "The demo can't listen right now. Please try again later.",
    "Today's demo time is used up. Please come back tomorrow.",
    "Other people are trying the demo right now. Please try again in a few minutes.",
] + [f"Captions stopped after {_span(s)}, the longest a run can last. Press Start captions to begin again."
     for s in (4 * 3600, 3600, 15 * 60, 90)] + [
     f"Captions stopped: nothing heard for {_span(s)}. Press Start captions to begin again." for s in (45 * 60, 90)]


def test_every_server_message_has_french():
    for text in MESSAGES:
        fr = i18n.to_fr(text)
        assert fr != text and not re.search(r"\b(the|and|please|captions)\b", fr, re.I), text


def test_reasons_sent_over_a_live_link_fit_whole():
    """A live link's closing reason holds at most 123 bytes: the French must not be cut short."""
    for text in MESSAGES:
        for said in (text, i18n.to_fr(text)):
            if "stopped" in text or "demo" in text or "running" in text or "Replaced" in text:
                assert len(said.encode()) <= 120, said
    assert i18n.fit_reason("é" * 100).decode() == "é" * 60


def test_server_source_has_no_untranslated_messages():
    """Each text=... message in main.py is in the list above (so it has French)."""
    source = (STATIC.parent / "main.py").read_text(encoding="utf-8")
    found = re.findall(r'text="([^"{]+)"', source)
    for text in found:
        assert i18n.to_fr(text) != text, text


def test_french_pages_were_updated_with_the_english():
    """15 December: "Be sure that future edits in english version always cause french updates".
    Changed an English page? Make the same change in its .fr.html twin, then run
    python tools/french_sync.py (see that file)."""
    import json
    import sys
    sys.path.insert(0, str(STATIC.parent.parent / "tools"))
    from french_sync import RECORD, fingerprints
    recorded = json.loads(RECORD.read_text(encoding="utf-8"))
    for name, now in fingerprints().items():
        assert recorded.get(name) == now, (
            f"{name} changed since the pair was last checked. Make the same change in the other "
            f"language, check both for clarity, then run: python tools/french_sync.py")
