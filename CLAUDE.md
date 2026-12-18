# Notes for Claude

This repo is the password-locked trip site. Read README.md first: it covers the lock, the data file and the update steps.

- The repo is public. Never commit the password, an unlocked page, or a plaintext copy of the data. Keep opened data in /tmp and delete it after. Don't put traveler names, dates or places in tracked files outside the encrypted ones (code comments included).
- The password is in the project memory (the trip-website note), not here.
- At each trip refresh: open the data, update it to match the research doc and price sheet exactly (same prices, times, drive times and notes), set `asOf`/`asOfLabel`/`builtLabel`, move anything you couldn't re-check into `notChecked` with the date it was last seen, then run `tools/deploy.sh`. Text follows the project's writing-style rules (the owner's voice, plain English, no em dashes).
- Refreshes go straight to `main` with `tools/deploy.sh`, the same way the owner's other locked sites are updated. Design or code changes go on a branch with a pull request.
- After a deploy, open https://blbudima.github.io/yellowstone-2027/, unlock it, and check the totals match the doc, the map and pins load, the links work, and the page still shows only the lock screen without the password.
- Keep private details off the site even behind the password: booking confirmation or itinerary numbers, Capital One trip IDs, payment cards, miles or points, email addresses, phone numbers. `tools/validate.mjs` catches the common ones.
