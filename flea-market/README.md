# Flea Market (working title)

A short, turn-based roguelite about running a stall at a flea market: arrange things on your shelf, read the
customer, ring the bell. Design: `docs/design.md`. Built inside the Ygdrassil repository for now; it moves to its own
repository once the prototype passes its test.

- Play locally: `cd flea-market && ../node_modules/.bin/vite` (uses the root's node_modules).
- Tests (rules, scoring, the computer player that tunes the rent): `../node_modules/.bin/vitest run --root .`
- Typecheck: `../node_modules/.bin/tsc -p .`
- Build: `../node_modules/.bin/vite build` (output in `dist/`).

Everything players see is in English. Art: the mascot fly is drawn pixel by pixel in `src/ui/fly.ts`; items get real
photos through the pixel filter later (prototype uses coloured kind bands). No AI-generated art.
