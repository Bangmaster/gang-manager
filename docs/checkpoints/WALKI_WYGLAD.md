# WALKI — NOWY WYGLĄD (checkpoint)

## 31.12.2026 — gałąź testowa, HOLD przed odbiorem
- Zlecenie właściciela: odświeżyć przestarzałą zakładkę WALKI. Zaakceptował makietę „Walki, makieta”, prosząc o nazwę „Walki” zamiast „Historia” i zachowanie herbów, emblematów oraz dużej grafiki za TOP 1 obrażeń.
- Main i produkcja bez zmian: `d46f3e3c389c9476edc46a27f17253ce91b16265`.
- Gałąź `feature/walki-wyglad`, kandydat `1f3ff9bfdd664add820c708a63762eed93b93209`, 2 commity od main, Vercel guard false.
- Zakres: jeden pasek sekcji (Dodaj tylko dla admina i zastępcy, Walki, Sezon, Liga, Archiwum); lista walk z rozwiniętą najnowszą i zwiniętymi starszymi; formularz w trzech ramkach z pomocą na żądanie; narzędzia walki pod „Edytuj walkę”, naraz edytowana jedna walka; wynik wybierany wprost zamiast przełączania w kółko; strategia w jednej linii; komunikat „Obecność: gotowa do edycji” usunięty, zapis i błędy obecności nadal widoczne. Karta następnego rywala tylko w Dodaj i Walki.
- Grafika MVP i emblematy pojawiają się po rozwinięciu walki, wcześniej dopiero w szczegółach. Zwinięte walki nie pobierają grafik członków.
- Bez zmian: format danych, zapis, obliczenia, odczyt AI, WAR ROOM. Pola plików nie wystają już poza ramkę.
- Testy: CI 52870593352 na dokładnym SHA SUCCESS: 817 jednostkowych, 176 emulator, 75 przeglądarkowych, razem 1068, 0 FAIL/SKIP/CANCELLED. Selektory testów dostosowane do nowych nazw i zwijania. Build CI=true PASS.
- Tester offline: `preview/walki-wyglad-offline` `fdb605f9c0ef449fded14a72d3c82a98a7f903d2` (NIE SCALAĆ), FAMILY-WALKI-TESTER.html, SHA256 f0fc20e2a1d4407b8adca9d57ba1cc58fe0fef7c85783cce9ea01b75ab38f9ff, 2874147 B; 320/360/393/430 px, 8 motywów, bez błędów JS i bez sieci. Walki i nicki zmyślone, grafiki prawdziwe.
- Następne: odbiór testera, zgoda na dokładny SHA, wydanie z osobną regresją main, potem MASTER_CONTEXT razem ze ZWIADEM (LIGA.md).
