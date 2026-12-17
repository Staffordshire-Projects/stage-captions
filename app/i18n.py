"""French and English for staff screens, the demo page and the server's own messages.

15 December 2026: "make the entire site completely bilingual including back end."
Guest phones, the QR sign and the privacy page were already bilingual (French first, then English,
before a language is chosen). Everything else now comes in the language each person chooses:

- The language is chosen with the "Français" / "English" link at the top of each page and kept in
  a cookie (odc_lang) for a year. Before anyone chooses, the browser's own language decides.
- Each page in app/static has a French twin, name.fr.html, with exactly the same structure.
  tests/test_i18n.py checks that the two stay in step.
- Scripts pick their words with T('English', 'Français').
- Messages made here on the server (errors, status lines, why captions stopped) are written in
  English in the code and put into French on their way out, with `say`. Add every new message
  to FR or PATTERNS below; tests/test_i18n.py has a list to keep it honest.
"""
import re

COOKIE = "odc_lang"
LANGS = ("fr", "en")


def lang_of(request):
    """'fr' or 'en': the person's choice, else their browser's first language that is either."""
    chosen = request.cookies.get(COOKIE, "")
    if chosen in LANGS:
        return chosen
    for part in request.headers.get("Accept-Language", "").split(","):
        tag = part.split(";")[0].strip().lower()
        if tag.startswith("fr"):
            return "fr"
        if tag.startswith("en"):
            return "en"
    return "en"


def say(request, text):
    """`text` (English) in this person's language."""
    return to_fr(text) if text and lang_of(request) == "fr" else text


def say_in(lang, text):
    return to_fr(text) if text and lang == "fr" else text


def fit_reason(text, limit=120):
    """A live link's closing reason can carry at most 123 bytes; cut at a whole character."""
    data = text.encode()[:limit]
    return data.decode("utf-8", "ignore").encode()


ROLE_FR = {"operator": "Régie des sous-titres", "manager": "Gestion des sous-titres", "admin": "Administration"}
ROLE_EN = {"operator": "Captions operator", "manager": "Captions manager", "admin": "Administrator"}


def span_fr(text):
    """'4 hours', '45 minutes', '90 seconds' in French."""
    n, unit = text.split(" ", 1)
    word = {"hour": "heure", "hours": "heures", "minute": "minute", "minutes": "minutes",
            "second": "seconde", "seconds": "secondes"}.get(unit, unit)
    return f"{n} {word}"


FR = {
    # sign-in and permissions
    "Please sign in.": "Veuillez vous connecter.",
    "Wrong origin.": "Demande refusée : elle ne vient pas de ce site.",
    "You can't change that password.": "Vous ne pouvez pas changer ce mot de passe.",
    "Choose a password that is different from the admin password.":
        "Choisissez un mot de passe différent de celui de l’administration.",
    # plays and caption tables
    "No production chosen.": "Aucune production choisie.",
    "No such production.": "Cette production n’existe pas.",
    "Give the production a name.": "Donnez un nom à la production.",
    "Captions are running for this production. Stop them first.":
        "Les sous-titres de cette production sont en marche. Arrêtez-les d’abord.",
    "No file.": "Aucun fichier.",
    "Please check the file again.": "Veuillez vérifier le fichier de nouveau.",
    "The file could not be read as text.": "Le fichier n’a pas pu être lu comme du texte.",
    "Human captioning is turned off in Settings.": "Le sous-titrage manuel est désactivé dans les Réglages.",
    "Choose a production with captions first.": "Choisissez d’abord une production qui a des sous-titres.",
    "Choose a play on the setup page first.": "Choisissez d’abord une pièce sur la page de préparation.",
    "No run for that play yet.": "Aucune séance pour cette pièce pour l’instant.",
    # translation model (Advanced settings)
    "Comparing models needs OPENROUTER_API_KEY in the server settings.":
        "Pour comparer les modèles, il faut OPENROUTER_API_KEY dans les réglages du serveur.",
    "Translation needs OPENROUTER_API_KEY in the server settings.":
        "La traduction a besoin d’OPENROUTER_API_KEY dans les réglages du serveur.",
    "Give up to 6 OpenRouter model names, separated by commas.":
        "Donnez jusqu’à 6 noms de modèles OpenRouter, séparés par des virgules.",
    "That doesn't look like an OpenRouter model name, such as google/gemini-3.5-flash-lite.":
        "Ce n’est pas un nom de modèle OpenRouter, comme google/gemini-3.5-flash-lite.",
    # sound link and listening
    "The speech service key is not set.": "La clé du service de reconnaissance vocale n’est pas réglée.",
    "Captions for this production are already running on another device.":
        "Les sous-titres de cette production sont déjà en marche sur un autre appareil.",
    "Replaced by a new connection.": "Remplacé par une nouvelle connexion.",
    "The listening service closed the connection.": "Le service d’écoute a fermé la connexion.",
    "The listening service is not answering. Still trying.":
        "Le service d’écoute ne répond pas. Nouvel essai en cours.",
    # public demo
    "This try has ended. Choose a scene again.": "Cet essai est terminé. Choisissez une scène à nouveau.",
    "That scene isn't available.": "Cette scène n’est pas disponible.",
    "Too many tries from this connection. Please wait an hour.":
        "Trop d’essais depuis cette connexion. Veuillez attendre une heure.",
    "The demo can't listen right now. Please try again later.":
        "La démo ne peut pas écouter pour le moment. Veuillez réessayer plus tard.",
    "Today's demo time is used up. Please come back tomorrow.":
        "Le temps de démo d’aujourd’hui est écoulé. Revenez demain.",
    "Other people are trying the demo right now. Please try again in a few minutes.":
        "D’autres personnes essaient la démo. Réessayez dans quelques minutes.",
}

# Messages with a part that changes. Each: (English pattern, function giving the French).
PATTERNS = [
    (re.compile(r"This needs the (operator|manager|admin) sign-in\."),
     lambda m: f"Il faut la connexion « {ROLE_FR[m[1]]} »."),
    (re.compile(r"Use at least (\d+) characters\."),
     lambda m: f"Utilisez au moins {m[1]} caractères."),
    (re.compile(r"Choose a password that is different from the (operator|manager) password\."),
     lambda m: f"Choisissez un mot de passe différent de celui de « {ROLE_FR[m[1]]} »."),
    (re.compile(r"This play's caption table has no (.+) column, so captions could not follow the actors\. "
                r"Upload a table with it first\."),
     lambda m: f"Le tableau de sous-titres de cette pièce n’a pas de colonne {m[1]} : les sous-titres ne "
               f"pourraient pas suivre les comédiens. Téléversez d’abord un tableau qui l’a."),
    (re.compile(r"The file could not be read: (.*)", re.S),
     lambda m: "Le fichier n’a pas pu être lu : " + to_fr(m[1])),
    (re.compile(r"Captions stopped after (\d+ \w+), the longest a run can last\. Press Start captions to begin again\."),
     lambda m: f"Sous-titres arrêtés après {span_fr(m[1])}, la durée maximale. Appuyez sur Démarrer pour recommencer."),
    (re.compile(r"Captions stopped: nothing heard for (\d+ \w+)\. Press Start captions to begin again\."),
     lambda m: f"Sous-titres arrêtés : rien entendu pendant {span_fr(m[1])}. Appuyez sur Démarrer pour recommencer."),
    (re.compile(r"OpenRouter refused the request \((\d+)\): check the key and credit\."),
     lambda m: f"OpenRouter a refusé la demande ({m[1]}) : vérifiez la clé et le crédit."),
]


def to_fr(text):
    """The French for one of the server's English messages. Unknown text (such as a technical error
    from another service) is left as it is."""
    if text in FR:
        return FR[text]
    for pattern, make in PATTERNS:
        m = pattern.fullmatch(text)
        if m:
            return make(m)
    return text
