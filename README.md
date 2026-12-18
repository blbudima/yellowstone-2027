# Yellowstone 2027 trip site

A password-locked page for our group trip: a map on the left, and on the right every way to fly in and out ranked by cost, plus the stays, the car, a day plan and booking links.

Live at **https://blbudima.github.io/yellowstone-2027/** (GitHub Pages, from `main`).

## How the lock works

The repo is public, so everything about the trip is encrypted before it's committed.

- `index.html` is only a lock screen plus one encrypted blob. Typing the password runs **Argon2id** (64 MiB of memory, 3 passes) in the browser to turn it into a 256-bit key, and that key decrypts the blob with **AES-256-GCM**. Without the password there's nothing to bypass: the trip content isn't in the page in readable form.
- `data/trip.enc.json` is the trip data, encrypted the same way. It's the master copy the page is built from.
- The password is normalized first (lowercase, letters and digits only), so capitals and spaces don't matter.
- "Remember me" keeps the derived key in the browser's local storage. The **Lock** button forgets it.
- Quantum computers: nothing here uses public-key crypto, so Shor's algorithm has nothing to break, and AES-256 keeps about 128 bits of strength against Grover's search. The real weak point is that the password is short on purpose. Argon2id makes each guess cost about a third of a second and 64 MiB of memory, which slows offline guessing a lot but can't make a dictionary word unguessable. Nothing on the site is sensitive (no confirmation numbers, payment details or contact info), which is the other half of the protection.
- The salt and Argon2id settings are in `tools/site.json`. Changing them logs everyone out.

## Updating the site (each refresh)

You need the password in `YS_PASSWORD`. It isn't in this repo.

```
cd tools && npm install            # once
YS_PASSWORD=... node tools/data.mjs open > /tmp/trip.json   # unlock the data
# edit /tmp/trip.json with the new prices, times and notes
YS_PASSWORD=... tools/deploy.sh /tmp/trip.json              # seal, build, check, commit, push
rm /tmp/trip.json
```

`deploy.sh` validates the data (`tools/validate.mjs`), seals it back into `data/trip.enc.json`, builds `index.html`, checks that nothing readable leaked into the page, and pushes to `main`. Set `YS_NO_PUSH=1` to build without committing. To look at the unlocked page locally, add `--plain /tmp/preview.html` to `node tools/build.mjs` (it refuses to write inside the repo).

## The data file

One JSON object. The page computes every total, ranking and time from it, so a refresh only changes data.

| Key | What it holds |
| --- | --- |
| `asOf`, `asOfLabel`, `builtLabel` | When prices were checked, and when the page was rebuilt |
| `title`, `dates`, `outDate`/`homeDate` (with labels), `firstStop`, `intro`, `recommendation` | Header text, the intro, and the pick (`key` like `SLC-SLC`) with its reasons |
| `travelers`, `groups` | Who's going, which group each person flies with, who checks a bag, and each group's home airports |
| `airports` | Home airports, plus trip airports with map position, `toFirst` (drive to the first stay) and `fromBase` (last-day drive), each `{min, miles, via}` |
| `flights` | Every one-way fare seen: `date` (equal to `outDate` or `homeDate`), `from`, `to`, `airline`, `dep`/`arr` (24-hour `HH:MM`), `stops`, `fare`, `fareName`, `carryOn`, `fits` (`true` fits our time rules, `false` doesn't and needs a `why`, `null` not confirmed), optional `leaveBy` (when we'd leave the last stay for it), `note`, `flags` (red warnings), `link` |
| `cars` | Keyed by route (`IN-OUT`): the free-cancellation pick (`price`, `shuttleMin`, `mpg`, `flags`...), other sources, 7-seat and full-size lines, prepaid deals, links. `partial: true` keeps a plan out of the ranking |
| `combos` | Every arrival/departure pair to show. `connections: true` marks a plan that can only be done with 1-stops; it's shown for comparison and never ranked. Optional `gas` sets that plan's gas estimate in dollars, to match the research doc when it averages several states |
| `stays`, `lodgingTotal` | The booked stays (no confirmation numbers or payment details) and their total |
| `places`, `days`, `routes` | Map pins, the day plan, and the lines drawn on the map |
| `rules`, `costNotes`, `fareRules`, `roads`, `notChecked`, `sources` | The text on the Rules and notes tab |

How the page picks and ranks: for each plan and each traveler group, it takes the cheapest flight that `fits` from the home airports switched on (a fare with no carry-on gets a checked-bag fee added), falls back to a `null` (unconfirmed) one with a warning, and skips `false` ones. Totals are flights, plus the bag for whoever checks one, plus an even share of the stays and the car. The last-day start is the earliest `leaveBy` among the flights home, minus the car's shuttle time.

`validate.mjs` refuses data with things that must never be on the site, even behind the password (booking and itinerary numbers, email addresses, phone numbers, card names).

## Files

- `src/lock.html` the lock screen; `src/app.html`, `src/app.css`, `src/app.js` the page itself (no trip content in them).
- `tools/` build, seal, validate and deploy scripts; `vendor/` Leaflet 1.9.4 and hash-wasm's Argon2 (both MIT); `fonts/` Barlow and Barlow Condensed (OFL).
- `PRODUCT.md` and `DESIGN.md` describe the product and the look for future design work.
