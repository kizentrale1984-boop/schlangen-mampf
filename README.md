# Schlangen-Mampf

Ein Schlangen-Spiel im Stil von Snake Clash fürs Handy. Ohne Werbung, ohne Tracking, ohne fremde Dienste. Läuft kostenlos über GitHub Pages und lässt sich wie eine App auf den Startbildschirm legen.

## Bedienung
- **Lenken:** Finger aufs Spielfeld legen und in die gewünschte Richtung ziehen. Am PC gehen auch Pfeiltasten oder WASD.
- **Wachsen:** Leuchtende Futterkugeln fressen.
- **Zusammenstoß:** Grüne Zahl = kleiner als du (angreifen), rote Zahl = größer (ausweichen). Von größeren Schlangen prallst du ab. Kleinere kannst du durchbeißen oder ganz fressen.
- **Ziel:** Nach 90 Sekunden die Nr. 1 sein. Jedes 5. Level ist ein Boss-Level.
- **Münzen:** Für Upgrades und Skins.
- **Einstellungen im Menü** (Knopf oben rechts oder nach unten wischen): Ton, Musik, Vibration und Grafik. Musik-Lautstärke per Regler (Startwert 30 %), auch im Pause-Menü.
- **Eigenes Gesicht:** Menü → Gesicht ändern (Foto oder Gesichtspaket). Das Bild bleibt nur im Speicher des Geräts.

## Sound
- Hintergrundmusik: `musik.mp3` – „Main Theme (Overture)“ von Alexander Nakarada, Lizenz CC BY 4.0 (über chosic.com). Läuft in Dauerschleife, hängt am Schalter „Musik“, stoppt bei Pause.
- Die übrigen Effekte werden live im Browser erzeugt.
- `vernichtet.wav`: kurzer Sprach-Clip, der kommt, wenn du eine Schlange komplett gefressen hast (auch den Boss). Hängt am Schalter „Ton“.

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche: Menü, Spielanzeige, Ergebnis, Gesichts-Seite |
| `game.js` | Das komplette Spiel |
| `three.min.js`, `three-LICENSE.txt` | 3D-Bibliothek three.js (MIT-Lizenz) |
| `vernichtet.wav` | Sprach-Clip beim Vernichten |
| `musik.mp3` | Hintergrundmusik (Alexander Nakarada, CC BY 4.0) |
| `manifest.webmanifest` | Name und Icon für den Startbildschirm |
| `sw.js` | Offline-Modus (nur auf GitHub Pages aktiv) |
| `icon3-….png` | App-Icon (normal und „voll“ für runde Android-Symbole) |
| `logo.webp` | Schriftzug im Menü (Schrift: Titan One, SIL Open Font License) |
| `boden.webp`, `boden-n.webp`, `rauschen.png` | Selbst erzeugte Texturen für Boden und Wasser |

## Aktueller Stand
Version 3.1 vom 22.12.2026: Der Kopf mit Foto-Gesicht ist schlanker (kleiner Kobra-Schild, flachere Kapuze, schmaler Kragen).

Version 3.0 vom 22.12.2026: komplett neue Grafik.
- Dschungel-Insel bei Nacht: Blätterboden, Pflanzen, Leuchtpilze am Ufer, Glühwürmchen, bewegtes Wasser, echte Schatten.
- Schlangen mit Schuppen, richtigem Kopf, Augen mit Lidschlag, Maul, Giftzähnen und Zunge. Leuchtspur unter jeder Schlange.
- Foto-Gesicht als Schlangen-Kostüm: gewölbtes, beleuchtetes Gesicht ohne Aufkleber-Rand, Schlangenkopf als Kapuze, Kobra-Schild und Kragen in den Farben des Skins.
- Neues Menü mit großer 3D-Schlange, neues Logo, neues App-Icon.
- Einstellung „Grafik“: Auto (schaltet bei Ruckeln selbst herunter), Schön, Schnell.
- Regeln, Steuerung, Sounds und Spielstand sind unverändert.

**Grenzen:** Gegner sind Computer, kein Online-Mehrspieler. Spielstand gilt nur für dieses Gerät und diesen Browser.

## Test-Checkliste (Handy)
- [ ] App startet, Menü erscheint.
- [ ] Spielen → Lenken mit dem Finger klappt.
- [ ] Kleinere Schlange ganz fressen: Sprach-Clip ist zu hören.
- [ ] Nur ein Stück abbeißen: kein Clip.
- [ ] Ton im Menü aus: kein Clip.
- [ ] Musik läuft nach dem ersten Tippen, Schalter „Musik“ schaltet sie aus und an.
- [ ] Regler „Musik-Lautstärke“ im Menü und in der Pause ändert die Lautstärke, Wert bleibt nach Neustart.
- [ ] Pause: Musik stoppt. Weiter: Musik läuft an derselben Stelle weiter.
- [ ] Gesicht: sitzt unter der Schlangen-Kapuze, Mund geht beim Fressen auf, Kopf dreht sich zur Seite.
- [ ] Spiel läuft flüssig. Falls nicht: Einstellungen → Grafik → Schnell.
- [ ] Münzen, Level und Skins sind noch da.
