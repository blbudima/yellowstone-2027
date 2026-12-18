# Design

The page borrows from USGS topographic maps and road atlases: a forest-green shell like a park map's collar, cool paper ground, sienna for driving (the contour-line brown), water blue for links and the selected route.

## Tokens

| Role | Value |
| --- | --- |
| Shell (header, lock screen, pick badge) | `#24503a`, dark `#1b3e2c`, text on it `#eef3ea` / `#b9cdb9` |
| Ground / card | `#f2f4ef` / `#fbfcfa`, lines `#c7d0c2` and `#dce2d7` |
| Ink / secondary | `#1d2621` / `#47534b` |
| Driving | `#9c5a2c` (scale bars, last-day route) |
| Links, selection, day-one route | `#17639f` |
| Warnings / not confirmed | `#b42318` / `#7a5300` |
| Our pick tint | `#dbe9d1` |

Type: Barlow for text, Barlow Condensed (600) for headings, prices and the tabs. Tabular numbers everywhere.

## Signature

Airport driving is drawn as a map scale bar (alternating sienna and white segments, one per hour) on every plan, so the time cost reads at a glance next to the price. Hovering or opening a plan draws its first and last drives on the map.

## Layout

Desktop: map fills the left, the panel (max 680px) scrolls on the right with a green header and tabs (Plans, Flights, Car, Stays, Days, Rules and notes). Under 900px: the map sits on top at 38% of the screen with a Hide map button, and the panel scrolls below.
