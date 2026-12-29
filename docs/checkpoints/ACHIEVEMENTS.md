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

## 29.12.2026 — progi odznak pod wyniki gangu, pełne CI kandydata PASS, przed odbiorem
- Kandydat feature/family-records 6873421b580efa71f5d30252d766b6fe99e767b5 (4 commity od main fa106d8772dce0781422a701eb58c4868fa3bf28) zastępuje 27f2251. CI 52415332688 SUCCESS na exact SHA: 1028/1028 PASS (785 unit, 174 emulator, 66 browser, 1 version, 2 offline), 0 FAIL/SKIP. Brak przebiegu dla 27f2251 pozostaje niewyjaśniony.
- REAL DATA, anonimowe podsumowanie właściciela z backupu: 17 graczy w kartotece, 28 walk teraz, 7 archiwów (2, 34, 30, 26, 32, 32, 30 walk). Sumy DMG zgodne z zapisami walk, 0 pominiętych walk, ranking DMG dawniej 0 graczy, teraz 20. Potwierdza diagnozę wycinania graczy.
- Odejście od wcześniejszej zasady "nigdy niżej": pełny sezon ma 26–34 walk, więc legendy 100 walk, 40 serii i 60 wygranych były nieosiągalne w sezonie; obniżone. DMG i pozostałe podniesione. Archiwum z 2 walkami pominięte przy ustalaniu skali.
- Nowe progi: Wojownik 10/18/25/30; Niezłomny 5/10/20/28; Niszczyciel 50M/150M/400M/1 mld; Egzekutor 20M/60M/150M/300M; Zwycięzca 8/15/20/25; Elita 1/3/6/10; Kolekcjoner 2/3/4/6; Skarbiec 300/450/600/900; Mistrz talii 3/6/10/15 bez zmian; Feniks 25/75/200/500%.
- Odznaki (także LEGACY w kartotece) liczone z buildWarStatistics jak WALKI i Rekordy, według zapisanego nicku; rozbieżne ID i konflikty odczytu nie wycinają gracza. Podjęte z zasady właściciela o wiarygodności WALKI, zgłoszone mu, bez osobnego potwierdzenia. Testy V5 pilnujące dawnego wycinania zmienione na wynik WALKI; Tygodnik i jego testy bez zmian.
- Ograniczenia: Tygodnik, alert COMMAND i BOSS ASSISTANT nadal na surowszych zasadach, więc suma tygodnia może różnić się od Rekordów. Elita: w bieżącym sezonie 0 ważnych walk przy 28 zapisanych, więc nikt jej teraz nie zdobędzie; do decyzji zamiana na miejsca w TOP 3. Feniks zależy od etapu sezonu.
- Testery: preview/family-records-tester 6b1f27f32feb48d304f4ce3cf1b9b8d72b64d192 (NIGDY nie scalać), src identyczne z kandydatem. FAMILY-REKORDY-TESTER.html SHA256 5bb492f2ac69eb7dc30aafbacc7dd81a79b53a734cfc2b8a411fa670f785a11a; FAMILY-PROGI-Z-BACKUPU.html SHA256 b6c7d2a78c3af5f5598dcfa99d8fd790b5c9635de15aa376ac46dc1aba2572bf. Autotesty 3/3 PASS.
- Następne: odbiór właściciela (tester i backup), decyzje Elita i Tygodnik, potem osobna zgoda na exact SHA, ponowne sprawdzenie main, wydanie, CI main. TOKEN METER: brak odczytów.

## 29.12.2026 — Elita za TOP 3 i Tygodnik z WALKI, pełne CI PASS, przed odbiorem
- Właściciel zaakceptował obie zmiany ("Ok działaj"). Brak zgody na produkcję.
- Kandydat feature/family-records 46438c9ab0dc9fd28b0d948ae0b07e6ebfb21779 (5 commitów od main fa106d8772dce0781422a701eb58c4868fa3bf28, main bez zmian) zastępuje 6873421. Bez zmian Firebase, danych, API i zależności.
- Elita: miejsca w TOP 3 walki, progi 1/5/10/20, zamiast ważnych walk. Remisy dzielą miejsce, 0 DMG nie daje miejsca. Ta sama wartość w odznakach i Rekordach. Progi dobrane bez rozkładu z prawdziwych danych, do sprawdzenia przez właściciela na backupie.
- Tygodnik: te same zapisy i ta sama lista sezonów co Rekordy (nowy src/familySeasons.mjs). Usunięte minimum 3 wpisów w zestawieniu i dawne wycinanie wierszy. Progres nadal 5 vs 5. Brak DMG nie jest zerem i jest oznaczony. Jeden nieczytelny zapis walki nie ukrywa już całego dawnego sezonu. Zastępuje wcześniejszy zapis o Tygodniku na surowszych zasadach.
- Bez zmian: alert HALL OF FAME w COMMAND i BOSS ASSISTANT nadal na surowszych zasadach, mogą wskazać kogoś innego niż Rekordy.
- CI 52471110281 na exact SHA: próba 1 zadanie browser anulowane po limicie 15 min, zawisł tests/war-identity-lab-browser.test.mjs (przyczyna nieustalona, plik i moduł tożsamości bez zmian w kandydacie); lokalnie pełny zestaw browser 66/66. Próba 2 (tylko zadanie browser) SUCCESS w ok. 6 min. Wynik: 1030/1030 PASS (787 unit, 174 emulator, 66 browser, 1 version, 2 offline), 0 FAIL/SKIP. Obserwować, czy zawieszenie wraca.
- Testery: preview/family-records-tester 71e6d1a900573daf775d38f2229243df34a47743 (NIGDY nie scalać). FAMILY-REKORDY-TESTER.html SHA256 721aa66b3fa173997d9b435c658bab33a1bff4b4b3ad3888706fb55699ffcb4b; FAMILY-PROGI-Z-BACKUPU.html SHA256 a7fe16afec839bcfcedf3ac847b8897d43082101e05a81c5f0a01396f3479285 (sprawdza też sumę Tygodnika). Autotesty 3/3 PASS.
- Następne: odbiór właściciela na testerze i backupie, osobna zgoda na exact SHA, wydanie, CI main, weryfikacja Vercel. TOKEN METER: brak odczytów.

## 29.12.2026 — COMMAND i kartoteka na zapisach z WALKI, pełne CI PASS, przed zgodą na wydanie
- Właściciel: wkleił podsumowanie v3 i poprosił "przy okazji zrób też poprawki w command". Brak zgody na produkcję.
- Kandydat feature/family-records bf7cf31e811431c62088f8489be1ffd576cc4842 (6 commitów od main fa106d8772dce0781422a701eb58c4868fa3bf28, main bez zmian) zastępuje 46438c9. Bez zmian Firebase, danych, API i zależności.
- COMMAND: alert HALL OF FAME podaje Don Family i liczbę wyróżnień sezonu; wyróżnienia tygodnia i sezonu (Don, Egzekutor, Niezłomny, Feniks) to pierwsze miejsca z Rekordów i Tygodnika. Niezłomny jako tytuł nadal od 5 walk. Były gracz może mieć tytuł, ale bez wejścia do kartoteki. Zastępuje zapisy o surowszych zasadach w COMMAND i BOSS ASSISTANT.
- Kartoteka, Gablota/INTELLIGENCE 2.0: wyróżnienia i forma bojowa z tych samych zapisów. Dodane przez Claude, bo wyróżnienie w COMMAND prowadzi do kartoteki.
- Bez zmian: ranking wzrostu LVL i jego zabezpieczenia, priorytet DMG/LVL, FAMILY INTELLIGENCE. Dwa testy BOSS pilnujące wycinania z wyróżnień zmienione na zasadę WALKI, asercje LVL zachowane.
- REAL DATA v3 (anonimowe): sumy DMG Rekordów i Tygodnika zgodne z zapisami walk, 0 pominiętych walk. Elita 1/5/10/20 daje teraz 19/8/2/0 osób, w archiwach legenda łącznie 1. Progi bez zmian.
- CI 52477934203 SUCCESS na exact SHA, za pierwszym razem: 1032/1032 PASS (789 unit, 174 emulator, 66 browser, 1 version, 2 offline), 0 FAIL/SKIP. Zawieszenie testu tożsamości nie wróciło.
- Testery: preview/family-records-tester f6ae32344804a57f6644d8afa5bd5e43c8971a6e (NIGDY nie scalać). FAMILY-REKORDY-TESTER.html SHA256 898fcc11e0faeb880916a9a5582465cfa84474ddd35e054b42c7ae72a5039999; FAMILY-PROGI-Z-BACKUPU.html SHA256 4ff1153011980b8102d7a1fdae99dd1b94f7cf0bb73799a0fa46a7a13879ed95, nowa zakładka COMMAND. Autotesty 3/3 PASS.
- Następne: odbiór właściciela, osobna zgoda na exact SHA, wydanie, CI main, weryfikacja Vercel, potem MASTER_CONTEXT. TOKEN METER: brak odczytów.

## 29.12.2026 — REKORDY / PROGI / COMMAND wydane na produkcję, przed odbiorem właściciela
- Zgoda właściciela na bf7cf31: "Ok git wdrazaj". Main fast-forward fa106d8772dce0781422a701eb58c4868fa3bf28 → bf7cf31e811431c62088f8489be1ffd576cc4842, tree 3283671040e3c4ef99419d0c44d14db5061614fb, bez force.
- Vercel dpl_9zJTVShyBEDR9bgJ8cD1TR4C4eqq READY production, alias gang-manager-beta.vercel.app, SHA zgodny, aliasError null. Strona główna i version.json HTTP 200, UUID aafe0770-6879-4d7e-a5dc-86b4c45bca4e (poprzedni 8c2f9f91-b0d4-4693-a83a-94af2505c4aa), no-store. Produkcyjny plik JS zawiera nowe działy, dawny komunikat o wstrzymanym rankingu zniknął.
- CI MAIN 52479287280 SUCCESS na exact SHA, próba 1: 1032/1032 PASS (789 unit, 174 emulator, 66 browser, 1 version, 2 offline), 0 FAIL/SKIP. Kandydat osobno 52477934203: 1032/1032. Nie sumować.
- Brak zarejestrowanych błędów runtime w godzinie wokół wdrożenia (krótkie okno, bez błędów przeglądarki).
- Punkt powrotu tylko za zgodą: dpl_39RyCmtZ1VuPwrjtFffRKTgfyQBy, SHA fa106d8772dce0781422a701eb58c4868fa3bf28.
- Nie sprawdzano zalogowanej produkcji ani samoczynnej aktualizacji na telefonie; to część odbioru właściciela.
- Następne: odbiór właściciela, potem pełny MASTER_CONTEXT. TOKEN METER: brak odczytów.

## 29.12.2026 — REKORDY / PROGI / COMMAND odebrane przez właściciela
- Odbiór ogólny po wydaniu bf7cf31e811431c62088f8489be1ffd576cc4842: „Ok działa”. Poszczególnych punktów listy sprawdzenia (samoczynna aktualizacja, Rekordy, odznaki, Tygodnik, COMMAND) właściciel nie potwierdzał osobno.
- Etap zakończony. Otwarte: obserwować, czy wraca zawieszenie testu war-identity-lab-browser; globalne Rules Firestore allow true. Brak rozpoczętych prac.
