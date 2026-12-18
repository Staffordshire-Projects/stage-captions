# Changes

## 0.2 — December 2026

- Every screen in French and English: staff pages, Help, the demo page and the server's
  messages. A Français / English link at the top of each page; the browser's language decides
  until someone chooses. Guest phones and the QR sign stay bilingual as before. A change in
  either language must be made in the other too; the tests check the pages.
- New page **How this application uses AI** (`/ai`), in French and English, linked from the privacy
  page, Help and the demo page.
- Public demo (`DEMO=1`): visitors choose a scene, share the video's sound and watch the
  captions live on the page and on their own phone, within daily limits.
- The setup page's menu item is now "Run captions".

## 0.1 (pilot) — December 2026

First public version.

- Live captions on guests' phones, following an uploaded script; never moving on a timer or
  a guess.
- One or more caption languages per play; guests choose a language and text size.
- Three sign-in roles: operator, manager and admin, each with its own password.
- Each copy of the app shows its own theatre name.
- Captions rest during intervals and start again by themselves when sound returns.
- Practice mode (`TRY_IT=1`) to try the app with no speech-service account.
- Speech services: Mistral (default), ElevenLabs.
