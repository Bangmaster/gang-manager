# WALKI — BYLI CZŁONKOWIE (checkpoint)

## 30.12.2026 — poprawka na gałęzi testowej, HOLD przed wydaniem
- Problem zgłoszony przez właściciela: po usunięciu gracza ze składu w trakcie sezonu kolejna walka wymagała przypisania jego wiersza obecnemu członkowi. Skojarzenie nicku trafiało na stałe do `walkiAliasy`, a baner „Napraw i scal” proponował scalenie historii dwóch różnych osób.
- Main/produkcja przy starcie: `649e370e8db3e49544e6f79496b80dc6d012af6e`, bez zmian.
- Gałąź `fix/walki-former-members`, kandydat `bad541b4099acb20d33d91bc4a6f9219b9e22997` (kod `8b7a4dfb5faa74f4532aee725933d005131fefcf` + poprawka ścieżki importu w teście), potomek main, 2 commity.
- Działanie: przy nieznanym graczu przycisk „Były członek, zachowaj jego wynik” (jawny wybór, cofnięcie, dodatkowe pytanie, gdy nicku nie ma w walkach sezonu). Wiersz ma `bylyCzlonek:true`, bez `memberId`; nick brany z historii. Zapis przyjmują `dodajWalkeAtomowo` i `planLabAppend`; bez flagi albo przy nicku obecnego członka nadal odrzucają.
- `rozniGracze`: dwa nicki z różnymi obrażeniami w tej samej walce to dwie osoby. `bezpieczneAliasy` pomija takie skojarzenia w odczycie i w banerze, blokuje ich zapamiętanie, a ręczne przypisanie wymaga potwierdzenia. Zapisane `walkiAliasy` nie są zmieniane.
- Testy: lokalnie jednostkowe 791/791, nowy test przeglądarkowy 1/1, build CI=true PASS. CI 52635029877 FAIL: test bazy nie wczytał nowego importu (konfiguracja testu, nie aplikacja); przeglądarkowe w tym runie zielone. CI 52635998886 dla `bad541b` SUCCESS: 791 jednostkowych, 175 emulator, 70 przeglądarkowych (1+67+1+1), razem 1036, 0 FAIL/SKIP/CANCELLED. Vercel guard false, 0 wdrożeń.
- Ograniczenia: dowód „dwie osoby” liczony tylko z walk bieżącego sezonu. Nie sprawdzano danych produkcyjnych. Emulator bazy lokalnie niedostępny (sieć), tylko w CI.
- Otwarte: właściciel sprawdza, czy w pierwszej walce po odejściu gracza jego wynik nie jest zapisany u kogoś innego; naprawa takiego wpisu wymaga osobnej zgody i kopii. Do czasu wydania nie klikać „Napraw i scal”.
- Następne: osobna zgoda na produkcję dla `bad541b`, potem LIGA.

## 30.12.2026 — wydanie na produkcję
- Zgoda właściciela na `bad541b4099acb20d33d91bc4a6f9219b9e22997`; main przesunięty fast-forward z `649e370e8db3e49544e6f79496b80dc6d012af6e`, bez force.
- Osobna pełna regresja main, CI 52639161356 na dokładnym SHA: 791 jednostkowych, 175 emulator, 70 przeglądarkowych, razem 1036, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_FYYZMQiJCnqp4Xqubxychq56WAD7` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `f1117158-8a6a-4a3f-a18b-bf4ede737d72`, ten sam ID i nowy przycisk w dostarczonym JS. Brak błędów runtime w ostatniej godzinie.
- Kontrola danych przez właściciela (screeny): wynik po odejściu gracza należy do właściwej osoby, naprawa historii niepotrzebna. Obaj gracze mają różne obrażenia we wspólnej walce, więc dowód „dwie osoby” istnieje.
- Czeka: potwierdzenie właściciela, że baner „Napraw i scal” zniknął, i użycie przycisku przy prawdziwej walce, jeśli taki przypadek się pojawi. MASTER_CONTEXT niezaktualizowany.
- Następne: LIGA (LIGA.md); do planu dochodzi jednorazowe powiązanie starych nazw rywali z gangami ligi.

## 30.12.2026 — odbiór
- Właściciel: „Baner znikł”. ETAP ZAKOŃCZONY, produkcja `bad541b4099acb20d33d91bc4a6f9219b9e22997`. Przycisk „Były członek” czeka na pierwszy prawdziwy przypadek. MASTER_CONTEXT niezaktualizowany.
