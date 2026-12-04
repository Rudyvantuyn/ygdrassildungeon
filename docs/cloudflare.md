# Verhuizing van de website naar Cloudflare Pages (voorbereid december 2026)

**Waarom:** Vercels gratis Hobby-plan is alleen voor "personal or non-commercial use" (Vercel Terms, sectie 4,
oktober 2026), en de Support-pagina verkoopt cosmetica. Cloudflare Pages host statische sites gratis; op de
documentatiepagina's staat geen verbod op commercieel gebruik. Lees vóór de overstap nog de algemene voorwaarden van
Cloudflare (Self-Serve Subscription Agreement) na.

**Wat al klaar is in de code**
- `vite.config.ts` leest het commitnummer ook uit `CF_PAGES_COMMIT_SHA`, anders zou de build als "dev" draaien en
  vielen tellers, crashmeldingen en bezoekers weg.
- `src/net/analytics.ts`: Vercel Web Analytics op Vercel, Cloudflare Web Analytics op Cloudflare zodra
  `CF_BEACON_TOKEN` in de build-instellingen van Pages staat.
- `public/_headers` doet wat `vercel.json` deed (cache voor `/assets` en `/art`). Cloudflare Pages laat `.html` van
  adressen vanzelf weg, zoals `cleanUrls`.

**Wat bij Vercel blijft:** het domein (gekocht via Vercel, DNS bij Vercel), de doorverwijzing van `ygdrassilgame.com`
naar `www`, en het oude adres `ygdrassil-dungeon.vercel.app` (dat stuurt bezoekers met hun save door). Daar wordt
niets verkocht.

**Stappen voor de eigenaar (één tegelijk)**
1. Cloudflare-account aanmaken (gratis).
2. Workers & Pages → Create → Pages → Connect to Git → repository `ygdrassildungeon`, branch `main`.
   Build command `npm run build`, output `dist`.
3. Na de eerste build: Web Analytics aanzetten voor de site, de token als omgevingsvariabele `CF_BEACON_TOKEN` in de
   Pages-instellingen zetten, en opnieuw bouwen.
4. Custom domain `www.ygdrassilgame.com` toevoegen in Pages; Cloudflare geeft een CNAME-doel (`<project>.pages.dev`).
5. In Vercel: DNS van `ygdrassilgame.com` → het record voor `www` veranderen in die CNAME; `www` uit het Vercel-project
   halen.
6. Controleren: site, /play, inloggen met Google, Support-pagina en de tellers.

**Bij de overstap ook doen:** `public/privacy.html` zegt nu dat Vercel Web Analytics de bezoekers telt; zet daar
Cloudflare Web Analytics neer zodra die aanstaat. De Wishlist- en Stripe-links blijven gelijk (zelfde domein).
