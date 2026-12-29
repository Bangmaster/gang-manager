# VERSION GATE — usunięcie paska „ⓘ wersja”

## Produkcja aktywna — 29.12.2026 (odbiór właściciela otwarty)
- Decyzja właściciela: pasek „ⓘ wersja” na dole przeszkadza, „Wywal całkiem” (bez przenoszenia diagnostyki do ⚙). Zgoda „Wdrażaj” na SHA `649e370e8db3e49544e6f79496b80dc6d012af6e`.
- Przyczyna: pasek był renderowany w `src/VersionGate.js` pod aplikacją o wysokości 100dvh i wydłużał stronę o 76 px, więc przewijał się cały dokument.
- Zmiana: usunięty pasek i jego stan `details`. Wykrywanie wersji, blokady zapisu, komunikat odroczenia i okno „Dostępna aktualizacja FAMILY” bez zmian. Diagnostyka i pomiary wydajności dostępne już tylko w oknie aktualizacji.
- Zakres: 5 plików — `src/VersionGate.js`, `vercel.json` (wyłączone preview gałęzi), allowlista gałęzi w `firestore-emulator.yml`, `tests/version-browser.test.mjs`, `tests/event-v4-lab-browser.test.mjs`.
- Gałąź `fix/remove-version-bar`; main fast-forward `bf7cf31e811431c62088f8489be1ffd576cc4842` → `649e370e8db3e49544e6f79496b80dc6d012af6e`, bez force.
- CI kandydata 52489698748: 1032/1032 PASS. Osobne CI main 52499058277: 1032/1032 PASS (789 unit, 174 emulator, 1 version-browser, 66 browser, 2 pozostałe zestawy po 1). Zero fail/skip/cancelled w wykonanych zestawach.
- Test regresji: 320/360/393/430 px, zastępczy kontener 100dvh; lokalnie stary kod 76 px nadmiaru (FAIL), nowy PASS.
- Vercel `dpl_GL22ikuxKw4cLUyDyuT5U5JXuW3w` READY, production, zgodny SHA, alias gang-manager-beta.vercel.app potwierdzony. Poprzedni deployment `dpl_9zJTVShyBEDR9bgJ8cD1TR4C4eqq` (powrót).
- `/version.json` HTTP 200, no-store, ID `aafe0770-6879-4d7e-a5dc-86b4c45bca4e` → `9fb8357d-3541-4de0-8c9d-d640bd0c83e0`. Brak błędów runtime Vercel w ostatniej godzinie; nie dowodzi braku błędów w przeglądarkach.
- Ograniczenia: prawdziwy ekran po zalogowaniu niesprawdzony (wymaga bazy). `tests/event-v4-lab-browser.test.mjs` zmieniony, ale nie uruchomiony: w CI działa tylko na wybranych gałęziach EVENT; sprawdzona wyłącznie składnia. Ekran logowania ma osobny nadmiar 40 px (padding przy 100vh), istniał wcześniej i nie był ruszany.
- Bez zmian Firebase, danych, reguł i algorytmów. MASTER_CONTEXT niezaktualizowany.
- Następne: potwierdzenie właściciela na telefonie (COMMAND przewinięty do końca), potem delta do MASTER_CONTEXT.

## Zamknięcie etapu — 29.12.2026
- Właściciel potwierdził działanie na produkcji: „No i elegancko działa”. Odbiór ogólny; nie jest to osobne potwierdzenie okna aktualizacji ani każdego widoku.
- ETAP ZAKOŃCZONY. Produkcja `649e370e8db3e49544e6f79496b80dc6d012af6e`. Otwarte, niezlecone: nadmiar 40 px na ekranie logowania.
