# 旅 Tabi – eine Reise durch Japan

Eine automatische Kamerafahrt durch sechs japanische Orte, gedacht für den Fernseher: einmal starten, dann läuft alles von selbst
in einer Endlosschleife. Man muss nichts bedienen. Zu hören sind nur Umgebungsgeräusche, also passt eine eigene Playlist dazu.

| # | Ort | Tageszeit | Was zu sehen und zu hören ist |
|---|-----|-----------|-------------------------------|
| 1 | 千本鳥居 Tausend Tore | Morgen | Der Weg durch Tunnel aus roten Torii den Berg hinauf, Fuchsschrein, Zedern und Kirschblüten, oben der Blick über eine Stadt mit Pagode. Vögel, Krähen, Wind. |
| 2 | 竹林の小径 Bambuswald | Mittag | Ein Pfad zwischen tausenden Bambusrohren, Rikscha, Laternen, kleiner Schrein, Blick hinauf ins Blätterdach. Knarzender Bambus, Rauschen. |
| 3 | 庭園 Garten | Herbstnachmittag | Sitzen auf der Holzveranda eines Tempels, Kiesgarten, Ahorn, Koi im Teich, Shishi-odoshi, rote Bogenbrücke. Wasser, Klacken des Bambus, Grillen. |
| 4 | 各駅停車 Regionalzug | Sonnenuntergang | Im Zug an Reisfeldern, Dörfern, Bahnübergängen und dem Meer vorbei, Fuji im Abendrot, Halt am Bahnhof 夕凪. Rattern, Bahnübergangsglocken, Bahnhofsmelodie. |
| 5 | 思い出横丁 Izakaya-Gasse | Abend | Eine enge Gasse voller Lampions, Noren und Yakitori-Rauch bis unter eine Bahnbrücke. Stimmengewirr, Brutzeln, Gläser, ein Zug oben. |
| 6 | 夢見通り Neon im Regen | Nacht | Eine Neonstrasse im Regen, Konbini, Automaten, Schirme, Taxis an der Kreuzung, Riesenbildschirme, alles gespiegelt im nassen Asphalt. Regen, Ampelsignal, Donner. |

Jede Szene dauert etwa fünf Minuten. Weg und Kamera sind pro Szene fest, die Details (Häuser, Schilder, Bäume, Leute)
werden bei jeder Runde neu erzeugt, die zweite Runde sieht also etwas anders aus.

## Starten

`tabi.html` in Chrome oder Edge öffnen (braucht WebGL 2, kein Internet) und auf **Reise beginnen** klicken. Das Bild geht in den Vollbildmodus,
der Mauszeiger verschwindet. Am Laptop am besten Energiesparen und Bildschirmsperre ausschalten.

Tasten (optional): **→ / N** nächste Szene, **←** vorherige, **1–6** Szene direkt, **Leertaste** Pause, **M** Ton, **F** Vollbild,
**K** Grafikqualität (bei Ruckeln niedriger stellen), **T** Ortstitel ein/aus, **H** Hilfe.

URL-Parameter: `?scene=3` startet bei Szene 3, `?dur=120` verkürzt jede Szene auf zwei Minuten (Kamerafahrt bleibt gleich, wird abgeschnitten),
`?seed=42` erzeugt immer dieselben Details.

## Bauen

```
cd welten/tabi
npm ci
npm run build      # -> dist/index.html und tabi.html
```

Aufbau: `src/main.js` (Szenenwechsel, Überblendung, Titel, adaptive Auflösung), `src/scenes/*.js` (eine Datei pro Ort: Geometrie, Kameraweg, Licht),
`src/post.js` (Bloom, Lichtstrahlen, Farbe), `src/mats.js` (Wind, Lichtkarte für Laternen und Neon, Spiegelungen auf Wasser und nassem Boden),
`src/audio.js` (alle Geräusche werden mit WebAudio synthetisiert, keine Aufnahmen). `tools/shots.mjs` macht Testbilder mit Playwright.

## Bekannte Grenzen

Nur im Software-Renderer getestet (Standbilder). Nicht geprüft: Bildrate auf echter Grafikkarte und wie die Geräusche klingen.
Alle Orte, Schilder und Namen sind erfunden.
