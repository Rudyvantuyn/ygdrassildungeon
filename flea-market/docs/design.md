# Flea Market (working title): design of the first prototype

A short, turn-based roguelite about running a stall at a flea market. Chosen after market research (December 2026):
roguelite scoring games (Balatro-like) do about twice as well as the Steam average, and "sorting things onto shelves"
is the newest cozy craze. This game puts the two together. Everything players see is in English.

## The loop
- **A day at the market.** Your **crate** holds a hand of items drawn from your **stock** (the bag of everything you
  own). You place items on your **shelf** (2 rows of 4 spots) and ring the bell: a **customer** buys the whole shelf.
- Each customer **wants something** (shown before you arrange): "Collector: old things sell for double",
  "Student: cheap things only", … Reading the customer and arranging the shelf is the puzzle.
- **Combos on the shelf:** two neighbours (side by side or above and below) that share a kind (kitchen, toy, old, …)
  each add +1 to the multiplier. A complete **set** anywhere on the shelf (tea set: teapot, teacup, saucer) doubles the
  sale.
- **Sale = (sum of prices) × multiplier.** Sold items leave your stock for the day and the crate refills.
- **Rummage:** a few times a day you may swap chosen crate items for new ones.
- **Rent.** At closing time the stallholder asks for rent; it rises every day. Can't pay: the run ends. What you earned
  above the rent is yours to spend.
- **Between days: the morning market.** Buy new items for your stock, or **stall upgrades** (permanent rules, e.g.
  "Fairy lights: shiny things +2 each", "A third shelf row").
- A run is **12 days**. Finishing earns a title; a high score per run to beat.

## Why it should hold players in the first five minutes
- The first customer comes in the first ten seconds, with no menu in between.
- One rule at a time: the first day only uses prices and neighbours; customers' wishes start on day 2, sets on day 3.

## Look and feel
- Items: real photos of flea-market things, run through the pixel filter (like Ygdrassil's places), one shared palette.
- Mascot: **a cartoon fly** (our own pixel drawing), the stallholder's helper who comments on sales.
- Works with mouse and finger, upright and sideways, in the browser first.

## The test (go / no-go)
- Two weeks on CrazyGames "Basic Launch" (no ads) and itch.io, plus our own counters.
- Go when: average play 10+ minutes, 10–15% back the next day, and at least half play past the first day.
