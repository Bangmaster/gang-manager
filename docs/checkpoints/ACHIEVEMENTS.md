# FAMILY Osiągnięcia – osobna zakładka

## 28.12.2026 — koncepcja, implementacja i CI kandydata, przed odbiorem właściciela
- Właściciel: osobna zakładka dla wszystkich członków, układ ma być czytelny i w stylu aplikacji. Zaakceptował makietę („wypasik podoba mi się”) i start budowy („Dzialaj”). Brak zgody na produkcję.
- Baza main be9a4e0db754cea445204d10555473f93f2577db (zgodny z MASTER_CONTEXT, sprawdzony ponownie po CI). Kandydat feature/family-achievements ace3f5e823418742a0c04bfcea04d8daa6eca5d3, tree 896b4c03ae0383b004f5cf0ca6236850b6288d11, 1 commit, 17 plików, guard Vercel=false.
- Zakres: nowe src/FamilyAchievements.jsx, familyAchievements.mjs, familyAchievements.css. Zakładka „Osiągnięcia” (id osiagniecia) zaraz po Danych gangu, wszystkie role. Działy: Moje (10 odznak, próg po dotknięciu, najbliższy awans), Gracze (ranking liczby progów, rozwijane odznaki, wejście do kartoteki), Rekordy (HALL OF FAME + 6 trofeów + archiwum), Tygodnik (strzałki i wybór tygodnia, TOP 3, kopiowanie).
- Kafle HALL OF FAME i FAMILY V5 usunięte z DANYCH (przeniesione, nie skopiowane). LEGACY i Gablota/INTELLIGENCE w kartotece bez zmian; FAMILY INTELLIGENCE zostaje w DANYCH. Alert HALL OF FAME w COMMAND prowadzi do nowej zakładki.
- Dane: te same buildFamilyV5 i buildLeadership. Jedyna zmiana obliczeń: dodatkowe pole tygodnia `top` (min. 3 poprawne wpisy, jak dotychczasowy bohater; remisy ex aequo). „Najbliżej awansu” tylko dla sum; seria, rekord i Feniks pominięte, bo mogą spaść lub się wyzerować. Dokładny Feniks nadal tylko własny/kierownictwo. Konto bez kartoteki startuje w dziale Gracze. Brak zmian Firebase, API, workerów i zależności.
- Testy: CI 52363051450 SUCCESS na exact SHA: 770 unit + 174 emulator + 65 browser + 1 version + 2 offline = 1012/1012, 0 FAIL/SKIP. 7 nowych testów jednostkowych, test V5 mobile przepisany na nową zakładkę, liczba zakładek 5 (członek) / 13 (kierownictwo).
- Tester offline: preview/family-achievements-tester 572e937e3cb8319c819bbf36fd1f4427a3f57fda (parent = kandydat, src identyczne, guard Vercel=false, nie scalać). FAMILY-OSIAGNIECIA-TESTER.html, 469454 B, SHA256 dfb0b74e5459f940501629c0f1f9cd09afb6e1405edfff2ac7bac6d879d3fa4d. Lokalny Chromium 1/1 PASS: 320/360/393/430 px, stany pełny/niepełny/pusty/ładowanie, 7 motywów, zero sieci i błędów JS. Dane syntetyczne; tester nie zastępuje backendu ani uprawnień.
- Ograniczenia: odznaki nie są zapisywane na stałe; nie sprawdzano na realnych danych gangu.
- TOKEN METER: brak odczytów. ENV: Node 22 lokalnie, CI Node 24; lokalny Chromium działa.
- Następne: odbiór testera na telefonie, potem HIGH i zgoda na exact SHA; przed wydaniem ponownie sprawdzić main.

## 28.12.2026 20:13–20:20 — zgoda właściciela, wydanie na produkcję i main CI
- Właściciel po otrzymaniu testera i exact SHA: „Ok pasuje wdrażaj”. Main sprawdzony ponownie tuż przed wydaniem (be9a4e0…, bez zmian), fast-forward bez force do ace3f5e823418742a0c04bfcea04d8daa6eca5d3.
- Niezależna regresja MAIN 52366211684 SUCCESS: 770 unit + 174 emulator + 65 browser + 1 version + 2 offline = 1012/1012, 0 FAIL/SKIP. Nie sumować z CI kandydata 52363051450.
- Vercel dpl_3qw3si41m8P22rHqAFfBfxX5ZMD6 READY, production/main, SHA zgodny, alias gang-manager-beta.vercel.app, aliasError null. HTTP 200 / i /version.json (no-store), UUID 925e9312-b24d-4c14-b141-7d69f4581c65 zgodny w bundle main.213b1d6e.js; teksty nowej zakładki obecne. Brak zarejestrowanych błędów runtime w ostatniej godzinie (krótkie okno, bez błędów przeglądarki).
- Punkt powrotu tylko za zgodą: dpl_8ksBnUXFLnjNLJenNVyX8zsZAAdw, SHA be9a4e0db754cea445204d10555473f93f2577db.
- Nie sprawdzono: zalogowanych widoków z realnymi danymi, ról na produkcji ani komunikatu aktualizacji na telefonie. Bez zmian danych i reguł Firebase. Tryb wydania nie został potwierdzony przez właściciela (sugerowano HIGH). TOKEN METER: brak odczytów.
- Następne: odbiór produkcji przez właściciela na telefonie, potem MASTER_CONTEXT (delta ACHIEVEMENTS.md).

## 28.12.2026 20:20 — odbiór produkcji
- Właściciel: „Ok działa bez zarzutów”. Odbiór ogólny, nie osobne potwierdzenie każdego działu, roli ani komunikatu aktualizacji. Etap zamknięty. TOKEN METER: brak odczytów w całym etapie.

## 29.12.2026 — REKORDY z WALKI, kandydat przed progami odznak i pełnym CI
- Właściciel: rekordów za mało, na produkcji widoczny tylko Kolekcjoner; "Nie musimy pomijać żadnych graczy sekcja walki to wiarygodny odczyt statystyk". Po testerze: progi odznak zwiększyć adekwatnie do wyników gangu, "a tak to wszytsko git". Zgoda na gałąź, pełne testy i checkpoint; brak zgody na produkcję.
- Diagnoza: leadershipAwards odrzuca gracza z choć jednym wpisem z dwóch screenów, niepewnym odczytem lub brakiem DMG (invalid>0); błąd całej walki wstrzymuje cały ranking (excluded>0). Odtworzone na danych syntetycznych. Na produkcji nie było komunikatu o wstrzymaniu, więc pasuje pierwszy przypadek; konkretne flagi prawdziwych danych niepotwierdzone.
- Baza main fa106d8772dce0781422a701eb58c4868fa3bf28 (produkcja odebrana). Kandydat feature/family-records 27f2251de6675e8f25d28749a57c664da0254d14, 3 commity, guard Vercel=false, dopisany do listy CI. Bez zmian Firebase, danych, API, workerów i zależności.
- Zakres: nowy src/familyRecords.mjs liczy z buildWarStatistics (to samo źródło co WALKI). Rekordy mają działy Gracze (15 kategorii, TOP 3 i TOP 10), Gang (7 zestawień ze wszystkich sezonów) i Sezony. Bez minimum walk dla średniej i frekwencji, obok widać próbkę. Brak DMG nie jest zerem. Nieczytelne lub sprzeczne całe walki pominięte i policzone w komunikacie. Dawne nicki dokładnie z zapisu, bez łączenia z kontami. Zastępuje Hall of Fame i 6 trofeów w tej zakładce.
- Bez zmian: odznaki, Tygodnik, LEGACY w kartotece; alert HALL OF FAME w COMMAND i BOSS ASSISTANT nadal na dawnych, surowszych zasadach, więc mogą wskazać kogoś innego niż Rekordy.
- Testy lokalne (Node 22): 783/783 unit, build CI=true bez ostrzeżeń; celowane przeglądarkowe 4/4 (Osiągnięcia, Leadership, 2× COMMAND) przed ostatnią poprawką CSS zawijania długich nazw walk. Pełne CI GitHub dla tego kandydata NIEWYKONANE: po wypchnięciu gałęzi nie pojawił się przebieg, przyczyna nieustalona.
- Tester: preview/family-records-tester c29fd534edf8c41cdcf4c5b2530a54434f402151 (NIGDY nie scalać), guard Vercel=false. FAMILY-REKORDY-TESTER.html 545546 B, SHA256 91b032e2ba36b9eb2fbfa49ff22ed9df212154bfc3d547ef44ca7d308e0d5ba4, autotest 1/1 PASS, 4 szerokości, wszystkie motywy.
- REAL DATA: FAMILY-PROGI-Z-BACKUPU.html 394534 B, SHA256 3534f4ae331dd16b03623e6fff56758cf1069b4fc93d8b05f99152e93f16b8e6. Właściciel wczytuje backup offline (CSP connect-src none, bez zapisu), widzi swoje Rekordy, zgodność sum DMG i propozycje progów; na czat wkleja tylko zbiorcze liczby bez nicków. Test 2/2 PASS na danych syntetycznych.
- Progi: dzisiejsze Egzekutor legenda 5M i Niszczyciel legenda 100M przy rekordzie historii 633,09M ze screena właściciela. Propozycja liczona z zakończonych sezonów (ok. 75% / 50% / 20% / najlepsi), nigdy niżej niż dziś, Feniks bez zmian. Do uzgodnienia: ostateczne liczby i liczenie odznak z WALKI jak Rekordy. Po podniesieniu progów część graczy straci obecne odznaki.
- TOKEN METER: brak odczytów w tym etapie.
- Następne: podsumowanie od właściciela, progi, nowy SHA, pełne CI kandydata, odbiór, osobna zgoda na exact SHA. MASTER_CONTEXT po wydaniu i odbiorze.
