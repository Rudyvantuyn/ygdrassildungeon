# Ygdrassil Dungeon

Een first-person dungeon crawler met de gameplay van klassieke grid-crawlers (zoals Etrian Odyssey),
maar met een eigen wereld, eigen namen en eigen ontwerp. Gebouwd als webgame in TypeScript.
De gangen worden in code opgebouwd uit gefilterde foto-texturen; monsters en avonturiers zijn CC0-pixelart (Dungeon Crawl Stone Soup), plekken zijn gefilterde foto's en de icoontjes komen van game-icons.net. Alleen de portretten van de inwoners van Lindholm zijn nog AI-art (besluit van de eigenaar). Herkomst van alles staat in `art/SOURCES.md`.

Website en online spelen: **https://www.ygdrassilgame.com** (de game zelf op `/play`)

## Spelen

```bash
npm install
npm run dev        # open de URL die Vite toont (meestal http://localhost:5173)
```

### Besturing

| Toets | Verkennen | Menu's / gevecht |
|---|---|---|
| ↑ / W | stap vooruit | omhoog |
| ↓ / S | stap achteruit | omlaag |
| ← / A, → / D | draai links / rechts | doelwit wisselen |
| Q / E | zijstap links / rechts | |
| Enter / Spatie | iets openen wat voor je staat, zoals een kist (knop Act) | bevestigen (tijdens een ronde: versnellen) |
| Esc | menu (Party, Bag, Journal, Options) | terug |
| C / M / H | rugzak-menu / kaarteditor (tools 1–9, 0; N notitie) / hulp | |
| R / O | in gevechten: vorige ronde herhalen / automatisch vechten | |
| Vegen | op telefoon: omhoog/omlaag lopen, opzij draaien (knoppen ⇠ ⇢ opzij stappen, ↶ ↷ draaien) | |

De knoppen rechts op het scherm werken ook met muis of touch.

## Wat zit erin

### Lore die je vrijspeelt

- **Fragments**: tien korte stukjes verleden (een brief, een logboekpagina, een gekraste wegsteen), in een paar oude
  kisten en bij de eindbazen. Terug te lezen in de Journal; ingelogd ook op de World-pagina van de site.
- De site toont hoofdstuk II en III pas als je ze in je save bereikt hebt, en Hrodna en Eira pas na hun scène.
- Op My Wayfinder staat bij elke avonturier de bijnaam en een korte saga.

### Sagas en bijnamen

- Elk gevecht telt mee in de **saga** van elke avonturier: genadeklappen, voltreffers, zwaktes, genezen HP, opgeholpen
  vrienden, incasseerde klappen, vallen, nipte overwinningen, prowlers, eindbazen en Raven Runs.
- Genoeg van iets levert een **byname** op ("Bram Wolf-Feeder", "Wren the Kind", "Sela, Bane of the Blighted Elder").
  De eerste draagt een avonturier meteen; daarna kies je zelf (Party-menu of de Oath Hall, *Sagas*).
- Een bijnaam verandert niets in een gevecht; hij staat ook op My Wayfinder (en gaat mee op expedities).

### De Wyrdweave (dagelijks)

- Na de Blighted Elder opent bij de Rootdeep **de Wyrdweave**: elke dag (middernacht UTC) weven de Norns drie
  verdiepingen bij de **Well of Urd**, voor iedereen dezelfde, met je eigen groep. Eén poging per dag.
- Elke verdieping heeft een regel, steeds zwaarder: o.a. Nameless Dark (kaart alleen met de hand), Bloodless (niet
  genezen buiten gevechten), Echoes (dubbele groepen), Fading Light (twee vakjes zicht), The Hunt (een prowler).
- Na verdieping I en II: met je **Wyrd Threads** naar huis, of dieper. Wie valt verliest de helft. Max. 4 per dag;
  gevechten geven de helft aan XP en goud. Runestones en schimmen van andere spelers staan er ook.
- Hilde weeft threads tot **Wyrd gear** (30, dan 50, dan 80 threads): Norn-Spun Mantle, Urd's Weave, Skuld's Shroud,
  elk met een eigen gave. Threads zijn niet te verkopen; geweven stukken wissel je gratis tussen avonturiers.

### Hoofdstukken tekenen met trappen en shortcuts (mijlpaal 15)

- De **Drafting Table** (`?maker`) tekent nu hele hoofdstukken: tot vijf verdiepingen als tabbladen.
- **Genummerde trappen 1–9**: kies het nummer en *Leads to* (de andere verdieping); tik een vakje en de trap komt op
  precies hetzelfde vakje van beide verdiepingen (▼ omlaag, ▲ omhoog). Alle verdiepingen van een hoofdstuk zijn even
  groot. Zo kan een pad ook terug omhoog naar een ander deel van een eerdere verdieping lopen.
- **Wortelpoorten**: openen alleen vanaf één kant (het gouden pijltje) en blijven daarna voorgoed open: shortcuts
  voor een volgende run. Met een eigen geschilderde poort en tekentje, en een tip van Torvald.
- Controles over het hele hoofdstuk (alles bereikbaar, elke trap twee kanten, de eindbaas op de laatste verdieping,
  een weg om prowlers heen), proefspelen van het hele hoofdstuk en een deelcode per hoofdstuk (`YGC1.`).
- Hoofdstuk I en II blijven zoals ze zijn; dit is voor hoofdstuk III en verder.

### Klaar voor spelers (mijlpaal 14)

- **Snellere gevechten**: *Repeat* (R) doet de vorige ronde opnieuw, *Auto* (O) laat de party zelf vechten tot je
  stopt (Esc of tikken). Gevechtssnelheid Normal / Fast / Fastest.
- **Settings** (menu → Options): volume met schuifbalken, gevechtssnelheid, tekstsnelheid en tips. Er is bewust
  geen moeilijkheidsinstelling: iedereen speelt met dezelfde regels, wat eerlijk is voor expedities.
- **Feedback** (menu → Options, of titelscherm): spelers sturen bugs en ideeën rechtstreeks naar de tabel `reports` in Supabase
  (alleen te lezen door de eigenaar op `/inbox.html`). Crashes worden automatisch gemeld vanaf de live site.
- **Mobiel**: op kleine schermen schakelt de game over naar een eigen telefoonindeling (960×440 in plaats van een
  verkleinde 1280×720): grote beweegknoppen, partykaarten onderaan, gevechtsmenu over de hele zijkolom, dialogen die
  scrollen. Veeg over het beeld om te lopen en te draaien; volledig scherm bij de eerste tik.
- Na hoofdstuk II: een afgesloten trap en "To be continued".
- **Hoofdstukken in één keer**: een afdaling begint altijd bij de eerste verdieping van een hoofdstuk. Het volgende
  hoofdstuk gaat pas open als de eindbaas van het vorige verslagen is. Geldt ook voor expedities.
- **De stad als kaarten**: elke plek in Lindholm is een grote geschilderde kaart om op te tikken.
- **Feedback-inbox** (`/inbox.html`): alleen voor de eigenaar; lezen, filteren en verwijderen.
- **Privacy & Terms** (`/privacy.html`, ook via titelscherm en menu → Options). Lettertypen zitten nu in de game zelf.

### Het grote verhaal (mijlpaal 13)

- Het verhaal van Thijs zit erin (zie `docs/verhaal.md`): Ginnungagap, Ymir, de goden die hem doodden en Midgard uit
  zijn lichaam bouwden, de andere werelden die Midgard aanvallen, en het **Pact of the Gap**: vind een weg naar Asgard
  en Midgard wordt gespaard. De groep zijn de **Wayfinders** van dat pact.
- De Rootdeep is de weg omlaag door Ymirs lichaam: hoofdstuk I zijn haar en vlees (bos), hoofdstuk II zijn bloed (zee).
- Twee nieuwe personages met eigen portret: **Hrodna**, gezant van de Frost Court (de andere werelden), en **Eira the
  Wanderer**, een zwerfster met een lantaarn die meer weet dan ze zegt.
- **Keuzes**: op drie momenten kies je wie iets krijgt (Hrodna, Eira, of Midgard zelf). Dat wordt onthouden en telt
  op richting de drie wegen (Asgard, de werelden, of een derde weg); latere scènes reageren erop.
- Verhaalscènes bij elke verdieping, geheimen die langzaam loskomen (Hallvards vloot, de gouden runen, "de vrouw met
  de lantaarn"), en de spelregels verklaard (Oath Tokens zijn botsplinters van Ymir, prowlers aten van zijn lichaam).
- **Chronicle** (menu → Journal): lees elke gezien scène terug, met je keuzes.
- Vier nieuwe opdrachten van Hrodna en Eira.

### Je eigen groep, grinden en tutorials (mijlpaal 12)

- **Nieuw spel = je groep oprichten**: Brynja van de Oath Hall begeleidt je bij het kiezen van klasse, naam en rij,
  met uitleg. De eerste vijf eden zijn gratis.
- Daarna kost elke nieuwe avonturier **goud (300, 600, 1200, …)** én een **Oath Token**. Die vind je bij bazen en
  prowlers (alleen de eerste keer; niet op expedities) en in een paar kisten.
- **Grindy**: vijanden geven 70% van hun XP en 75% van hun goud. Doorstomen lukt niet meer; rustig trainen wel.
- **Tutorials**: korte uitleg van de inwoners de eerste keer dat je iets tegenkomt (stad, eerste stap, kaart, gevecht,
  groei, skillpunten, kisten, bronnen, verzamelen, statuseffecten, versterkingen, gevallen vrienden, prowlers,
  bazen, herberg, winkel, eden, prikbord, Hornstone). Alles terug te lezen in het **Guidebook** (menu → Journal),
  en tips kunnen uit.
- `docs/verhaal-briefing.md`: briefing voor de schrijver van het overkoepelende verhaal.

### Nieuwe klassen (mijlpaal 11)

- **Skald** (achterste rij): liederen die aanval, verdediging of magie van de hele groep verhogen, een licht
  genezend lied en een lied dat vijanden verzwakt. Een echte steunklasse.
- **Berserker** (voorste rij): de hoogste aanval, weinig verdediging. Raakt alle vijanden, betaalt HP voor
  vernietigende slagen (Blood Price) en kan in Frenzy gaan (veel meer aanval, minder verdediging).
- **Seeress** (achterste rij): vervloekingen die verdediging, aanval en magie van vijanden verlagen, vergif en
  verlamming, plus een ijsschicht.
- **Wolfkin** (voorste rij): een snelle jager die samen met een wolf vecht: dubbele aanvallen, de wolf beschermt een
  bondgenoot, en een huil die alle vijanden kwetsbaar maakt.
- Nieuw in gevechten: **versterkingen en verzwakkingen** voor een paar beurten (te zien als ATK▲, DEF▼ op de kaarten
  en onder vijanden). +20% aanval betekent 20% meer schade; −20% verdediging bij een vijand 20% meer schade op hem.
- De nieuwe klassen dragen bestaande uitrusting (zwaarden en bijlen, maliën, roben) en hebben geschilderde portretten.

### Verzamelen (mijlpaal 10)

- Vier **verzamelskills** in elke skillboom: **Forage** (planten), **Mine** (erts), **Fell** (hout) en **Fish** (vis).
- Elke verdieping heeft **verzamelplekken** (geschilderde plek met een medaillon erboven). Ga erop staan en kies *Act*; wie in de groep
  de hoogste rank heeft, verzamelt. Twee pogingen per plek per bezoek; in de stad herstellen de plekken.
- Hogere rank: meer vondsten (2 vanaf rank 4, 3 vanaf rank 8) en meer kans op zeldzame. Dieper in een hoofdstuk ligt
  zeldzamer spul. Het lawaai lokt soms monsters (10%).
- Vondsten zijn materialen voor de winkel. Werkt ook op expedities (de server beslist). In de Drafting Table te tekenen
  als `P` (forage), `O` (mine), `W` (fell) en `F` (fish).

### Skillpunten (mijlpaal 9)

- Elk level geeft een **skillpunt** (3 op level 1). Punten gaan in de **skillboom** van de klasse; elke skill heeft
  rank 1 t/m 10. Hogere ranks: meer kracht of genezing, grotere kans op statuseffecten, langere effecten, iets meer SP.
- Sommige skills vragen een level en een andere skill op een bepaalde rank. **Passieve skills** (◇) verhogen een stat.
- Punten verdelen in de Oath Hall (**Skills**) of overal via menu → Party → **Skill tree**. In de Oath Hall kun je
  tegen betaling alles **afleren** en opnieuw verdelen. Kaarten met ongebruikte punten tonen een ✦.
- Oude saves en de computerspeler gebruiken een aanbevolen build (`src/core/skilltree.ts`).

### De Drafting Table (mijlpaal 8)

- Een **makersgereedschap**, geen spelersfunctie: de knop **Drafting Table** staat alleen op het titelscherm van een
  apparaat dat de game één keer opende met `?maker` achter het adres (`?maker=off` verbergt hem weer).
  Een tekenscherm om zelf verdiepingen te maken (ook met touch).
- Gereedschap: muur, gang, start, trap omlaag, kist, bron, baas en prowler-routes. Kies grootte (8–30 vakjes),
  uiterlijk (de zes geschilderde texturen), welke monsters er wonen (die van een bestaande verdieping) en de baas.
- Het scherm controleert de regels van de Rootdeep zelf: alles bereikbaar, een doel (trap en/of baas), en altijd een
  weg om elke prowler heen.
- **Test play** speelt de verdieping meteen, met een groep op een zelfgekozen level; er wordt niets opgeslagen.
- Ontwerpen blijven bewaard (concept + "My floors") en zijn te delen als **code** (`YGF1.…`). Zo'n code zet je om met
  `node scripts/floor-code.mjs <code>` om de verdieping aan het spel toe te voegen.

### Hoofdstukken (mijlpaal 7)

- De Rootdeep is verdeeld in **hoofdstukken van vijf verdiepingen**, elk met een eigen thema, eigen monsters en een
  baas op de laatste verdieping (`src/core/data/chapters.ts`).
- **Hoofdstuk I, The Greenwood Roots** (verdieping 1–5): bos, ijs en gloed, eindigt met **The Rootgnawer**. Achter
  zijn hol gaat nu een trap verder naar beneden.
- **Hoofdstuk II, The Drowned Roots** (verdieping 6–10): een zee onder de wereld. 15 nieuwe monsters, de prowlers
  Skerryjaw, Brine Draugr en Tidecoil, de tussenbaas **The Drowned Jarl** (verdieping 8) en de eindbaas
  **The Hafgufa** (verdieping 10). Gemaakt voor een groep rond level 18–30; het maximumlevel is nu 40.
- **Hoofdstuk III, The Marrowdeep** (verdieping 11–15): Ymirs botten, het eerste getekende hoofdstuk (genummerde trappen, wortelpoorten als shortcut naar de trap, trappen terug omhoog naar afgesloten hoekjes met een kist). 7 nieuwe monsters, de prowlers
  Bergrisi en Ossuary Hound, de tussenbaas **The Ribwarden** en de eindbaas **Hrungnir, the Stone-Hearted**, eigen
  texturen, uitrusting, verzamelvondsten, opdrachten en verhaal (met keuze 4). Gemaakt voor een groep rond level 37–46;
  het maximumlevel is nu 60. Het ontwerp staat ook als voorbeeld in de Drafting Table (`src/core/data/marrowdeep-draft.ts`).
- Nieuw: uitrusting in drie niveaus plus speciale uitrusting, de **Tide Draught** (200 HP), een skill per klasse
  (Rampart Crash, Gale Piercer, Wellspring, Thunderhead), acht quests, verhaalscènes en vijf muziekthema's.
- Oude saves krijgen de nieuwe verdiepingen er vanzelf bij.

### Geschilderde wereld (mijlpaal 6)

_Sindsdien vervangen: de AI-art hieronder is in november 2026 vervangen door foto's, CC0-pixelart en game-icons (zie de
kunstrichting in `CLAUDE.md`). Deze paragraaf beschrijft hoe het toen was._

- **Lindholm** is geschilderd: het stadsbeeld toont de plek die je in het menu kiest (herberg, Oath Hall, winkel,
  prikbord, Rootdeep, Hornstone), met een zachte overgang. Het titelscherm heeft eigen art.
- **De Rootdeep** is geschilderd: muren, vloeren en plafonds hebben geschilderde texturen per thema (bos, winterbos,
  brandende wortels), met mist in de diepte en het licht van je fakkels. Thema per verdieping: `palette.textures` in
  `src/core/data/floors.ts`; texturen maak je naadloos met `scripts/make-tiles.py`.
- **Personages** hebben portretten: Gerd, Brynja, Hilde en Ketil staan bij hun venster; opdrachtgevers bij hun
  opdracht; Sigrid in de verhaalscènes. Je eigen avonturiers krijgen een geschilderd portret per klasse (twee
  varianten, gekozen op naam).

- Alle 21 vijanden, prowlers en eindbazen zijn nu geschilderde AI-illustraties in één stijl (in plaats van getekende
  vormen). Ze ademen licht, en de prowlers in de gangen gebruiken hun silhouet.
- Herkomst en prompts staan in `art/SOURCES.md`; `scripts/process-art.py` knipt de achtergrond weg en maakt er
  WebP-sprites van (`public/art/monsters/`). Zolang een plaatje laadt, tekent het spel de oude vorm.

### Samen spelen (mijlpaal 5)

- **Hornstone** (in Lindholm): log in met e-mail of als gast, en ga met andere spelers op **expeditie**. Elke speler
  neemt één eigen avonturier mee; samen vormen jullie een party van maximaal 4. De host leidt in de gangen, in
  gevechten kiest iedereen het commando voor de eigen avonturier (40 seconden, daarna handelt die zelf).
- **Sound the Horn** start een expeditie met een code van vier letters; **Answer a Horn** of **Join by code** om mee
  te doen. De host kan lege plekken opvullen met eigen avonturiers.
- Na afloop brengt iedereen zijn deel mee naar huis: XP en levels, een gelijk deel van het goud en de materialen.
  Valt de party, dan blijft de XP maar is de buit weg. Wie tussentijds vertrekt, haalt zijn deel later op bij de Hornstone.
- **Cloud-save**: zet je spel online (Account in de Hornstone) en speel verder op een ander apparaat.
- De server (Supabase Edge Function, `server/expedition.ts`) draait dezelfde spelregels (`src/core/expedition.ts`)
  en beslist alles; spelers kunnen alleen acties sturen. Avonturiers worden gecontroleerd bij het meedoen.

### Verhaal, quests en materialen (mijlpaal 4)

- **Verhaal**: Sigrid, de hoedster van Lindholm, vertelt waarom de Grote Boom ziek is. Scènes bij de start, bij je eerste
  afdaling, na de Blighted Elder, op Wyrmroot V en na de Rootgnawer, met een epiloog en een aftiteling.
- **Notice Board**: twaalf opdrachten van de inwoners (vijanden verslaan, materialen brengen, dieper gaan, bazen verslaan).
  Nieuwe opdrachten verschijnen naarmate je dieper komt.
- **Materialen**: elke vijand laat onderdelen achter. Verkoop ze in de winkel; wie genoeg van één soort verkoopt,
  ontgrendelt speciale uitrusting (★ in de winkel).
- **Statuseffecten**: gif (schade per ronde), slaap (beurt overslaan, wakker bij een treffer) en verlamming (kans om een
  beurt te missen). Genezen met de Mender-skill Cleanse of het item Clearwater. Eindbazen slapen nooit.
- **Portretten**: elke avonturier krijgt een eigen getekend gezicht, afhankelijk van naam en klasse.
- **Help-scherm** (H, of How to Play op het titelscherm).

### De stad Lindholm (mijlpaal 2)

- **Oath Hall**: meld nieuwe avonturiers aan (eigen naam, klasse naar keuze) en stel je party samen: maximaal 5 leden (hoogstens 3 per rij),
  volgorde en rij (voor/achter) kies je zelf, en tot 12 avonturiers in totaal. Reserveleden krijgen geen XP.
- **Herberg**: uitrusten voor goud. Herstelt HP en SP, wekt gevallen leden weer tot leven en slaat op.
- **Winkel**: items (Sap Tonic, Spirit Dew, Homing Feather) en **uitrusting** per klasse.
  Nieuwe wapens en harnassen verschijnen zodra je een diepere verdieping hebt bereikt; je oude stuk ruil je in voor de halve prijs.
- **Rootdeep**: daal af in de dungeon, aan het begin van een hoofdstuk dat je al hebt geopend.
- Terug naar de stad via de **trap omhoog** op de eerste verdieping, of overal met een **Homing Feather** (rugzak-menu).
  Bronnen vullen zich weer bij als je in de stad bent geweest.

### De dungeon (mijlpaal 1)

- **Verkennen** op een grid in first-person.
- **Zelf de kaart tekenen** (toets M of de knop Map): vloer, muren, gum, symbolen (trap omlaag/omhoog, kist, bron,
  gevaar) en notities met tekst per vakje. Tekenen met muis, touch (slepen) of toetsenbord.
  Drie kaartmodi: *Assisted* (standaard: je stappen worden ingekleurd, de rest teken je), *Manual* en *Auto*.
- **Willekeurige gevechten**: de "Danger"-bol kleurt van blauw via geel naar rood naarmate het volgende gevecht dichterbij komt.
- **Beurtgevechten** met een party van 5 (hoogstens 3 per rij): aanvallen, skills (kosten SP), verdedigen, items, vluchten.
  Voorste en achterste rij, zwaktes en resistenties (vuur/vorst/storm), kritieke treffers, Challenge en Iron Formation.
- **Ervaring en levels**: elk level een skillpunt voor de skillboom van je klasse.
- **Opwekken in de dungeon**: met Kindling Moss (winkel) of de Mender-skill Rekindle (level 6).
- **Prowlers** (vanaf verdieping 5): sterke monsters die je ziet in de gang en op de
  kaart (oranje oog-medaillon). Ze zetten één stap per stap die jij zet. Patrouilleurs lopen een vaste route, jagers komen op je af als je
  te dichtbij komt (rood). Je moet ze ontwijken of eerst trainen: pas rond level 10 heb je een kleine kans.
  Vluchten lukt in 30% van de gevallen; daarna is de Prowler een paar stappen verdoofd.
  Verslagen Prowlers komen terug als je in de stad bent geweest.
- **5 verdiepingen** met kisten (je loopt er niet doorheen: ga ervoor staan en open ze met Act) en per verdieping een genezende
  bron (eenmalig, slaat ook op). Op verdieping 3 bewaakt **The Blighted Elder** de trap naar beneden; op verdieping 5 wacht de
  laatste baas, **The Rootgnawer**.
- **Opslaan** in de browser: in de stad (herberg of menu), en automatisch bij elke trap en bij de bron.
  In de dungeon kun je niet zomaar opslaan. Valt de hele party, dan brengen de wortels haar terug naar Lindholm,
  maar de helft van wat je in die afdaling vond (goud, items, materialen) blijft achter; wat je bij vertrek had, uitrusting en Oath Tokens houd je.

### Geluid en muziek (mijlpaal 3)

- Alle muziek en geluidseffecten worden in code gemaakt (Web Audio), er zijn geen geluidsbestanden.
- Elke situatie heeft een eigen, procedureel gecomponeerd muziekthema: titel, stad, elke verdieping, gevecht,
  Prowler-gevecht en eindbaas. Thema's vloeien in elkaar over.
- Effecten voor lopen, draaien, muren, menu's, kisten, trappen, bronnen, treffers per element, genezen, opwekken,
  overwinning, nederlaag en level-up.
- Volume voor muziek en effecten apart: menu → Options → **Settings**, met schuifbalken.

## Plannen voor later

- **Een echte website** rond de game (alleen tekst en screenshots): home met een Play-knop, "wie ben ik", devlog/nieuws,
  een Buy Me a Coffee- of Ko-fi-knop, roadmap, contact en de bestaande privacypagina. Met een eigen domeinnaam; de game
  komt dan op bijvoorbeeld `/play`. Let op: zodra er geld binnenkomt (ook donaties) is Vercel Pro nodig.

## Woordenlijst

Alle namen in het spel zijn eigen verzinsels. Nieuwe namen voeg je toe in `src/core/data/` en hier.
Gebruik nooit namen of termen uit Etrian Odyssey of andere games (zie `CLAUDE.md`).

| Onderwerp | Namen |
|---|---|
| Wereld | De stad **Lindholm**, de dungeon **de Rootdeep** onder **de Grote Boom** (Great Tree) |
| Hoofdstukken | I: The Greenwood Roots, II: The Drowned Roots, III: The Marrowdeep, IV: The Dreaming Skull (verdieping 16–20), V: Ginnungagap (verdieping 21–25), VI: Hvergelmir (verdieping 26–30) |
| Mythologie | Ymir, Midgard, Asgard, Niflheim, Muspelheim, Jotunheim, Ginnungagap, Heimdall (Noorse mythe, vrij te gebruiken) |
| Verhaal | **Pact of the Gap** (het pact met de andere werelden), **Wayfinders** (de gezworen avonturiers), **Frost Court** (de werelden die het pact tekenden), ward (een slot van de goden op de weg naar Asgard), Chronicle (verhaal teruglezen), Hallvard (jarl van het eerste pact), Hall of Echoes (verslagen eindbazen opnieuw bevechten als echo), Dream Embers (wat een echo kost), memory shards (stukjes herinnering, goud gloeiend), First Oath … Fifth Oath (rangen van een avonturier, gekocht met Oath Tokens), Sigrid's maps (Sigrid koopt kaarten van bijna volledig gelopen verdiepingen), Brynja's advice (de regel met de volgende stap in de stad) |
| Tekenscherm | The Drafting Table; thema's Greenwood, Frostwood, Emberroot, Tidewater, Coral, Abyss |
| Verdiepingen | Mossy Hollow I, Rootway II, Heartwood III, Rimewood IV, Wyrmroot V, Saltmarsh VI, Kelpwood VII, Coral Vault VIII, Ran's Reach IX, Aegir's Hall X, Marrow Gate XI, The Giant's Stair XII, Ribvault XIII, Echo Hollows XIV, Hrungnir's Rest XV, Skullgate XVI, Cloudmere XVII, The Thinking Fog XVIII, Stormcrown XIX, The Dreaming Dome XX, Élivágar XXI, The Rime Drifts XXII, Sparkfall XXIII, The Thaw XXIV, Ymir's Cradle XXV, The Mistlands XXVI, Gjöll's Bank XXVII, Hvergelmir XXVIII, The Serpent Roots XXIX, The Gnawed Root XXX |
| Stad | The Sleeping Stag (herberg), Hilde's Supplies (winkel), Oath Hall (avonturiers aanmelden en party samenstellen) |
| Personages | (standaardgroep in tests: Bram, Sela, Wren, Orrin) Sigrid (hoedster van Lindholm), Gerd (herbergierster van The Sleeping Stag), Brynja (meesteres van de Oath Hall), Ketil (hoornwachter van de Hornstone), Hjalmar (molenaar), Hilde (winkel), Ylva (herderin), broeder Aske (genezer), Torvald (houtsnijder), Hrodna (gezant van de Frost Court), Eira the Wanderer, Kolbein (steenhouwer uit Jotunheim, hoofdstuk III) |
| Party | Bram, Sela, Wren, Orrin |
| Klassen | Bastion (schild), Strider (boog), Mender (genezer), Runecaller (elementmagie), Skald (liederen die de groep versterken), Berserker (bijl, veel schade, weinig verdediging), Seeress (vervloekingen), Wolfkin (jager met wolf); geheim: **Ravenspeaker** (raven en storm, na 25 Raven Runs), **Hornbearer** (hoorn, versterkt de groep, na 5 expedities), **Fylgja** (meervoud Fylgjur; een geestdier, beer of kat, dat beschermt en verscheurt; na de deed Kin of the Wild: elk wezen van hoofdstuk I verslagen) |
| Statistieken | HP, **SP** (Spirit), ATK, DEF, MAG, RES, SPD |
| Elementen | fysiek, vuur (fire), vorst (frost), storm; elk met een eigen icoon (zwaard, vlam, sneeuwvlok, bliksem) |
| Skills (spelers; vijandaanvallen hebben eigen namen in `enemies.ts`) | Challenge, Bulwark Bash, Iron Formation, Twin Fang, Venom Arrow, Ember Arrow, Scatter Volley, Mend, Cleanse, Verdant Chorus, Rekindle, Ember/Frost/Storm Rune, Wildfire, Slumber Rune, Rampart Crash, Gale Piercer, Wellspring, Thunderhead, War Song, Shieldhymn, Mocking Verse, Runic Chant, Thunder Verse, Restful Tune, Heroes' Saga, Cleave, Blood Price, Frenzy, Skull Splitter, Reaving Spin, Curse of Frailty, Curse of Weakness, Hollow Bolt, Witherblight, Stilling Gaze, Fate Unravelled, Fang Strike, Rime Fang, Pack Hunt, Wolf Guard, Howl of the Pack, Hamstring, Moonfang Frenzy, Raven Strike, Eye Peck, Storm Wing, Ill Omen, Huginn's Watch, Muninn's Return, Murder of Ravens, Ravenstorm, Horn Blast, Rally Call, Echoing Blow, War Horn, Second Wind, Call of Gjallar, Maul, Warding, Lick Wounds, Rending Claws, Feral Roar, Spirit Ward, Wild Rush, Spirit Unbound; passief: Thick Hide, Stout Heart, Iron Skin, Keen Eye, Fleet Foot, Gentle Hands, Rune Lore, Deep Well; verzamelen: Forage, Mine, Fell, Fish |
| Statuseffecten | Poison, Sleep, Paralysis |
| Items | Oath Token (nodig voor nieuwe avonturiers), Sap Tonic (HP), Tide Draught (veel HP), Spirit Dew (SP), Clearwater (statuseffecten), Kindling Moss (opwekken), Homing Feather (terug naar de stad), Ember / Rime / Storm Flask (gooien naar een vijand: vuur, vorst, storm), Mead Skin / Feast Horn (hele party genezen) |
| Uitrusting | Copper Edge, Ashwood Bow, Oaken Rod, Hide Jerkin, Ironbark Blade, Yew Longbow, Cinder Rod, Ringmail, Mosswove Robe, Oath Edge, Galestring Bow, Starfall Rod, Bulwark Plate, Spiritweave Robe, Runehewn Axe, Hrimstring Bow, Frostbirch Rod, Scalehide Mail, Rimeweave Robe, Wyrmtooth Blade, Embersong Bow, Ashroot Rod, Emberscale Plate, Starveil Robe, Saltsteel Blade, Gullwind Bow, Driftwood Rod, Sharkhide Mail, Kelpweave Robe, Tidebreaker Axe, Stormgull Bow, Coralheart Rod, Anchor Plate, Deepscale Mail, Seafoam Robe, Fathom Edge, Wavecaller Bow, Abyss Rod, Leviathan Mail, Tidesong Robe, Bonebreaker Axe, Marrow Bow, Runebone Rod, Cairnplate Mail, Chalkweave Robe, Giantsteel Blade, Stormhorn Bow, Quartzheart Rod, Crag Plate, Cragleather Coat, Echoweave Robe, Jotun Cleaver, Skyrender Bow, Starmarrow Rod, Mountainheart Mail, Runeveil Robe; hoofdstuk IV: Skysteel Blade, Galeborn Bow, Cloudglass Rod, Stormplate Mail, Mistweave Robe, Thundersteel Axe, Starwind Bow, Dreamglass Rod, Skyvault Mail, Dreamveil Robe; hoofdstuk V: Rimesteel Blade, Sparkstring Bow, Frostfire Rod, Hoarplate Mail, Rimeweft Robe, Gapforged Axe, Emberwind Bow, Firstfrost Rod, Rimeheart Mail, Steamsilk Robe; hoofdstuk VI: Mistforged Blade, Greyyew Bow, Wellwater Rod, Blackslate Mail, Mistweft Robe, Rootcleaver Axe, Serpentstring Bow, Kettlefire Rod, Rootplate Mail, Shroudweave Robe |
| Vijanden | Bogling, Duskwing, Briar Gnawer, Hollow Hound, Puffcap, Shellbark, Gloam Moth, Root Colossus, Hrimwolf, Frostcap, Rimeshell, Snowveil Moth, Cinderwing, Emberling, Rootfiend, Ashen Colossus, Brineling, Skerrywing, Reefclaw, Kelp Strangler, Brinecap, Seahound, Pearlmoth, Coralback, Tidecaller, Nykur, Saltwight, Gloom Eel, Deepmaw, Wavemaid, Fathomstone, Marrowgnaw, Bonewing, Chalk Crawler, Stonehorn, Cairn Wight, Shardling, Rime Troll; bazen **The Blighted Elder**, **The Rootgnawer**, **The Drowned Jarl**, **The Hafgufa**, **The Ribwarden** en **Hrungnir, the Stone-Hearted**; hoofdstuk IV: Mistling, Stormcrone, Dreamwing, Thoughtworm, Hailburst, Sky-Eye, Gale Spirit, Thunderwisp, Rimewraith, Haze Thurs, prowlers Gloomgriffon en Thunderwyrm, bazen **The Fog-Watcher** en **The Dreamwarden**; hoofdstuk V: Rimeling, Eitr Drop, Muspel Spark, Emberworm, Sparkadder, Cinderwhirl, Steamwraith, Rimeclaw, Salt Aurochs, Hrimthurs, prowlers Rimedrake en Emberjotun, bazen **The Rimewell** en **The Gapwarden**; hoofdstuk VI: Nifling, Well Leech, Gjöll Eel, Mire Toad, Carrion Raven, Mist Hound, Barkbiter, Mist Pilgrim, Frostwight, Mire Troll, prowlers Grábakr en Ófnir, bazen **Sváfnir** en **Níðhöggr** |
| Prowlers | Sterke monsters die zichtbaar over de kaart lopen: Grimtusk, Fenwraith, Root Draugr, Skerryjaw, Brine Draugr, Tidecoil, Bergrisi, Ossuary Hound |
| Materialen | Bog Jelly, Dusk Membrane, Briar Quill, Hollow Fang, Puffcap Spores, Bark Shell, Gloam Scale, Heartwood Knot, Rime Pelt, Frost Gill, Ice Carapace, Snowveil Wing, Cinder Feather, Ember Core, Fiend Root, Ash Slab, Grim Tusk, Wraith Silk, Draugr Bone, Blighted Heartwood, Gnawer Fang, Brine Gel, Skerry Plume, Reef Shell, Kelp Cord, Salt Spores, Seahound Fang, Pearl Dust, Coral Chunk, Tideglass, Nykur Mane, Salt Bone, Eel Lantern, Deepmaw Tooth, Foam Silk, Fathom Core, Skerryjaw Fin, Brine Crown, Coil Scale, Jarl's Crown, Hafgufa Pearl, Gnawed Knuckle, Hollow Wingbone, Chalk Silk, Curled Horn, Cairn Dust, Marrow Crystal, Rime Troll Hide, Giant's Tooth, Ossuary Fang, Warden's Rib, Heartstone Shard; verzameld: Wild Sorrel, Bitterroot, Moonpetal, Copper Nugget, Iron Ore, Starsilver, Ashwood Log, Blackoak Log, Heartoak Burl, River Perch, Rootcarp, Glimmer Trout, Sea Lettuce, Glasswort, Pearl Kelp, Rock Salt, Coral Ore, Deepiron, Driftwood, Drowned Oak, Ghostwood, Silver Sprat, Stormfin, Moonscale Eel, Cave Moss, Bone Lichen, Glimmercap, Chalkstone, Marrow Iron, Rune Quartz, Petrified Root, Giant's Beam, Ironroot, Blind Cavefish, Glowgill, Pale Eel; hoofdstuk IV: Mist Gel, Crone Feather, Dream Scale, Thought-Coil, Hail Heart, Sky-Eye Lens, Bottled Gale, Storm Glass, Rime Veil, Thurs Eye, Griffon Plume, Thunderwyrm Crest, Watcher's Eye, Shard of the Dream; verzameld: Sky Thistle, Mist Lily, Dream Poppy, Skull Chalk, Frost Quartz, Sky Iron, Cloudpine, Storm Birch, Dreamwood, Mist Minnow, Cloud Carp, Star Eel; hoofdstuk V: Rime Jelly, Eitr Bead, Muspel Cinder, Ember Segment, Sparkadder Scale, Whirling Ash, Steam Veil, Rimeclaw Talon, Aurochs Horn, Thurs Rime, Drake Rime, Jotun Ember, Heart of the Rimewell, Seal of the Gap; verzameld: Saltgrass, Rime Bloom, Ember Thorn, Rime Salt, Eitr Crystal, Muspel Iron, Rime Alder, Cinder Oak, Firstwood, Rime Loach, Venom Pike, Sparkfin; hoofdstuk VI: Nifl Mist, Leech Teeth, Gjöll Eel Hide, Mire Venom, Carrion Quill, Mist Hound Pelt, Barkbiter Fang, Pilgrim's Shroud, Wight's Ring, Mire Troll Hide, Greyback Scale, Ófnir's Coil, Sleep-Bringer's Eye, Fang of Níðhöggr; verzameld: Mist Moss, Pale Bell, Root Sap, Black Slate, Mist Silver, Wellstone, Mire Ash, Grey Yew, Root Splinter, Mist Smelt, Black Pike, Kettle Trout |
| Speciale uitrusting | Briarthorn Spear, Duskweave Cloak, Barkshell Mail, Gloamscale Robe, Heartknot Staff, Elderheart Mail, Rimefang Blade, Snowveil Bow, Embercore Rod, Grimtusk Cleaver, Draugrbone Bow, Wraithsilk Robe, Reefshell Mail, Nacre Robe, Eel Lantern Rod, Skerryjaw Saber, Brinecrown Bow, Coilscale Robe, Jarlguard Plate; uit verzamelde vondsten: Moonpetal Robe, Starsilver Blade, Heartoak Bow, Glimmerscale Mail, Pearlkelp Robe, Deepiron Mail, Ghostwood Rod, Moonscale Bow; hoofdstuk III: Knucklebone Axe, Chalksilk Robe, Wingbone Bow, Ramhorn Mail, Cairnward Cloak, Crystalmarrow Rod, Trollhide Mail, Ribwarden Plate, Giant's-Tooth Cleaver, Ossuary Bow, Heartstone Rod, Glimmercap Robe, Runequartz Blade, Ironroot Bow, Pale-Eel Mail; hoofdstuk IV: Mistgel Robe, Cronefeather Bow, Thought-Coil Blade, Hailheart Mail, Sky-Lens Rod, Thurs-Eye Cloak, Griffon Bow, Wyrmcrest Rod, Watcher's Plate, Dreamshard Blade, Dreampoppy Robe, Sky-Iron Blade, Dreamwood Bow, Star-Eel Mail; hoofdstuk V: Rime-Jelly Robe, Adderscale Bow, Ember-Ring Blade, Rimeclaw Mail, Eitr Rod, Aurochs Cloak, Drakerime Bow, Jotun-Ember Rod, Wellheart Plate, Gapseal Blade, Emberthorn Robe, Muspel-Iron Blade, Firstwood Bow, Sparkfin Mail; hoofdstuk VI: Niflmist Robe, Carrion Bow, Barkbiter Blade, Houndpelt Mail, Mirevenom Rod, Wightring Cloak, Greyback Bow, Ófnir Rod, Sleep-Bringer Plate, Malicefang Blade, Palebell Robe, Wellstone Blade, Rootsplinter Bow, Kettle-Trout Mail |
| Raven Runs | **Raven Runs** (avonturiers uit de reserve gaan een paar echte uren op verkenning; Huginn en Muninn brengen het nieuws), Short / Long / Overnight, scouts, **Wounded** (12 uur rust, of de healer in The Sleeping Stag), routed |
| Runestones | **Runestones** (korte boodschappen uit vaste woorden die spelers op een vakje kerven; één per afdaling, max. 20 per speler, 12 per verdieping), **Heed** / **False** (oordeel van lezers), **Renown** (Heeds voor de maker, 25 G per Heed, max. 100 G per dag), **shade** (schim waar een team viel) |
| Book of Deeds | **Book of Deeds** (verborgen prestaties met medailles; je ziet alleen wat je behaald hebt), deeds o.a. First Steps, Cartographer, Wall to Wall, Stubborn, By a Hair, Light Pack, Deathless, Discretion, Wrong Tool, Made to Order, Hilde's Favourite, Every Banner, Old Guard, Word from Below, Stone Carver, Kind Stranger, A Road Chosen, Warden of the Bone, Drowned Lore, Thread-Bearer, All Three Floors, Woven Fate, Seven Days Spun, Sung Of, A Hall of Names, Guardians' Bane, Gate-Opener, Night Owl, Pacifist's Walk, Bare Hands, The Long Way Home, The Roots Remember, Marrow Lore, Every Soft Spot, Salt in the Wound, Cracked to the Marrow, The Skalds' Favourite, Inside the Sky, Blind the Fog, Dream-Breaker, Cloud Lore, Mind Over Mist, Below the World, Dry Spring, Cradle-Opener, First Lore, Frost Against Fire, Where Rivers Start, Wide Awake, Root-Warden, Mist Lore, Fire in the Fog |
| Fragments | **Fragments** (tien stukjes verleden: in de eerste kist van verdieping 1, 6, 8 en 11 en bij de eindbazen), o.a. A Wayfinder's first note, Under the rot, Gnawed bone, A bottle in the salt, A page of Hallvard's log, A horn in the coral, The second rune, A scratched waystone, The chisel mark, A stone that beats; hoofdstuk IV en V: A ship in chalk, The last eye, A hoofprint in the salt, Gold that is not metal, Small teeth, big root, What the serpent dreamt |
| Sagas | **Saga** (wat een avonturier deed: gevechten, genezen HP, vallen, ...), **byname** (bijnaam, kies je zelf): Wolf-Feeder, Raven-Feeder, Keen-Edge, the Wise, the Kind, Life-Giver, Hel-Denier, the Anvil, Shield-Wall, Many-Lives, Hair's-Breadth, the Unbroken, the Seasoned, Prowler-Bane, Raven-Friend, Far-Wanderer, Thunder-Hand, Hel's Bane, Grave-Cheater, the Hunter, Mountain-Back, the Root-Old, en "Bane of ..." per eindbaas |
| Wyrdweave | **Wyrdweave** (dagelijkse drie verdiepingen met regels), **Well of Urd**, **Wyrd Threads**, "The ... Thread" (naam van de dag), regels Nameless Dark, Restless, The Long Way, Empty Hands, Bloodless, Echoes, Dim Roots, Thin Air, Deep Hunger, The Hunt, Fading Light; **Wyrd gear**: Norn-Spun Mantle (last stand), Urd's Weave (mending), Skuld's Shroud (steadfast) |
| Samen spelen | **Hornstone** (ontmoetingssteen), expeditie, Sound the Horn, Answer a Horn, gathering (lobby), share (je deel van de buit) |
| Menu's | Menu met vier tabs: Party, Bag, Journal, Options (overal hetzelfde); Map (kaarteditor), Notice Board (quests), **Bestiary** (monsters die je tegenkwam, zwaktes ontdek je door ze te proberen), **The Wayfinders' Stone** (erebord voor spelers die meehielpen, naast het Notice Board), Danger-bol |

## Projectstructuur

```
src/
  site/         De website (voorpagina, wereld, klassen, bestiarium, devlog, changelog) en het meeverhuizen van saves
  core/         Spellogica zonder scherm (volledig getest)
    data/       Klassen, skills, items, vijanden en verdiepingen: hier pas je de balans en kaarten aan
    combat.ts   Gevechtssysteem
    game.ts     Spelstatus: stad/dungeon, bewegen, vijanden, kisten, trappen, opslaan
    town.ts     Herberg en winkel
    expedition.ts Spelregels van expedities met meerdere spelers (draait op de server)
    tactics.ts  Hoe de computer commando's kiest (autoplay en afwezige spelers)
    autoplay.ts Computer-speler die het spel uitspeelt (gebruikt voor balanstests)
  render/       Canvas-tekenwerk: gang, monsters (sprites + reservevormen), minikaart, stad
public/art/     Geschilderde sprites (herkomst: art/SOURCES.md)
  audio/        Muziek (compose.ts: componeert de loops, getest) en geluid (audio.ts: Web Audio)
  net/          Online: accounts, cloud-save, expedities (Supabase)
  ui/           Schermen, menu's, gevechtsweergave, Hornstone en expedities
server/
  expedition.ts De expeditie-server (Supabase Edge Function); `npm run build` bundelt hem in `server/build/expedition.js`
scripts/
  screenshots.cjs  Speelt het spel automatisch in een browser en maakt screenshots
```

### Kaarten maken

Verdiepingen staan als tekst in `src/core/data/floors.ts`:

```
#  muur      .  vloer     S  start (trap omhoog)
>  trap      T  kist      ~  bron      B  eindbaas
```

De tests controleren automatisch dat elke kaart klopt: alles bereikbaar, randen dicht, en een trap of eindbaas aanwezig.

## Controles

```bash
npm run typecheck
npm test           # logica + balans (een computer-speler speelt het spel uit op 20 seeds)
npm run build      # productieversie in dist/
```
