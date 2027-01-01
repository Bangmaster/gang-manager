# FAMILY V4 — tabelka FAIR TRADE dla zwykłych wymian (złote/diamentowe)

## 27.12.2026 — implementacja i pełne CI na gałęzi testowej
Zgody właściciela: taka sama tabelka jak w EVENT V4, dotycząca wybranej wymiany (złote albo diamentowe), osobne liczniki, gałąź testowa z dodatkowym zapisem w Firebase ("lecimy", po zapowiedzi poziomu HIGH). Brak zgody na scalenie, wdrożenie i realne dane.

### Refy
- main fcff18dbe51e853a65c580e444c33daa5dfdd5c6 (na produkcji: dpl_DB6QfmpJNL3GNQn6kSum7Ge7JvnH READY wg listy Vercel; MASTER_CONTEXT opisuje starsze 45b1e76).
- feature/ordinary-fair-table 734ae16683ecd8b09301bbd243e606f55f689541 (2 commity nad main). Vercel guard false; na liście 6 ostatnich wdrożeń brak wdrożenia tej gałęzi.

### Zakres
- src/ordinaryFairHistory.mjs (nowy), src/OrdinaryFairTable.jsx (nowy), TradeV4Preview/TradeV4Live, App.js (przekazanie historii), firebase.js.
- Publikacja V4 i klasyczna zapisuje fairRound (sezon, ID i nicki możliwych odbiorców danego rodzaju); archiwum zamknięcia i resetu je zachowuje. Zapis klasyczny czyta dodatkowo dokument sezonów w transakcji. Reguł Firebase nie zmieniano. Przydział kart i silniki bez zmian.
- Tabelka: admin, strategia BALANCED. Braki łącznie z podziałem zł./diamenty, dostępne karty wybranego rodzaju, cel 4 przy 5–6 brakach, licznik bez kart, wynik po porównaniu. Wiersze: licznik > 0 lub do 6 braków; pomija graczy bez braków wybranego rodzaju.

### Decyzje techniczne i ograniczenia
- Licznik rusza od pierwszej nowej zakończonej wymiany danego rodzaju z potwierdzoną wysyłką. Stare rundy nie są odtwarzane.
- Runda bez fairRound (np. ze starej wersji aplikacji) zeruje zliczanie przed nią, zamiast zgadywać. Zmiana nicku zeruje licznik tego gracza.
- Nie wymaga potwierdzania ciągłości członkostwa (inaczej niż EVENT): każda runda zapisuje ID i nick.
- "Dostępne karty" = ktoś ma duplikat; nie gwarantuje przydziału (jedna wysyłka na dawcę).

### Testy
- CI run 52179563987 na 734ae166, próba 2 SUCCESS: integration 742 unit + 172 emulator, browser 68 (1+65+1+1); 0 fail/skip/cancel.
- Próba 1 tego runu: browser 1 FAIL tests/calendar-mobile.test.mjs:34 (znana niestabilność z 26.12, pliki kalendarza bez zmian); ponowiono tylko nieudane zadanie.
- Wcześniejszy run 52178743600 (7c6f7e4): integration FAIL — brak przepisania importu nowego modułu w harnessie emulatora; naprawione w 734ae166.
- Lokalnie: widok 320/360/393/430 px bez przewijania w poziomie i błędów JS (dane syntetyczne). Emulator lokalnie niedostępny (pobranie zablokowane), wykonany w CI.
- TOKEN METER: brak odczytów dla tego etapu.

### Następne
Odbiór wyglądu przez właściciela. Opcjonalnie tester HTML. Scalenie i wdrożenie tylko po zgodzie na konkretny SHA, potem MASTER_CONTEXT.

## 27.12.2026 ok. 23:30–23:40 CET — wdrożenie produkcyjne
- Zgoda właściciela "No to wdrażaj" na pytanie o scalenie i wdrożenie 734ae16.
- main: fast-forward fcff18dbe51e853a65c580e444c33daa5dfdd5c6 -> 734ae16683ecd8b09301bbd243e606f55f689541, bez force.
- Vercel: dpl_FvWKCmTTnYNjGZEdQHWYyaWe7Uv2, target production, READY, exact SHA; alias gang-manager-beta.vercel.app przypięty.
- version.json id a5d8de96-ab32-4f59-a7d5-c047b8ce4b49 zgodny z ID w serwowanym main.7a4e7569.js; bundle zawiera tabelkę. Komunikatu aktualizacji na otwartej starej wersji nie testowano w przeglądarce.
- Regresja main: run 52181518737 SUCCESS za pierwszym razem, 982 PASS (742 unit + 172 emulator + 68 browser), 0 fail/skip/cancel.
- Błędy runtime Vercel (ostatnia 1h tuż po wdrożeniu): brak. To krótkie okno i nie obejmuje błędów w przeglądarce.
- Preview API smoke pominięty: api/ i server/ nie importują zmienionych modułów.
- Reguł Firebase nie zmieniano; realnych danych nie odczytywano. Punkt powrotu: poprzednia produkcja fcff18d (dpl_DB6QfmpJNL3GNQn6kSum7Ge7JvnH).

### Otwarte
- Odbiór właściciela w aplikacji (tabelka w V4 złote i diamentowe), potem pierwsza zakończona wymiana i sprawdzenie licznika.
- MASTER_CONTEXT do aktualizacji po odbiorze (obecny opisuje 45b1e76; od tego czasu także COMMAND/level growth z 07330d0..fcff18d).
- Gałęzie COMMAND 2.x wyszły z fcff18d: przed ich wydaniem uzgodnić z main 734ae16 i ponowić regresję.

## 27/28.12.2026 — poprawka: licznik ze starych wymian i lista od najbliższych kręgu
- Właściciel po wdrożeniu: tabelka działa, ale chce historii z dotychczasowych wymian i najbliższych zamknięcia kręgu; po opisie sposobu "Tak jak miało być działaj". Przyjęto kolejność od najbliższych kręgu (nie jak w EVENT). Brak zgody na wdrożenie tej poprawki.
- feature/ordinary-fair-table 57fa93aeff51e96c22bca0acc11a1c1f101810b7 (1 commit nad main 734ae16683ecd8b09301bbd243e606f55f689541). main i produkcja bez zmian.
- Rundy bez fairRound: liczone po nickach i potwierdzeniach, od pierwszego śladu gracza w sezonie (walki lub wymiany), oznaczone "≈". Uszkodzona lub nierozpoznana runda nadal zeruje liczenie przed nią.
- Lista: wszyscy z brakami wybranego rodzaju, rosnąco wg wszystkich braków; rozwijane brakujące karty i posiadacze duplikatów.
- Naprawa przy okazji: ręczne archiwizowanie (2 miejsca w App.js) zachowuje fairRound.
- Ograniczenia "≈": brak filtrów z dnia wymiany; zmiana nicku przerywa historię; gracz bez żadnego śladu w sezonie ma "brak historii".
- CI run 52185005264 SUCCESS za pierwszym razem: 746 unit + 172 emulator + 68 browser = 986 PASS, 0 fail/skip/cancel. Widok 320/360/393/430 px z rozwiniętymi listami bez przewijania w poziomie i błędów JS (dane syntetyczne). Realnych danych nie czytano; zgodność licznika z rzeczywistą historią niepotwierdzona.
- Następne: zgoda na exact SHA do wdrożenia, potem regresja main i weryfikacja Vercel; odbiór właściciela; MASTER_CONTEXT po odbiorze.

## 28.12.2026 — tabelka 1:1 jak w EVENT V4
- Właściciel: "Chyba jednak ma pokazywać tak samo jak w V4 event, ma być to samo i tak samo". Zastępuje kolejność i listę kart z 57fa93a. Brak zgody na wdrożenie.
- feature/ordinary-fair-table 3ef54b3bbc84c46992df2b6f8545f46ba9f85242; main i produkcja bez zmian (734ae16).
- Jak w EVENT: tytuł FAIR TRADE · SMART CIRCLE, tylko pomijani lub z 5–6 brakami, kolejność od najdłużej czekających, te same opisy wiersza. Usunięto "Czego brakuje".
- Świadome różnice: licznik per złote/diamentowe; "≈" dla starych wymian; brak gracza bez braków wybranego rodzaju; brak opisu SMART BALANCE (dotyczy algorytmu EVENT).
- CI run 52187136344 SUCCESS za pierwszym razem: 746 unit + 172 emulator + 68 browser = 986 PASS, 0 fail/skip/cancel. Widok 320/360/393/430 px bez przewijania w poziomie i błędów JS (dane syntetyczne).
- Następne: zgoda na exact SHA, wdrożenie, regresja main, weryfikacja Vercel, odbiór, MASTER_CONTEXT.

## 28.12.2026 — wdrożenie produkcyjne 3ef54b3
- Zgoda właściciela na pytanie o wdrożenie exact 3ef54b3: "Wdrażaj ziomek".
- main fast-forward 734ae16 → 3ef54b3bbc84c46992df2b6f8545f46ba9f85242, bez force.
- CI kandydata 52187136344 i osobny main 52188076555: po 986 PASS (746 unit + 172 emulator + 68 browser), 0 fail/skip/cancel, pierwsze próby.
- Vercel dpl_BqqvVxNZzHsvGbcRRzio2C2EShAF READY, alias gang-manager-beta.vercel.app; version.json 23cf0a88-dbe2-4267-8dae-1208eeea4597 (poprzednio a5d8de96); bundle main.96efe547.js zawiera nową tabelkę; brak błędów runtime (1h, tuż po wdrożeniu).
- Firebase dane/reguły bez zmian; api/server nie importują zmienionych plików. Okno aktualizacji na otwartej starej aplikacji niesprawdzone w przeglądarce.
- Rollback: 734ae16 (dpl_FvWKCmTTnYNjGZEdQHWYyaWe7Uv2).
- Następne: odbiór właściciela na telefonie (porównać licznik "≈" dla 2–3 graczy), potem MASTER_CONTEXT. Gałęzie COMMAND wymagają uzgodnienia z main 3ef54b3 przed wydaniem.

## 28.12.2026 ok. 00:35 CET — odbiór właściciela
- Po wdrożeniu 3ef54b3: "Ok git wszystko ok". Odbiór ogólny pozytywny; liczników "≈" dla konkretnych graczy osobno nie potwierdzano. Etap tabelki zamknięty, teraz SMART DOCS.

## 01.01.2027 — licznik od zera dla nowych i powracających, gałąź testowa po CI, przed zgodą na produkcję
- Zgłoszenie właściciela: Martur wrócił do gangu 2 dni wcześniej (przerwa 1–2 miesiące), a tabelka pokazała "≈ 8 bez kart". Decyzja: licznik ma startować od 0 po dodaniu kogokolwiek do składu; zgoda na gałąź testową i pełne testy. Brak zgody na wdrożenie.
- Przyczyna (z kodu, odtworzona na danych syntetycznych; danych produkcyjnych nie czytano): rundy bez fairRound liczono od pierwszego śladu nicku w sezonie, także sprzed odejścia gracza.
- Main/produkcja przy starcie: 92d6a864fb6b77541ed176600ae39c03fa33522e, bez zmian. Kandydat fix/fair-table-returning-members 1f83c4f75c2c40fbf11f1625ac693608730941f1, 1 commit nad main, 4 pliki, Vercel guard false.
- Działanie: ID członka dodanego w aplikacji to Date.now(), więc rundy sprzed tej chwili są pomijane. Bez rund po dodaniu: "0 bez kart" zamiast "brak historii". Gdy po dodaniu jest runda nieczytelna lub szacunkowa bez śladu gracza, zostaje "brak historii".
- Bez zmian: przydział kart, zapis danych, reguły, API, zależności, EVENT V4.
- Ograniczenia: krótkie ID z pierwszego składu nie niosą daty dodania; zmiana nicku istniejącego członka zachowuje stare ID, więc nie zeruje rund szacunkowych. Przy zerze gracz jest w tabelce tylko przy 5–6 brakach.
- Testy: CI 53137911137 SUCCESS, próba 1: 820 unit + 176 emulator + 78 browser (1+75+1+1) = 1074 PASS, 0 fail/skip/cancel. Build lokalny PASS. 3 nowe testy.
- Następne: zgoda na exact SHA, wdrożenie, osobna regresja main, weryfikacja Vercel, odbiór (licznik Martura), potem MASTER_CONTEXT.

## 01.01.2027 — licznik od zera wdrożony, przed odbiorem właściciela
- Zgoda właściciela „Wdrażaj” na exact 1f83c4f75c2c40fbf11f1625ac693608730941f1. Main fast-forward bez force z 92d6a864fb6b77541ed176600ae39c03fa33522e.
- Main CI 53138780928 SUCCESS, próba 1, na dokładnym SHA: 1074/1074 PASS, 0 fail/skip/cancel (osobny przebieg, nie sumować z kandydatem).
- Vercel Production READY dpl_8rx3wCEWfaCq1NeKCd3QEkDHpTVH, alias gang-manager-beta.vercel.app na tym wdrożeniu, version.json c550f422-411f-44bf-9ad0-366b42776c4f (poprzednio 30bdf184-0f40-42cd-a3f8-eb210048b6fc), strona główna HTTP 200. Punkt powrotu: dpl_GDAwjmJ58mmgXd1dwSsJjMdaqD8g (92d6a86).
- Bez zmian danych i reguł Firebase. Okna aktualizacji na otwartej starej aplikacji nie sprawdzano w przeglądarce.
- Oczekuje: odbiór właściciela (licznik Martura, złote i diamentowe osobno; potem dwaj powracający gracze), delta do MASTER_CONTEXT po odbiorze.

## 01.01.2027 ok. 13:57 CET — odbiór właściciela
- Po wdrożeniu 1f83c4f: „Ok Martur zniknął z tej tabelki”. Zgłoszony błąd usunięty na produkcji; nie podano, czy sprawdzono osobno złote i diamentowe.
- Oczekuje: sprawdzenie dwóch powracających graczy po dodaniu (zapowiedziani na 02.01.2027), delta licznika oraz Martur/Patros/Czubak do MASTER_CONTEXT.

## 01.01.2027 — ramka „Nic nie wyślą” (brak duplikatów), gałąź testowa po CI, przed zgodą na produkcję
- Potrzeba właściciela: widzieć, kto nie ma duplikatów do wysłania, żeby wyłączyć go z odbioru („nieuczciwie wobec innych”). Zaakceptowano opisany układ i gałąź testową dla złotych i diamentowych. Brak zgody na wdrożenie; EVENT odłożony.
- Baza main/produkcja 1f83c4f75c2c40fbf11f1625ac693608730941f1, bez zmian. Kandydat feature/fair-table-no-duplicates 674690eda8231f1fc4c67fad4132e737dd244989, 1 commit, 10 plików, Vercel guard false, 0 wdrożeń.
- Działanie (tylko admin, każda strategia): ramka nad FAIR TRADE. Czerwony: zero duplikatów wybranego rodzaju. Pomarańczowy: ma duplikaty, lecz nikt w składzie ich nie potrzebuje. Przycisk „Wyłącz z odbioru”/„Przywróć” przełącza istniejący filtr Odbiorca. Znaczek także w wierszu FAIR TRADE. Gracz bez braków danego rodzaju nie jest pokazywany.
- Decyzje: nic nie wyłącza się samo; ocena względem całego składu, więc wyłączenie jednej osoby nie zmienia oznaczeń innych. Filtr jak dotąd nie jest zapisywany i osobny dla złotych i diamentowych.
- Bez zmian: silniki przydziału, zapis danych, Firebase, API, zależności.
- Ograniczenia: opiera się na kartach zaznaczonych w aplikacji; nieaktualne dane dają fałszywe oznaczenie. Nowy gracz bez kart będzie czerwony.
- Testy: CI 53153015563 SUCCESS, próba 1: 824 unit + 176 emulator + 79 browser (1+76+1+1) = 1079 PASS, 0 fail/skip/cancel. Nowe: 4 jednostkowe, 1 przeglądarkowy (320/360/393/430 px, prawdziwe przeliczenie V1/V4: wyłączony gracz dostaje 0 kart). Dane syntetyczne.
- Następne: odbiór wyglądu, zgoda na exact SHA, wdrożenie, regresja main, Vercel.

## 01.01.2027 — ramka „Nic nie wyślą” wdrożona, przed odbiorem właściciela
- Zgoda właściciela „Wdrazaj” na exact 674690eda8231f1fc4c67fad4132e737dd244989. Main fast-forward bez force z 1f83c4f75c2c40fbf11f1625ac693608730941f1.
- Main CI 53153944554 SUCCESS, próba 1, na dokładnym SHA: 1079/1079 PASS, 0 fail/skip/cancel (osobny przebieg, nie sumować z kandydatem).
- Vercel Production READY dpl_6i76JiytmX8ieMTGkFxvGjHMSvVs, alias gang-manager-beta.vercel.app na tym wdrożeniu, version.json 3e90d305-b124-4609-b4c5-3937d2fbf643 (poprzednio c550f422-411f-44bf-9ad0-366b42776c4f), strona główna HTTP 200, brak błędów runtime w oknie 1 h. Punkt powrotu: dpl_8rx3wCEWfaCq1NeKCd3QEkDHpTVH (1f83c4f).
- Bez zmian danych i reguł Firebase. Okna aktualizacji na otwartej starej aplikacji nie sprawdzano w przeglądarce.
- Oczekuje: odbiór ramki na prawdziwych danych, powrót dwóch graczy, decyzja o EVENT, potem delty do MASTER_CONTEXT.

## 01.01.2027 — odbiór ramki złote/diamentowe; ramka w EVENT V4 na gałęzi testowej, przed zgodą na produkcję
- Odbiór właściciela po wdrożeniu 674690e: „Ok działa i chce to samo w event”. Brak zgody na wdrożenie wersji EVENT.
- Baza main/produkcja 674690eda8231f1fc4c67fad4132e737dd244989, bez zmian. Kandydat feature/event-no-duplicates 290802059e3a9cbe7b53cd3f37d7ee2b22275e9f, 1 commit, 9 plików, Vercel guard false, 0 wdrożeń.
- Działanie jak w zwykłym V4 (admin, nad FAIR TRADE, czerwony/pomarańczowy, przycisk przełącza istniejący filtr Odbiorca, znaczek w FAIR TRADE). Różnice EVENT: liczą się wszystkie rodzaje kart, ale tylko z talii włączonych w filtrach; użycie przycisku kasuje gotowy podgląd, trzeba wygenerować go ponownie (jak przy innych filtrach EVENT).
- Wspólna logika src/ordinaryDonorCheck.mjs i komponent OrdinaryDonorCheck.jsx. Bez zmian: silnik i worker EVENT, publikacja, zapis danych, Firebase, API, zależności.
- Testy: CI 53157524795 SUCCESS, próba 1: 825 unit + 176 emulator + 80 browser (1+77+1+1) = 1081 PASS, 0 fail/skip/cancel. Nowe: 1 jednostkowy, 1 przeglądarkowy (320/360/393/430 px, prawdziwy worker EVENT: 2 karty przed wyłączeniem, 0 po). Dane syntetyczne.
- Następne: zgoda na exact SHA, wdrożenie, regresja main, Vercel, odbiór.

## 01.01.2027 — ramka „Nic nie wyślą” w EVENT V4 wdrożona, przed odbiorem właściciela
- Zgoda właściciela „Wdrażaj” na exact 290802059e3a9cbe7b53cd3f37d7ee2b22275e9f. Main fast-forward bez force z 674690eda8231f1fc4c67fad4132e737dd244989.
- Main CI 53159338515 SUCCESS, próba 1, na dokładnym SHA: 1081/1081 PASS, 0 fail/skip/cancel (osobny przebieg, nie sumować z kandydatem).
- Vercel Production READY dpl_AGBnmDTvAx2z8XpbXmmdufdgY861, alias gang-manager-beta.vercel.app na tym wdrożeniu, version.json 1039f6ce-0ead-4a4f-afac-cffed84cb4e2 (poprzednio 3e90d305-b124-4609-b4c5-3937d2fbf643), strona główna HTTP 200, brak błędów runtime w oknie 1 h. Punkt powrotu: dpl_6i76JiytmX8ieMTGkFxvGjHMSvVs (674690e).
- Bez zmian danych i reguł Firebase. Okna aktualizacji na otwartej starej aplikacji nie sprawdzano w przeglądarce.
- Oczekuje: odbiór EVENT, powrót dwóch graczy (licznik od zera), potem delty do MASTER_CONTEXT: licznik, obie ramki, Martur/Patros/Czubak.
