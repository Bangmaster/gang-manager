# LIGA I RYWAL W WALKACH (checkpoint)

## 30.12.2026 — koncepcja zaakceptowana, bez kodu
- Cel: screen ligi (RANKING, BITWY) daje rywala w WALKACH; dziś nazwa i numer walki wpisywane ręcznie.
- Decyzje właściciela: karta rywala dla wszystkich, w WALKACH ze skrótem w COMMAND; screeny raz dziennie po walce; zwiad DMG rywali w drugim etapie; kolejność najpierw byli członkowie, potem Liga; „Gangus radzi” z ostrymi, czarnymi tekstami.
- Uzgodnione zasady: rywal z terminarza po nazwie (herby się powtarzają), zawsze do zmiany ręcznej; brak ligi nie blokuje zapisu walki; zmiana nazwy gangu podpowiadana i potwierdzana, z zachowaniem historii; teksty gotowe, bez AI, o gangu, nie o konkretnej osobie; podsumowanie po walce i na koniec sezonu; „Podsumowanie sezonu” graczy bez zmian. Numer walki to „poprzedni + 1”, nie kolejka ligi.
- Audyt main `649e370`: `LigaView` zapisuje `ligSnapshots` wewnątrz pierwszego elementu `walki`; usunięcie tej walki usuwa ranking, a przy pustej liście zapis przepada mimo komunikatu o sukcesie. Potrzebne osobne miejsce w bazie.
- Obserwacje z gry (nie oficjalne reguły): korony decydują o miejscu, punkty przy remisie; punkty = wygrane dzielnice, 17 na walkę.
- Makieta: „Liga FAMILY, makieta” w artefaktach właściciela; ostateczny odbiór wyglądu niepotwierdzony.
- Następne: plan danych i zakres pierwszej wersji, potem gałąź testowa.
