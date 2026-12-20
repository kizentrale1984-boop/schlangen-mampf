# Schlangen-Mampf

Ein Schlangen-Spiel im Stil von Snake Clash fürs Handy. Ohne Werbung, ohne Tracking, ohne fremde Dienste. Läuft kostenlos über GitHub Pages und lässt sich wie eine App auf den Startbildschirm legen.

## Bedienung
- **Lenken:** Finger aufs Spielfeld legen und in die gewünschte Richtung ziehen. Am PC gehen auch Pfeiltasten oder WASD.
- **Wachsen:** Leuchtende Futterkugeln fressen.
- **Zusammenstoß:** Grüne Zahl = kleiner als du (angreifen), rote Zahl = größer (ausweichen). Von größeren Schlangen prallst du ab. Kleinere kannst du durchbeißen oder ganz fressen.
- **Ziel:** Nach 90 Sekunden die Nr. 1 sein. Jedes 5. Level ist ein Boss-Level.
- **Münzen:** Für Upgrades und Skins.
- **Einstellungen im Menü:** Ton, Musik und Vibration einzeln schaltbar. Musik-Lautstärke per Regler (Startwert 30 %), auch im Pause-Menü.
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
| `icon-192.png`, `icon-512.png` | App-Icon |

## Aktueller Stand
Version 2.4 vom 20.12.2026: Regler für die Musik-Lautstärke (Menü und Pause). Neue Hintergrundmusik (ersetzt den Bhangra-Beat), Sprach-Clip beim kompletten Fressen einer Schlange.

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
