# Botbooru Library for TauriTavern

Experimental third-party extension prototype.

## Features
- Username/password login through Botbooru `/auth/token`.
- Character search and latest/hot/random sorting.
- NSFW and NSFL preference toggles for authenticated accounts.
- Character preview and PNG card import through TauriTavern's character-card staging API.
- Tag Index: colour-to-category legend, tag search, and popular tags per category. Every number is the real total of bots with that tag (the same count you get after tapping it); a number that could not be fully verified is shown with a `+`.
- Mobile-friendly layout.

## Install
Use TauriTavern's third-party extension installer and enter this repository URL:
`https://github.com/Gino4573/Botbooru-Library-TauriTavern`

## Important
This is an experimental prototype and has not yet been verified against a live Botbooru account or every TauriTavern Stable build. Botbooru's third-party catalog endpoints are not documented as a stable public API and may change. The extension stores the returned access token in this WebView's localStorage; do not use on a shared device. Passwords are not stored. Never share your Botbooru password or access token in chat or in a GitHub issue.
