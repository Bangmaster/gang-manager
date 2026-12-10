# FAMILY BACKUP 3.0 — procedura awaryjna (kandydat)
Status: rdzeń odzyskiwania działa w emulatorze. Brak zatwierdzonego produkcyjnego adaptera zapisu; ten dokument nie upoważnia do operacji na produkcji.

## Przed awarią
1. W panelu BACKUP 3.0 pobierz zaszyfrowaną kopię biznesową i zweryfikuj pobrany plik.
2. Zachowaj dwie kopie poza Firebase (np. telefon i drugi prywatny nośnik); hasło trzymaj oddzielnie. Nie umieszczaj plików ani haseł w GitHub, CI, logach lub czacie.
3. Zapisz datę kopii i oczekiwaną liczbę dokumentów, sezonów i snapshotów. Nie obejmuje PIN-ów, tokenów urządzeń, logów i konfiguracji Firebase.

## Gdy aplikacja nie uruchamia się
1. Nie uruchamiaj wielokrotnie aplikacji: obecna inicjalizacja może utworzyć domyślny main. Wstrzymaj zapisy wszystkich klientów i zewnętrznych procesów; samo potwierdzenie w UI nie jest blokadą.
2. Sprawdź dostęp właściciela przez zwykły autoryzowany kanał administracyjny. Nie zmieniaj reguł, IAM ani kont, nie obchodź wcześniejszych ograniczeń integracji. Brak sprawdzonego dostępu = STOP.
3. Wykonaj próbę na izolowanym demo emulatorze (poniższa komenda jest wyłącznie testem z danymi syntetycznymi).
4. Przed prawdziwym odzyskiwaniem osobno zatwierdź konkretny cel, autoryzowaną ścieżkę i operację. Nie używaj testowego adaptera z produkcją.
5. Porównaj stan celu i kopię. Pusty cel: pełne odtworzenie. Częściowy: naprawa bez usuwania, jawny wybór uszkodzonych dokumentów. Stan istniejący: domyślnie naprawa; pełne zastąpienie tylko po akceptacji listy zmian i usunięć.
6. Zapisz i ponownie wybierz zaszyfrowaną kopię sprzed operacji. Pre-repair file przechowuje niepełny stan, nie jest zwykłą kopią biznesową do automatycznego importu.
7. Dopiero po zatwierdzeniu rzeczywistej operacji wykonaj zapis atomowy i potwierdź odczyt. Przy niepotwierdzonym wyniku nie ponawiaj automatycznie. Sprawdź członków, kolekcje, walki, wymiany, GANGI i historię; dopiero potem wznów pracę klientów.
8. Dostęp/konfigurację urządzeń odtwórz oddzielnie istniejącą autoryzowaną procedurą. Backup nie przywraca infrastruktury, kont ani sekretów.

## Próba niezależna od App.js
Z katalogu repozytorium po instalacji istniejących zależności, tylko na lokalnym emulatorze:
```sh
npx --yes firebase-tools@13.35.1 emulators:exec --project demo-family-backup3 --only firestore --config tests/backup3-emulator.json "node --test tests/backup3-firestore.emulator.mjs"
```
Komenda odtwarza WYŁĄCZNIE syntetyczne dane testowe. Nie służy do odtworzenia rzeczywistego pliku FAMILY. Nie używaj parametrów produkcyjnych.

## Otwarty warunek
Nie istnieje jeszcze zatwierdzony i zweryfikowany operator/adapter produkcyjnego odzyskiwania. Panel testowy przyjmuje adapter jawnie, nie ma domyślnego połączenia do produkcji. Nie deklaruj gotowości do rzeczywistego disaster recovery, dopóki ten warunek i test rzeczywistego eksportu nie zostaną spełnione.
