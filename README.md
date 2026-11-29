# ReadEasy – Read Better. Listen Easier. Learn More.
A reading assistance website for students, visually impaired users, and anyone who finds long texts hard to read. Paste text, listen to it, customize the display, and get a basic simplified version.

## Features
Read Aloud (play/pause/resume/stop/restart, 6 speeds, voice picker), English/Filipino/Cebuano/Maranao text support, character and word counters, safe reading preview, text size controls, 5 reading modes, Focus Reading (Esc to exit), rule-based English Text Simplifier, copy and .txt download, sample passages, responsive layout, accessibility features.

## Technologies
HTML5, CSS3, vanilla JavaScript, Web Speech API (SpeechSynthesis), localStorage. No frameworks, database, login, or API keys.

## Files
`index.html` (structure) · `style.css` (design) · `script.js` (logic) · `README.md`

## Run
Open `index.html` directly, or use a local server (recommended): `python -m http.server 8000` then visit http://localhost:8000. Clipboard API needs HTTPS or localhost (a fallback is used otherwise).

## Testing checklist
Type text and watch counters; Clear; Load Sample in each language; Read Aloud, Pause, Resume, Stop, Restart; change speed/voice during playback (restarts); edit text while speaking (stops); font size, 5 themes, Focus mode; refresh to confirm theme/size/speed/language persist; Simplify English sample text; copy and download; paste `<script>alert(1)</script>` (shows as plain text); resize to ~320px and test the menu.

## SpeechSynthesis API
`window.speechSynthesis` and `SpeechSynthesisUtterance` read text using voices installed in the browser/OS. Voices load asynchronously, so the app listens for `voiceschanged`. Long text is split at sentence boundaries (~220 characters) and read chunk by chunk; a token counter prevents stale callbacks. Pause/Resume works at the browser level and may behave differently (or not at all) on some browsers, notably some Android versions.

## Language and voice limitations
Filipino and Cebuano voices are not available on many devices. If none is found, ReadEasy says so and uses a fallback voice, where pronunciation may be inaccurate. Auto-detect is a simple stop-word heuristic and can be wrong; always choose the language manually if needed.

## Basic simplification algorithm
English only: (1) replace words from a small dictionary using word boundaries, keeping capitalization; (2) split sentences over 22 words at ", and/but/so" or ";". Numbers, names, and dates are untouched. If nothing changes, it says so. Filipino and Cebuano are declined honestly. This is not equivalent to AI.

## Privacy
Only theme, font size, speed, and language are saved in localStorage. Text is never stored or sent anywhere.

## Adding AI simplification later
Create a backend endpoint (e.g. `POST /api/simplify`) that holds the API key in an environment variable, validates and rate-limits input, calls the AI provider, and returns `{text}`. In `runSimplify()` call that endpoint with `fetch`, falling back to the local rules on failure. Never put keys in frontend code.

## Maranao
Maranao can be selected manually. Text is shown and read with whatever voice the device offers (browsers rarely have a Maranao voice, so pronunciation may be inaccurate). Auto-detect does not identify Maranao, there is no built-in sample passage, and the simplifier does not support it.
