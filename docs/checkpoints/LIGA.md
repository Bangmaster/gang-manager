# LIGA I RYWAL W WALKACH (checkpoint)

## 30.12.2026 — koncepcja zaakceptowana, bez kodu
- Cel: screen ligi (RANKING, BITWY) daje rywala w WALKACH; dziś nazwa i numer walki wpisywane ręcznie.
- Decyzje właściciela: karta rywala dla wszystkich, w WALKACH ze skrótem w COMMAND; screeny raz dziennie po walce; zwiad DMG rywali w drugim etapie; kolejność najpierw byli członkowie, potem Liga; „Gangus radzi” z ostrymi, czarnymi tekstami.
- Uzgodnione zasady: rywal z terminarza po nazwie (herby się powtarzają), zawsze do zmiany ręcznej; brak ligi nie blokuje zapisu walki; zmiana nazwy gangu podpowiadana i potwierdzana, z zachowaniem historii; teksty gotowe, bez AI, o gangu, nie o konkretnej osobie; podsumowanie po walce i na koniec sezonu; „Podsumowanie sezonu” graczy bez zmian. Numer walki to „poprzedni + 1”, nie kolejka ligi.
- Audyt main `649e370`: `LigaView` zapisuje `ligSnapshots` wewnątrz pierwszego elementu `walki`; usunięcie tej walki usuwa ranking, a przy pustej liście zapis przepada mimo komunikatu o sukcesie. Potrzebne osobne miejsce w bazie.
- Obserwacje z gry (nie oficjalne reguły): korony decydują o miejscu, punkty przy remisie; punkty = wygrane dzielnice, 17 na walkę.
- Makieta: „Liga FAMILY, makieta” w artefaktach właściciela; ostateczny odbiór wyglądu niepotwierdzony.
- Następne: plan danych i zakres pierwszej wersji, potem gałąź testowa.

## 30.12.2026 — LIGA 1.0 na gałęzi testowej, HOLD przed odbiorem
- Gałąź `feature/liga`, kandydat `c1034f1d180019c5e80a27e804caa0ad4c1ca77b`, 1 commit od main `bad541b4099acb20d33d91bc4a6f9219b9e22997`. Vercel guard false, 0 wdrożeń.
- Dane: osobny dokument `gang/liga` (format v1, rewizja, sezony, gangi ze stałym ID i znanymi zapisami nazw, tabela na dzień, walki na dzień). Zapis transakcyjny po sprawdzeniu, konflikt rewizji odrzuca zapis; admin i zastępca (kontrola w aplikacji). Limit 700 KB. Walki zapisują się bez zmian formatu; powiązanie po nazwie. Pełny backup i kopia przed przywracaniem obejmują Ligę, zwykły auto-backup nie.
- Zakres: wspólny odczyt screenów RANKING i BITWY, podgląd z poprawkami przed zapisem, tabela, terminarz, karta następnego rywala dla wszystkich nad WALKAMI, skrót w COMMAND, podstawianie rywala, numeru i wyniku po wybraniu screenów walki, zmiana nazwy gangu i stare nazwy z jednorazowym potwierdzeniem i odłączaniem, „Gangus radzi” z gotowych tekstów. Ucięta nasza walka wyliczana tylko, gdy widać wszystkie pozostałe pary.
- Usunięto stary widok Ligi i jego zapis wewnątrz walk; dawne rankingi, jeśli są w bieżących walkach, widoczne do odczytu.
- Odłożone za wiedzą właściciela: podsumowanie sezonu ligi, zwiad DMG i moc rywala.
- Testy: CI 52642545085 na dokładnym SHA SUCCESS: 801 jednostkowych, 176 emulator, 73 przeglądarkowe, razem 1050, 0 FAIL/SKIP/CANCELLED. Lokalnie dodatkowo build CI=true PASS.
- Tester offline: gałąź `preview/liga-offline` `30f4bf2b496b6a50efdeb590564b3d5c2d5c8113` (NIE SCALAĆ), plik FAMILY-LIGA-TESTER.html, SHA256 68394f0f62c5c51731a6c7dfd3bc5882764456c4199291625f352f2334c5aebc, 533290 B; 320/360/393/430 px bez błędów JS i bez sieci.
- Niesprawdzone: prawdziwy odczyt AI ze screenów ligi (testy używają ręcznie przepisanych danych) i zapis nowego dokumentu przy regułach produkcyjnej bazy.
- Następne: odbiór testera, zgoda na dokładny SHA, wydanie, osobna regresja main, pierwszy prawdziwy import właściciela.

## 30.12.2026 — wydanie LIGA 1.0 na produkcję
- Odbiór testera i zgoda właściciela: „Wygląda git wdrazaj”, na `c1034f1d180019c5e80a27e804caa0ad4c1ca77b`. Main fast-forward z `bad541b4099acb20d33d91bc4a6f9219b9e22997`, bez force.
- Osobna pełna regresja main, CI 52644950969 na dokładnym SHA: 801 jednostkowych, 176 emulator, 73 przeglądarkowe, razem 1050, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_ivHeKcnXS1Pu1ALXpTWqCHePn9wG` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `7f4e3af7-11d0-4c0c-9827-444eac966678`, ten sam ID w dostarczonym JS. Brak błędów runtime w ostatniej godzinie.
- Czeka: pierwszy prawdziwy import właściciela (odczyt AI nazw, zapis `gang/liga` w produkcyjnej bazie). Uwaga na datę screenów zrobionych przed północą.
- Potem: poprawki po imporcie, podsumowanie sezonu ligi, zwiad DMG i moc rywala. MASTER_CONTEXT niezaktualizowany (byli członkowie i LIGA do włączenia po odbiorze).

## 30.12.2026 — LIGA 1.1: nazwy gangów i turnieje, HOLD przed zgodą
- Zgłoszenie właściciela: edycja podstawowych nazw gangów oraz walki turniejowe z gangami spoza ligi w trakcie sezonu.
- Gałąź `feature/liga-turnieje`, kandydat `b5e094fe57804e61f13c5b4318b2cd16181941ca`, 2 commity od main `c1034f1d180019c5e80a27e804caa0ad4c1ca77b`. Vercel guard false, 0 wdrożeń.
- Nazwy: admin i zastępca zmieniają nazwę w Lidze; dawne zapisy zostają, więc kolejne screeny i stare walki trafiają do tego samego gangu. Poprawka nazwy przy imporcie zapamiętuje też surowy odczyt.
- Turnieje: wybór „Turniej, gang spoza ligi” przy dodawaniu walki, usuwa podstawionego rywala i wynik ligi; oznaczanie starych walk przez „Turniej, spoza ligi”, cofanie; etykieta w historii. Lista turniejowych nazw jest w dokumencie Ligi (`turniej`), format zapisu walki bez zmian. Numeracja walk wspólna.
- Testy: CI 52647793620 na dokładnym SHA SUCCESS: 803 jednostkowe, 176 emulator, 73 przeglądarkowe, razem 1052, 0 FAIL/SKIP/CANCELLED. Lokalnie build CI=true PASS dla `c7936aa` (przed poprawką miejsca komunikatu).
- Ograniczenia: turniej rozpoznawany po nazwie, więc gang z ligi spotkany w turnieju nie może być tak oznaczony. Pierwszy prawdziwy import Ligi na produkcji nadal niepotwierdzony.
- Następne: zgoda na dokładny SHA i wydanie.

## 30.12.2026 — LIGA 1.1: turniej przy konkretnej walce (zastępuje kandydata b5e094f)
- Właściciel: w turnieju może trafić się gang z naszej ligi. Rozpoznawanie samą nazwą było niewystarczające; `b5e094f` nie wydano.
- Kandydat `feature/liga-turnieje` `46312dd2216b27b9d68d022a934391b857947a70`, 3 commity od main `c1034f1d180019c5e80a27e804caa0ad4c1ca77b`, 0 wdrożeń.
- Przełącznik „Walka turniejowa” w formularzu, rywal z ligi albo wpisany. Oznaczenie po ID walki w dokumencie Ligi (`turniejWalki`), format walki bez zmian. Przycisk „Turniej” w historii oznacza i cofa, także dla starych walk. Oznaczona walka nie wchodzi do historii z rywalem ani nie zamyka walki ligowej z terminarza. Lista nazw spoza ligi (`turniej`) nie nadpisuje gangu z ligi.
- Nieudany zapis oznaczenia: walka zostaje zapisana, komunikat kieruje do Historii.
- Testy: CI 52718182850 na dokładnym SHA SUCCESS: 804 jednostkowe, 176 emulator, 73 przeglądarkowe, razem 1053, 0 FAIL/SKIP/CANCELLED. Build CI=true PASS.
- Następne: zgoda na dokładny SHA i wydanie. Pierwszy prawdziwy import Ligi nadal niepotwierdzony.

## 30.12.2026 — wydanie LIGA 1.1 na produkcję
- Zgoda właściciela („Wdrazaj”) na `46312dd2216b27b9d68d022a934391b857947a70`. Main fast-forward z `c1034f1d180019c5e80a27e804caa0ad4c1ca77b`, bez force.
- Osobna pełna regresja main, CI 52719685240 na dokładnym SHA: 804 jednostkowe, 176 emulator, 73 przeglądarkowe, razem 1053, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_Hw3nLGUxcY6UjLJnA2xy5bQNdurY` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `3d17118c-1785-4a84-9eaa-f106a2cca50c`, ten sam ID i nowe funkcje w dostarczonym JS. Brak błędów runtime w ostatnich 12 godzinach.
- Czeka na właściciela: pierwszy prawdziwy import Ligi, zmiana nazwy, oznaczenie turnieju. Po odbiorze MASTER_CONTEXT (byli członkowie, LIGA 1.0 i 1.1).
- Następne: podsumowanie sezonu ligi (koniec sezonu 57 dnia 2.01.2027), potem zwiad DMG i moc rywala.

## 30.12.2026 — podsumowanie sezonu ligi, HOLD przed zgodą
- Gałąź `feature/liga-podsumowanie`, kandydat `b80554e1e87f048eaef23cca2495c1c549b63d78`, 1 commit od main `46312dd2216b27b9d68d022a934391b857947a70`, 0 wdrożeń. Bez nowych pól w bazie, tylko odczyt i wyliczenia.
- Sekcja dla wszystkich w Lidze: miejsce, bilans, dzielnice, najlepsza i najgorsza znana walka, zakres miejsc, turnieje, epitafium, kopiowanie tekstu na czat. Wybór wcześniejszych sezonów z tabelą (wcześniej niedostępne po wgraniu nowego sezonu).
- Zasady: bilans tylko z pełnej tabeli, gdy korony dzielą się na pełne kolejki; dzielnice przy założeniu 17 na walkę (obserwacja, nie regulamin). Sezon zakończony dzień po dacie końca, w dniu końca po wyniku naszej walki albo gdy aktywny jest nowszy. Starszy ranking po końcu ma ostrzeżenie. Turnieje osobno.
- Testy: CI 52722110767 na dokładnym SHA SUCCESS: 805 jednostkowych, 176 emulator, 74 przeglądarkowe, razem 1055, 0 FAIL/SKIP/CANCELLED. Build CI=true PASS.
- Następne: zgoda na dokładny SHA i wydanie przed 2.01.2027; pierwszy prawdziwy import Ligi nadal niepotwierdzony.

## 30.12.2026 — wydanie podsumowania sezonu ligi na produkcję
- Zgoda właściciela („Wdrażaj”) na `b80554e1e87f048eaef23cca2495c1c549b63d78`. Main fast-forward z `46312dd2216b27b9d68d022a934391b857947a70`, bez force.
- Osobna pełna regresja main, CI 52723961277 na dokładnym SHA: 805 jednostkowych, 176 emulator, 74 przeglądarkowe, razem 1055, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_Ge3VL19fdXPqcfYFVABGKqrtqrwd` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `8cf566fd-744a-4280-a005-78d1fc6266db`, ten sam ID i nowe funkcje w dostarczonym JS. Brak błędów runtime w ostatnich 12 godzinach.
- Czeka na właściciela: pierwszy prawdziwy import Ligi i odbiór całości (LIGA 1.0, 1.1, podsumowanie). Potem MASTER_CONTEXT razem z byłymi członkami.
- Odłożone: zwiad DMG i moc rywala. Brak rozpoczętych prac.

## 30.12.2026 — odbiór właściciela na produkcji
- Właściciel: „Ok wygląda dobrze :) załadowałem wyniki i działa chyba dobrze jak coś będę dawać znać”. To pierwszy zgłoszony prawdziwy import do Ligi na produkcji `b80554e1e87f048eaef23cca2495c1c549b63d78`. Odbiór wstępny, bez zgłoszonych błędów.
- Claude nie widział danych ani zapisu, więc dokładność odczytu poszczególnych nazw, liczb i sum nie jest niezależnie potwierdzona. Szczegóły zgłosi właściciel.
- Nadal do sprawdzenia w praktyce: podpowiedź rywala i numeru przy dodaniu kolejnej walki, oznaczenie starych turniejów, końcowy RANKING i BITWY po walce 2 stycznia, podsumowanie zamkniętego sezonu i start następnego.

## 30.12.2026 — MIGRACJA do nowego czatu
- Stan: main i produkcja `b80554e1e87f048eaef23cca2495c1c549b63d78`, `dpl_Ge3VL19fdXPqcfYFVABGKqrtqrwd` READY, brak błędów runtime Vercel w 24 h przy kontroli 30.12. Etap LIGA 1.0, 1.1, podsumowanie sezonu i byli członkowie zamknięty, bez otwartych gałęzi do wydania.
- MASTER_CONTEXT z §123 (1563472 B, SHA256 a075ac15fd1da2de6c06cb0b745e3c98076ac33666eb6cfa9ce27c764797b079) podmieniony w Projekcie, potwierdzone hashem. Synchronizacja docs w Masterze: `3666763944bd5c4f696b66a95ad638e318dcc77f`; nowsze zapisy to tylko wpis SMART_DOCS i ta migracja.
- Niepotwierdzone: dokładność odczytu AI ze screenów Ligi (miejsca, korony, punkty, nazwy), podpowiedź rywala i numeru przy kolejnej walce, oznaczenie starych turniejów, przycisk „Były członek” w prawdziwym przypadku.
- Termin: 2.01.2027 walka o 9:00, po niej końcowy RANKING i BITWY z wynikiem, zanim gra zamknie sezon 57; potem sprawdzić podsumowanie i start sezonu 58.
- Następne, tylko koncepcja i za zgodą: zwiad DMG rywali i moc rywala na karcie (screeny rankingu obrażeń i profilu gangu). Brak projektu, danych i kodu. Do ustalenia: które screeny, jak często, co pokazać, gdzie zapisać w `gang/liga` przy limicie 700 KB.
- Środowisko Claude: lokalny emulator Firestore niedostępny (sieć), testy bazy tylko w CI; build, testy jednostkowe i Chromium działają lokalnie. `preview/liga-offline` NIE SCALAĆ.

## 30.12.2026 — ZWIAD na gałęzi testowej, HOLD przed odbiorem
- Właściciel: podpowiedź rywala przy dodawaniu walki działa na produkcji; zapis numeru walki nie był osobno potwierdzony. Zakładka Gangi służy do obserwacji światowej czołówki, więc ligowych rywali tam nie dodawać. Zgoda na 4 dodatkowe screeny dziennie (2 dzisiejszego rywala, 2 jutrzejszego), na makietę „Zwiad rywala, makieta” i na budowę na gałęzi testowej. Dopasowanie nicku ma być proponowane, nie automatyczne.
- Main i produkcja bez zmian: `b80554e1e87f048eaef23cca2495c1c549b63d78`.
- Gałąź `feature/liga-zwiad`, kandydat `24be763fb7750af5e20ed254c55a2ab9db1882f2`, 1 commit od main, Vercel guard false, 0 wdrożeń.
- Działanie: ten sam przycisk „Wgraj screeny” rozpoznaje też DAMAGE RANKING; podgląd z poprawą graczy, gangu i daty; karta Zwiad w Lidze (obrażenia, TOP 3, moc, różnica, wzrost, poprzednie zwiady); jedna linia na karcie rywala w WALKACH i COMMAND; Gangus kpi z gangu, bez nicków. Usuwanie zwiadu z pytaniem.
- Dane: w `gang/liga`, pola sezonu `zwiady` (gang, dzień) i `nicki`; gracze jako jeden tekst, żeby oszczędzać miejsce i indeksy. Format v1 i limit 700 KB bez zmian, stare dokumenty działają. Walki i Gangi bez zmian.
- Zasady: moc gangu = suma poziomów (sprawdzone na jednym prawdziwym screenie, 36 278 wobec 36,28k), rozjazd daje ostrzeżenie. Ta sama walka pod inną datą jest blokowana. Podział wzrostu na levele i skład tylko przy dwóch pełnych listach i bez otwartych pytań o nicki. Nicki widziane w jednej walce nie dadzą się połączyć. Rywale spoza ligi pominięci.
- Testy: CI 52838220011 na dokładnym SHA SUCCESS: 815 jednostkowych, 176 emulator, 75 przeglądarkowych, razem 1066, 0 FAIL/SKIP/CANCELLED. Lokalnie build CI=true PASS.
- Tester offline: `preview/liga-zwiad-offline` `f6a5ff814fab8cc2c7a86e219d58ce5d452fb317` (NIE SCALAĆ), FAMILY-ZWIAD-TESTER.html, SHA256 1ed881d84a236e616863249abc34d57a710cfaba2cfa2532d2d88ff2000fefe5, 572023 B; 320/360/393/430 px bez błędów JS i bez sieci. Dane zmyślone.
- Niesprawdzone: prawdziwy odczyt AI listy obrażeń oraz wpływ dłuższego polecenia na odczyt RANKINGU i BITEW; wygląd listy w starciu dwóch obcych gangów (założenie: lewa niebieska, prawa czerwona).
- Następne: odbiór testera, zgoda na dokładny SHA, wydanie z osobną regresją main. Po 2.01.2027 (walka 9:00): kontrola końca sezonu 57 i startu 58.

## 30.12.2026 — ZWIAD: odbiór testera i nowy kandydat, HOLD przed zgodą
- Właściciel o testerze: „Wygląda że wszystko działa”. To odbiór testera `24be763`, bez osobnej zgody na wydanie. Przysłał 4 screeny starcia dwóch obcych gangów.
- Potwierdzone na screenach: lewa strona niebieska, prawa czerwona także w cudzej walce; obie listy przepisane ręcznie i policzone logiką dały zgodność z mocą (76 966 wobec 76,97k; 37 061 wobec 37,07k przy 19 graczach, więc nagłówek może wyprzedzać listę o kilka poziomów). To nie jest test odczytu AI.
- Poprawki: znaczek gangu przy nicku (Ⓡ albo ®) nie zmienia już tożsamości gracza (wcześniej do 20 zbędnych pytań); ozdobne litery liczone jak zwykłe; wspólny znak gangu nie podnosi podobieństwa nicków; tolerancja mocy 30; polecenie AI zna złoty wieniec z koroną przy najlepszym graczu i wieniec przy tarczach.
- Nowy kandydat `feature/liga-zwiad` `d46f3e3c389c9476edc46a27f17253ce91b16265`, 2 commity od main `b80554e1e87f048eaef23cca2495c1c549b63d78`, zastępuje `24be763`. Wygląd bez zmian. Tester offline nadal z `24be763`.
- Testy: CI 52841316956 na dokładnym SHA SUCCESS: 817 jednostkowych, 176 emulator, 75 przeglądarkowych, razem 1068, 0 FAIL/SKIP/CANCELLED. Build CI=true PASS.
- Następne: zgoda na dokładny SHA `d46f3e3`, wydanie z osobną regresją main, pierwszy prawdziwy odczyt zwiadu.

## 30.12.2026 — wydanie ZWIADU na produkcję
- Zgoda właściciela („Wdrażaj”) na `d46f3e3c389c9476edc46a27f17253ce91b16265`. Main fast-forward z `b80554e1e87f048eaef23cca2495c1c549b63d78`, bez force.
- Osobna pełna regresja main, CI 52843861774 na dokładnym SHA: 817 jednostkowych, 176 emulator, 75 przeglądarkowych, razem 1068, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_DmFpAcuVfBgYZo2nVCeu5gxiaDtN` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `b194a321-8146-4db5-8d84-c0cef1dc2a24`, ten sam ID i nowe funkcje w dostarczonym JS. Brak błędów runtime w ostatnich 12 godzinach. Poprzednie wydanie do cofnięcia: `dpl_Ge3VL19fdXPqcfYFVABGKqrtqrwd`.
- Czeka na właściciela: pierwszy prawdziwy odczyt zwiadu (gracze, poziomy, obrażenia, moc) i kontrola, czy RANKING i BITWY czytają się jak wcześniej. Potem MASTER_CONTEXT.
- Termin: 2.01.2027 walka o 9:00, po niej końcowy RANKING i BITWY przed zamknięciem sezonu 57; potem start sezonu 58. Zwiady są zapisywane w sezonie, więc wzrost rywala liczy się od nowa w 58.

## 31.12.2026 — odbiór ZWIADU na produkcji i makieta WALK
- Właściciel po pierwszym prawdziwym zwiadzie na `d46f3e3c389c9476edc46a27f17253ce91b16265`: „Wszystko wydaje się że działa dobrze”, pokazało się, że nikogo nie brakuje, nicki odczytane dobrze. Odczyt obrażeń i ponowny odczyt RANKINGU oraz BITEW nie były osobno potwierdzone.
- Nowe zlecenie: odświeżyć wygląd zakładki WALKI. Makieta „Walki, makieta” w artefaktach właściciela, HOLD przed akceptacją, bez kodu. Zakres propozycji: jeden pasek nawigacji, zwijana historia, formularz „Dodaj walkę” w ramkach; Sezon (WAR ROOM) i Archiwum bez przebudowy.
- Audyt obecnego widoku: pola wyboru plików w „Wgraj walkę” wystają poza ramkę przy 393 px. Nazwy przycisków WALK są używane w 7 plikach testów, zmiana wymaga ich dostosowania.
- MASTER_CONTEXT jeszcze bez delty ZWIADU.

## 2.01.2027 — LIGA PO RESECIE i HISTORIA RYWALI na gałęzi testowej, HOLD przed odbiorem
- Zgłoszenie właściciela: po resecie sezonu Liga została na sezonie 57 i nie trafiła do Archiwum. Przyczyna: reset nie obejmuje dokumentu `gang/liga`, a sezon zmieniał dopiero RANKING z nowym numerem. Skutek uboczny: przy pustych walkach formularz mógł podpowiedzieć starego rywala i „Walka 1”.
- Decyzje właściciela: zgoda na poprawkę po resecie z Archiwum oraz na historię zwiadów rywali z poprzednich sezonów, na gałęzi testowej, bez produkcji i danych.
- Main i produkcja bez zmian: `dba753ab492e36ee6eaefac7b98701450e19667a`.
- Gałąź `feature/liga-historia`, kandydat `64f242f5c2fb67a61b8625383cd650531e91876c`, 1 commit od main, Vercel guard false.
- Po resecie: zamknięcie sezonu Ligi wynika z daty wpisu w Archiwum walk (najwcześniej 2 dni przed końcem sezonu) albo z minionego dnia końca; transakcja resetu bez zmian, więc obejmuje też reset z 2.01.2027. Liga pokazuje „Czekam na sezon 58”, znikają stary rywal, podpowiedzi i skrót COMMAND. Archiwum pokazuje podsumowanie, tabelę, terminarz i zwiady przy walkach tego sezonu. Turnieje zamkniętego sezonu liczone z archiwalnych walk. Nieodczytany numer sezonu po zamknięciu trzeba wpisać, nic nie jest zakładane.
- Historia rywali: gangi łączone po potwierdzonych zapisach nazwy; podobna nazwa daje jedno pytanie, inna ręczne wskazanie, „To nie oni” jest odwracalne. Stary zwiad podpisany sezonem do czasu nowego, potem punkt wyjścia do wzrostu. Mecze liczone przez sezony. Znane zapisy, poprawione nazwy i gangi turniejowe przechodzą do nowego sezonu. Ten sam zwiad z poprzedniego sezonu jest blokowany.
- Dane: format v1 bez zmian, jedno nowe opcjonalne pole sezonu `nowi`; zamknięte sezony tylko do odczytu. Szacunek na danych syntetycznych: ok. 64 KB na sezon przy 2 zwiadach dziennie, limit 700 KB starczy na ok. 10 sezonów. Potem potrzebna decyzja o odchudzeniu starych tabel, nic nie kasuje się samo.
- Testy: CI 53322393487 na dokładnym SHA SUCCESS (integration i browser); kroki warunkowe innych gałęzi pominięte; liczby testów z logów CI niepobrane. Lokalnie główny zestaw jednostkowy 861/861 PASS, build CI=true PASS, nowy scenariusz Ligi 320/360/393/430 px PASS. Test przeglądarkowy wykrył i pomógł usunąć awarię terminarza w Archiwum przed commitem.
- Tester offline: `preview/liga-historia-offline` `72bd0ee6c29b06481bdc6c5b87818ce7552f6510` (NIE SCALAĆ), FAMILY-LIGA-HISTORIA-TESTER.html, SHA256 423d4a081bfc5e4c4f27e7e6394baf93df66ba5db7b37707d3f57d1d0f0265ac, 1146011 B; 320/360/393/430 px bez błędów JS i bez sieci. Dane zmyślone, odbiór właściciela czeka.
- Ograniczenia: zwiad starego i nowego sezonu z tą samą datą pokazuje tylko nowy; gang bez zwiadu i wyniku nie jest proponowany do łączenia; prawdziwe screeny sezonu 58 niesprawdzone.
- Następne: odbiór testera, zgoda na dokładny SHA, wydanie z osobną regresją main, kontrola na prawdziwym sezonie 58, potem MASTER_CONTEXT.

## 2.01.2027 — wydanie LIGI PO RESECIE i HISTORII RYWALI na produkcję
- Odbiór testera: „Ok wszystko działa dobrze”. Osobna zgoda na dokładny SHA: „Wdrażaj”, na `64f242f5c2fb67a61b8625383cd650531e91876c`. Main fast-forward z `dba753ab492e36ee6eaefac7b98701450e19667a`, bez force.
- Osobna pełna regresja main, CI 53324170557 na dokładnym SHA: integration i browser SUCCESS, żaden krok nieudany ani anulowany; liczby testów z logów niepobrane.
- Vercel `dpl_GqzwTkJRV1QdtHadNHJhuKWX7URo` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `e9ad9f1d-b8f5-4b9e-8bcd-6de27d3c321e`; ten sam ID i nowe funkcje w dostarczonym JS. Brak błędów runtime w ostatniej godzinie. Poprzednie wydanie do cofnięcia: `dpl_Fa8xfJTzwhLqhJwSVK2B4oDJqXZC`.
- Bez zmian: reguły Firebase, zapisane dane, transakcja resetu.
- Czeka na właściciela: czy na prawdziwych danych Liga pokazuje „Czekam na sezon 58” i 57 jest w Archiwum; potem pierwszy RANKING i BITWY z numerem 58 oraz podpięcie znanych gangów. Następnie MASTER_CONTEXT.
