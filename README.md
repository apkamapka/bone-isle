# Xebeka

Gra (`xebeka.com/play/`) i strona (`xebeka.com`) w jednym repo. Vercel buduje obie przy każdym commicie na `main`.

W grze jest pierwsza wyspa (Lantern Isle, 200x200: miasto, port i expowiska dookoła), kanały z Królem Szczurów, kopalnia, pokład statku i rejs, a na nich potwory i mieszkańcy, wszystko z paczek. Trzy dalsze wyspy i jaskinia to nadal małe mapy próbne, żeby dało się sprawdzić każdą zasadę. Próbny jest też sprzęt (Test Sword i reszta) i kompani.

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
| `src/content/` | Zawartość gry, same dane: przedmioty, potwory, mieszkańcy, mapy, morze i statek, przeszkody, kompani, zadania, stroje, rozmowy, teksty w 4 językach |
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

Powstaje `public/actors/rat.png`, a na ekranie linia do wklejenia w `src/content/looks.ts`. Potwór w dwóch kolorach (`rat_light`, `rat_dark`) to w grze `rat` i `darkRat`. Boss może mieć w różnych atakach klatki różnej wielkości i więcej ich niż zwykle. W `looks.ts` można mu też wpisać tempo (`fps`), klatkę trafienia (`hits`) i długość kroku (`stride`).

**Ikony, efekty, części okien, portrety.** `tools/sheets.py` ma zapisane, który obrazek z której paczki trafia na który arkusz i pod jaką nazwą. Folder to rozpakowane paczki, każda w swoim podfolderze:

```
python3 tools/sheets.py folder_z_paczkami            wszystkie arkusze
python3 tools/sheets.py folder_z_paczkami harbour    tylko jeden
```

Powstaje arkusz w `public/sheets/` i jego spis w `src/content/sheets/`. Nowy arkusz to jeszcze jedna linia w `src/content/sheets.ts`. Pojedynczy folder z małymi obrazkami skleja `tools/glue.py`. Czego nie ma jeszcze żadna paczka (monety, materiały, sprzęt), to składa z drobiazgów z map albo rysuje `tools/stopgap.py`. Te ikony znikną razem z paczką 5 i sprzętem, a strzały, amulety i pierścienie z tego skryptu zostają. Gra szuka obrazków po nazwach:

| Nazwa | Co to jest |
|---|---|
| `item-health-ring` | ikona przedmiotu `healthRing` z `items.ts` |
| `slot-head` | pusty slot: head, body, legs, boots, weapon, shield, ring, amulet, pack, ammo |
| `build-chest-1` | budowla i jej poziom: forge, tower, dummy, range, chest, treasure (1 zamknięta, 2 otwarta) |
| `outfit-knight` | strój w sklepie za punkty zadań |
| `fx-fire-1-bolt`, `-burst`, `-field`, `-rune` | pocisk, wybuch na kratce, pole na ziemi, potężny cios; poziom 1-3 albo bez numeru, gdy wspólny |
| `fx-aura-guard` | runy użytkowe: guard, fury, mend, speed, slow, recall |
| `fx-hit`, `fx-elite` | trafienie, aura elity |
| `fx-chomp` | to, co widać, gdy pocisk potwora doleci: ma on w swoim wpisie `lands: "chomp"` |
| `shot-arrow` | strzała w locie; `shot-web` to pocisk potwora, który ma w swoim wpisie `shot: "web"`. Rząd na kierunek |
| `portrait-old-sailor` | portret w rozmowie, po nazwie wyglądu z `looks.ts` |
| `sky-rain`, `sky-snow`, `sky-leaves`, `sky-fog` | pogoda: pętla 256x256, która łączy się sama ze sobą |

Żywioły w nazwach: `fire` ogień, `ice` woda, `storm` błyskawica, `earth` ziemia, `shadow` wiatr. Czego nie ma na arkuszach, to rysuje kod.

Okna (paczka 4, Seafarer UI). Nazwy na arkuszu są takie jak w paczce. Ramka, przycisk i pasek to 9 równych kawałków (okno 48x48, przycisk 24x24, pasek 12x12), więc pasują do każdej wielkości, zawsze w całych pikselach (`src/ui/chrome.ts`):

| Nazwa | Co to jest |
|---|---|
| `ui-window`, `ui-popup`, `ui-tooltip`, `ui-title` | ramka okna, małego okienka, dymka przy myszy, pasek tytułu |
| `ui-tab`, `-on`, `-locked` | zakładka: zwykła, aktywna, zablokowana |
| `ui-button`, `-over`, `-down`, `-off` | przycisk: zwykły, najechany, wciśnięty, wyłączony |
| `ui-slot`, `-over`, `-on`, `-locked`, `ui-rarity-blue` | slot 36x36: pusty, najechany, zaznaczony, zablokowany; ramka rzadkości |
| `ui-cooldown` | cień na slocie, zanim kryształ znów działa: 8 klatek |
| `ui-scroll`, `ui-thumb`, `ui-slider`, `ui-separator` | przewijanie, suwak, lina między częściami okna |
| `ui-bar`, `ui-bar-life`, `-exp`, `-load`, `-skill`, `-boss` | pusty pasek i to, co go wypełnia. Pasek bossa jest u góry ekranu, dopóki boss walczy |
| `ui-close`, `ui-fold`, `ui-unfold`, `ui-bigger`, `ui-smaller` | małe przyciski 16x16 |
| `ui-build` | ikony przycisków: build, skills, equip, bag, quest, map, ship, companion, options, chase, stand, sword, bow, balance, defence, skull-white, skull-red, battle |
| `ui-state-haste` | co na ciebie działa: burning, frozen, shocked, slowed, haste, protected, fury, healing |
| `ui-target`, `ui-click`, `ui-range-good`, `-bad` | znaczniki na mapie: cel, kliknięcie, czy tu można |
| `ui-cursor`, `-attack`, `-talk`, `-pick`, `-use`, `-aim` | kursory myszy |
| `ui-banner`, `ui-portrait` | wstęga z nazwą miejsca, ramka portretu w rozmowie |
| `ui-minimap`, `ui-joystick`, `ui-attack-button` | ramka mapy na tablecie, ster i przycisk ataku na dotyk |
| `ui-node-locked`, `-buy`, `-bought` | gniazdo diamentu: zamknięte, puste, zajęte |
| `ui-start` | obraz za listą postaci |

Napisy: czcionki Jersey 10 i Tiny5 (`public/fonts/`, licencja SIL OFL), wybiera je `src/ui/font.ts`.

Morze, przeszkody i kompani (paczki 6, 7, 9 i 10):

| Nazwa | Co to jest |
|---|---|
| `ship-1` do `ship-3` | statek przy brzegu według poziomu kadłuba, 6 klatek kołysania, dziobem w prawo |
| `ferry`, `gangway` | prom, trap |
| `drift-crate`, `drift-barrel`, `xebeka-shadow` | to, co widać z pokładu w rejsie |
| `sea-run`, `sea-storm` | woda płynąca obok statku, pętla 256x256. Ona, statki, prom i to, co dryfuje, mają też wersję z `-night` |
| `ship-sails-1`, `ship-hold-1`, `ship-hull-1` | ikony ulepszeń, po 3 poziomy |
| `map-parchment` | cały pergamin, części mapy są z niego wycinane |
| `isle-forest` | wyspa na mapie: town, forest, dark, tropics, volcano, snow, graves, ruins, xebeka |
| `mark-ship`, `map-rose` | statek na mapie, róża wiatrów |
| `barrier-thorns` | przeszkoda: thorns, ford, boulder, gate, pillar. Z `-turn` jak ustępuje, z `-off` co zostaje. 16 klatek to 16 kształtów według sąsiadów: 1 góra, 2 prawo, 4 dół, 8 lewo |
| `barrier-gust` | wir nad przepaścią, pętla |
| `diamond-red` | diament: red, blue, green, yellow, violet, white, black |

Kompani to zwykłe postacie: `dog1` do `dog3`, `cat1` do `cat3`, `bird1` do `bird3` w `looks.ts`.

**Mapy.** Litery w `src/content/maps.ts` mówią, gdzie da się chodzić i co gdzie stoi. Wygląd maluje z kafelków osobny skrypt, przez `tools/mapdraw.py`, do `public/maps/`. Mapa działa od razu, a obrazek może dojść później. Na noc gra ściemnia mapę sama, a skrypt mówi, gdzie są lampy i co ma osobny obrazek na noc.

Dużą mapę buduje w całości skrypt i zapisuje jej litery i rzeczy do `src/content/maps/*.json`, więc wygląd i zasady zawsze się zgadzają:

```
python3 tools/isle/isle.py folder_z_paczkami                     pierwsza wyspa
python3 tools/isle/isle.py folder_z_paczkami --look mapa.png     tylko podgląd całej wyspy, z --night nocą
python3 tools/isle/sewers.py folder_z_paczkami                   kanały: trzy piętra i sala Króla Szczurów
python3 tools/isle/mine.py folder_z_paczkami                     stara kopalnia pod górami
python3 tools/isle/deck.py folder_z_paczkami                     pokład statku
python3 tools/isle/cabin.py folder_z_paczkami                    kajuta z depozytem
```

| Plik w `tools/isle/` | Co w nim jest |
|---|---|
| `shape_of_isle.py` | brzeg, góry, rzeki, drogi, lasy i plaże: gdzie co leży, w kratkach |
| `town.py`, `houses.py` | miasto: ulice, domy, mury, targ |
| `port.py` | nabrzeże, molo z latarnią, pomosty, statki |
| `farms.py`, `wilds.py` | pola i sad, a dalej lasy, bagno, ruiny, plaże i legowiska |
| `rules.py` | kto gdzie stoi, potwory i ile ich jest, skrzynie, zejścia pod ziemię, bezpieczne miejsca, nazwy okolic |
| `under.py` | wspólne dla podziemi miasta: wycinanie sal z litej skały, ściany, kanały, mostki, lampy |
| `sewers.py`, `mine.py` | same podziemia: sale, przejścia, co gdzie stoi i kto tam mieszka |
| `deck.py`, `cabin.py` | statek gracza: pokład i kajuta |
| `land.py`, `nature.py`, `paint.py`, `shapes.py` | wspólne: kafelki, klify, kształty |

| W `maps.ts` | Co robi |
|---|---|
| `safe`, `havens` | cała mapa bezpieczna albo tylko podane prostokąty |
| `places` | nazwy części mapy, pokazywane u góry ekranu |
| `link` | przy przejściach: dwa przejścia z tym samym `link` prowadzą do siebie nawzajem |
| `underground` | jaskinia: zawsze ciemno, bez pogody |
| `sky` | `time: "night"` to wieczna noc, `weather: { rain: 0.2 }` to deszcz przez 20% czasu (rain, storm, fog, snow, leaves). Bez tego doba trwa godzinę i jest pogodnie |
| `pvp` | gracze mogą się tu bić |
| `own` | loch: osobna kopia dla każdej ekipy |
| `pier` | koniec pomostu, przy którym staje statek |
| `barrier` | przeszkoda na jeden żywioł (`barriers.ts`). Mechanizm otwiera bramy z tym samym `id`, wiatr niesie do wiru z tym samym `id` |
| `treasure` | skrzynia, raz na postać: przedmioty, część mapy (`chart`), kompan, diament, gniazdo. `locked` to klucz, którego wymaga, a `guarded` to potwór, za którego życia się nie otworzy. `loose` to skarb bez skrzyni: złoto leżące na ziemi, które znika po zabraniu. Złota tylko do ozdoby na mapach nie ma |
| `rock` | skała do kopania; `gives` to coś innego niż kamień, na przykład `quartz` z kryształów |
| `depot` | skrzynia w kajucie, bez limitu miejsc. Otwiera ją tylko właściciel statku |

**Statek.** Kajuta (`cabin`) jest zawsze tego, kto w niej stoi: goście z pokładu tam nie wejdą (`leadsTo` w `systems/sea.ts`). Manekin, tarczę i skrzynie gracz stawia sam z okna Build i może je potem przestawić (`tryMove` w `systems/building.ts`). Pierwszy manekin i tarcza są za darmo. Depozyt ma techniczny koniec na 10 000 stosów (`DEPOT_MAX`), bo baza nie przyjmie zapisu większego niż 1 MB.

**Wyspa.** Mapa w `maps.ts` i jedna linia w `src/content/sea.ts`: gdzie leży na mapie morskiej, jaki ma obrazek, poziomy i exp za odkrycie. Wyspa ukryta ma tam też `scraps`: przedmiot, który jest jej fragmentem, i ile ich trzeba. Gra nigdzie nie pokazuje, ile jest wysp.

**Potwór, przedmiot, mieszkaniec, zadanie, strój.** Jeden wpis w odpowiednim pliku w `src/content/`.

**Na koniec `npm test`.** Wyłapie między innymi miejsce, do którego nie da się dojść, mapę bez powrotu, arkusz o złej wielkości, przedmiot nie do zdobycia, potwora za mocnego na swój poziom i brakujące tłumaczenie.

## Komendy do testów

Wpisuje się je w czacie gry. Znikną przed otwarciem gry (`src/testCommands.ts` i okno TEST).

| Komenda | Co robi |
|---|---|
| `/test` | okno ze wszystkimi przedmiotami |
| `/tp` | z powrotem na statek |
| `/go 94 100` | na podaną kratkę tej mapy; `/go town 94 100` także na inną |
| `/map` | wszystkie części mapy morskiej |
| `/land` | koniec rejsu |
| `/awake` | budzi wszystkie żywioły |
| `/pet` | kompan do wyboru albo z powrotem, ze wszystkimi diamentami |
| `/dress` | wszystkie stroje do garderoby u krawca |
| `/hour 22` | godzina stoi; samo `/hour` puszcza czas |
| `/weather storm` | pogoda: rain, storm, fog, snow, leaves, clear; samo `/weather` wraca do zwykłej |

## Zasady czekające na serwer

Gra jest na razie dla jednego gracza. Zasady dla wielu są gotowe i sprawdza je `tests/rules/together.ts`, w którym dwóch graczy dzieli te same mapy.

| Plik w `src/systems/` | Co w nim jest |
|---|---|
| `party.ts` | ekipa do 4 osób i `copyOf`: wyspa jest jedna dla wszystkich, loch osobny dla ekipy, pokład zawsze właściciela |
| `spoils.ts` | exp według zadanych obrażeń, łup przez 10 sekund tylko dla tego, kto zadał najwięcej, i jego ekipy |
| `friends.ts` | lista znajomych, zapisana w postaci |
| `sea.ts` | `mayBoard`: kto wejdzie na czyj statek. Pasażer widzi wyspę, ale jej nie odkrywa |
| `pvp.ts` | walka graczy tylko na mapach z `pvp` i nigdy w ekipie |

Serwer trzyma dla każdego gracza osobne `Game` i `PlayerState` i ustawia: `player.id`, `party`, `allies` (kompani ekipy w pobliżu) i `aboard` (cudzy statek, na którym gracz stoi).

## Wrzucanie zmian na GitHub

1. Zip ze zmianami wrzucić do głównego folderu repo (Add file, Upload files), bez rozpakowywania.
2. `.github/workflows/wgraj-zip.yml` rozpakowuje go na miejsce, kasuje pliki z listy `USUN.txt` i sam zip.
3. Zielony znaczek w zakładce Actions znaczy, że wszystko jest w repo. Vercel buduje wtedy nową wersję.

Plików z `.github/workflows/` automat nie może zmieniać, takie trzeba wrzucić ręcznie.

## O czym pamiętać

- Kluczy przedmiotów, strojów, zadań, map, wysp, kompanów i diamentów nie zmienia się po starcie gry, bo są w zapisach graczy. Zmienia się `name`.
- Biblioteka na stronie jest zamknięta do pierwszej prawdziwej zawartości: `LIBRARY_OPEN` w `web/src/site.ts`. Dane bierze sama z gry przy budowaniu.
- `CREDITS.md` to strona `/credits/` z autorami grafik, które są jeszcze na stronie głównej.
- Klucz Supabase w kodzie jest publiczny z założenia. Tajny klucz nigdy nie trafia do repo.
