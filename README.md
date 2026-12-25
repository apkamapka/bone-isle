# Xebeka

Gra (`xebeka.com/play/`) i strona (`xebeka.com`) w jednym repo. Vercel buduje obie przy każdym commicie na `main`.

W grze jest teraz sam silnik: cztery małe mapy próbne, pięć potworów, sześciu mieszkańców i obrazki rysowane kodem. Właściwa zawartość przychodzi w paczkach.

## Komendy

```
npm ci && npm ci --prefix web    raz, po pobraniu repo
npm run dev                      gra na komputerze, bez logowania
npm test                         sprawdza zasady i całą zawartość, trwa kilka sekund
npm run build:site               to samo, co buduje Vercel
```

## Co gdzie leży

| Folder | Co w nim jest |
|---|---|
| `src/content/` | Zawartość gry, same dane: przedmioty, potwory, mieszkańcy, mapy, zadania, stroje, rozmowy, teksty w 4 językach |
| `src/systems/`, `src/intents/`, `src/tick/`, `src/entities/`, `src/world/` | Zasady gry. Niczego nie rysują, więc ruszą też na serwerze |
| `src/gfx/`, `src/ui/`, `src/main.ts`, `src/input.ts`, `src/sound/` | Rysowanie, okna, sterowanie, dźwięk |
| `src/gfx/standIns/` | Tymczasowe obrazki rysowane kodem. Znikają same, gdy w grze jest prawdziwy obrazek |
| `src/net/`, `src/boot.ts`, `src/save.ts` | Logowanie, lista postaci, zapisy |
| `public/` | Grafiki gry: `actors/` postacie, `sheets/` ikony i efekty, `maps/` mapy |
| `tests/` | Testy. `npm test map` uruchamia tylko te z danym słowem w nazwie |
| `tools/` | Narzędzia do paczek i eksport danych gry na stronę |
| `web/` | Strona (Astro) |
| `supabase/` | Baza: tabele, funkcje, maile |

## Jak dodać paczkę

Narzędzia potrzebują Pythona z Pillow. Czyste pliki paczki leżą poza repo, do repo trafiają tylko sklejone arkusze.

**Postacie i potwory.** Jeden plik na animację (`rat_idle.png`, `rat_walk.png`, `rat_attack.png`, `rat_shoot.png` albo `rat_cast.png`, `rat_super.png`, `rat_death.png`), rzędy: góra, prawo, dół, lewo, śmierć w jednym rzędzie.

```
python3 tools/pack_actors.py folder_paczki
```

Powstaje `public/actors/rat.png`, a na ekranie linia do wklejenia w `src/content/looks.ts`.

**Ikony, efekty, części okien, portrety.**

```
python3 tools/glue.py folder_z_ikonami items --prefix item
python3 tools/glue.py folder_z_efektami spells --prefix fx --frame 64
```

Powstaje arkusz w `public/sheets/` i jego spis w `src/content/sheets/`. Potem jedna linia w `src/content/sheets.ts`. Gra szuka obrazków po nazwach:

| Nazwa | Co to jest |
|---|---|
| `item-health-ring` | ikona przedmiotu `healthRing` z `items.ts` |
| `slot-head` | pusty slot: head, body, legs, boots, weapon, shield, ring, amulet |
| `build-chest-1` | budowla i jej poziom: forge, tower, dummy, range, chest, treasure (1 zamknięta, 2 otwarta) |
| `fx-fire-1-bolt`, `-burst`, `-rune` | pocisk, wybuch na kratce, potężny cios; poziom 1-3 albo bez numeru, gdy wspólny |
| `fx-fire-field` | pole na ziemi |
| `fx-aura-guard` | runy użytkowe: guard, fury, mend, speed, slow, recall |
| `fx-hit`, `fx-elite` | trafienie, aura elity |
| `shot-arrow` | strzała w locie; `shot-web` to pocisk potwora, który ma w swoim wpisie `shot: "web"`. Rząd na kierunek |
| `ui-build` | przyciski: build, skills, equip, bag, quest, atk, options, chase, stand, skull-white, skull-red, battle |
| `portrait-sailor` | portret w rozmowie |

Żywioły w nazwach: `fire` ogień, `ice` woda, `storm` błyskawica, `earth` ziemia, `shadow` wiatr. Czego nie ma na arkuszach, to rysuje kod.

**Mapy.** Litery w `src/content/maps.ts` mówią, gdzie da się chodzić i co gdzie stoi. Wygląd maluje z kafelków osobny skrypt, przez `tools/mapdraw.py`, do `public/maps/`. Mapa działa od razu, a obrazek może dojść później.

**Potwór, przedmiot, mieszkaniec, zadanie, strój.** Jeden wpis w odpowiednim pliku w `src/content/`.

**Na koniec `npm test`.** Wyłapie między innymi miejsce, do którego nie da się dojść, mapę bez powrotu, arkusz o złej wielkości, przedmiot nie do zdobycia, potwora za mocnego na swój poziom i brakujące tłumaczenie.

## Wrzucanie zmian na GitHub

1. Zip ze zmianami wrzucić do głównego folderu repo (Add file, Upload files), bez rozpakowywania.
2. `.github/workflows/wgraj-zip.yml` rozpakowuje go na miejsce, kasuje pliki z listy `USUN.txt` i sam zip.
3. Zielony znaczek w zakładce Actions znaczy, że wszystko jest w repo. Vercel buduje wtedy nową wersję.

Plików z `.github/workflows/` automat nie może zmieniać, takie trzeba wrzucić ręcznie.

## O czym pamiętać

- Kluczy przedmiotów, strojów, zadań i map nie zmienia się po starcie gry, bo są w zapisach graczy. Zmienia się `name`.
- Biblioteka na stronie jest zamknięta do pierwszej prawdziwej zawartości: `LIBRARY_OPEN` w `web/src/site.ts`. Dane bierze sama z gry przy budowaniu.
- `CREDITS.md` to strona `/credits/` z autorami grafik, które są jeszcze na stronie głównej.
- Klucz Supabase w kodzie jest publiczny z założenia. Tajny klucz nigdy nie trafia do repo.
