# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: static HTML, CSS and plain JavaScript, built by a small Node script into one password-locked page and served from GitHub Pages. Chosen to match the owner's other locked sites, which use the same host and a build-then-lock flow.

## Users

- **The planner.** Runs the research and refreshes the numbers. Opens the site on a laptop to compare plans and on a phone to share it.
- **The rest of the group.** Friends who get the link and the password. They want to see, in a minute, which plan we're leaning toward, what it costs them, which flight to buy and where we sleep each night. (Inferred from the request; confirm.)

## Product Purpose

A password-locked page for a group trip to Yellowstone and Grand Teton. A map on one side; on the other, every way of getting there and back (each arrival and departure airport, and each home airport), ranked by cost per person, airport driving and the last-day start time, plus the booked stays, the car options, a rough day plan and links to book. Success: anyone in the group can say which plan is the pick and what they owe without asking.

## Positioning

Unlike a fare search or a shared spreadsheet, every option is priced for this exact group, with the group's own rules (nonstop only, shared car, booked lodging, one checked bag), and it ranks whole trips, not single fares.

## Operating Context

- The research lives in a private doc and price sheet. A refresh job re-checks prices, updates the encrypted data file and rebuilds this page. Design changes must keep that working (see README.md and CLAUDE.md).
- Opened on phones and laptops about equally. (Inferred.)
- Map tiles (Esri) and photos (Wikimedia Commons) load from public services at view time. Everything trip-specific is encrypted.

## Capabilities and Constraints

- Map with pins for airports, the three stays, sights, hikes and stops, and each plan's first and last drives.
- Ranked plans with filters for each traveler group's home airports, a per-person cost view, and sorting by group total, one person's cost, driving and last-day start.
- Never shows confirmation numbers, payment details, loyalty miles, email addresses or phone numbers.
- The page can't be read without the password: it's encrypted (AES-256-GCM, Argon2id key), not hidden by a script. The repo is public, so no plaintext trip data, names or dates go in tracked files outside the encrypted ones.

## Brand Commitments

- Plain-language copy, written like the planner talking to friends (first names, "we", contractions). No marketing tone.

## Evidence on Hand

- All prices, times and drive times come from the encrypted data file, which records when they were checked.
- Photos are public Wikimedia Commons images, credited with a link. No invented reviews or ratings.

## Product Principles

1. Whole-trip cost per person beats single-fare thinking.
2. Every price says when it was checked.
3. Private by default: nothing readable without the password.
4. The refresh job must keep working: content comes from one data file.
5. Works in the hand as well as on a big screen.
