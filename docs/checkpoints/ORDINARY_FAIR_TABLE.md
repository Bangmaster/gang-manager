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
