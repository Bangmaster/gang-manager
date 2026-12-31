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

## 31.12.2026 — wydanie na produkcję
- Odbiór testera i zgoda właściciela: „Elegancko pasuje :) wdrażaj”, na `1f3ff9bfdd664add820c708a63762eed93b93209`. Main fast-forward z `d46f3e3c389c9476edc46a27f17253ce91b16265`, bez force.
- Osobna pełna regresja main, CI 52938834276 na dokładnym SHA: 817 jednostkowych, 176 emulator, 75 przeglądarkowych, razem 1068, 0 FAIL/SKIP/CANCELLED.
- Vercel `dpl_7UavR3qLwwDnyqrCoEiJS8Z5R9Lx` READY, production, zgodny SHA i alias gang-manager-beta.vercel.app. version.json HTTP 200, no-store, ID `2c9a807b-53df-491a-a1d3-f8eb3cdf6921`, ten sam ID i nowy wygląd w dostarczonym JS. Brak błędów runtime w ostatnich 12 godzinach. Poprzednie wydanie do cofnięcia: `dpl_DmFpAcuVfBgYZo2nVCeu5gxiaDtN`.
- Czeka na właściciela: potwierdzenie na telefonie, w tym dodanie prawdziwej walki przez nowy formularz. Potem MASTER_CONTEXT: ZWIAD (LIGA.md) i nowe WALKI.

## 31.12.2026 — odbiór właściciela na produkcji
- Właściciel po walce o 11:00: „Ok wygląda że gra”, produkcja `1f3ff9bfdd664add820c708a63762eed93b93209`. Odbiór ogólny. Zapis walki nowym formularzem, tryb członka i pozostałe motywy na prawdziwym telefonie nie były osobno potwierdzone.
- ETAP ZAKOŃCZONY. Otwarte, niezlecone: 2.01.2027 kontrola końca sezonu 57 i startu 58 (LIGA.md).
