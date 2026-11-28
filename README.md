# La Porra del 29-N

Porra de les eleccions generals: cinc preguntes, guanya qui suma més punts.
Web estàtica a GitHub Pages + Google Sheet com a base de dades. Sense servidor i sense cost.

## Preguntes i punts

| # | Pregunta | Punts |
|---|---|---|
| 1 | Qui guanya a Catalunya? (PSC / ERC / Junts / PP / Un altre) | 1 |
| 2 | Escons a Catalunya (repartir els 48) | 1 per candidatura exacta |
| ★ | Participació a Catalunya (%) | Desempat |
| 3 | Qui guanya les eleccions? (PP / PSOE / Un altre) | 1 |
| 4 | Quin bloc suma majoria absoluta? (PP-Vox / PSOE i altres / Cap) | 1 |
| 5 | PP i Vox tindran majoria absoluta per si sols? (Sí / No) | 1 |
| ★ | Participació a Espanya (%) | Desempat |

- Les respostes de tothom es veuen des del primer moment a gent.html.
- Un pronòstic enviat no es pot modificar. Per deixar que algú el torni a fer, esborra la seva fila a la pestanya `Pronostics`.

## Posada en marxa (10 minuts, una sola vegada)

1. Obre el Google Sheet → **Extensions → Apps Script**.
2. Esborra el que hi hagi, enganxa tot `Code.gs` i desa (icona del disquet).
3. **Implementa → Implementació nova** → engranatge → **Aplicació web**
   - Executa com a: **jo**
   - Qui hi té accés: **Qualsevol persona**
4. Accepta els permisos (si surt "Google no ha verificat l'aplicació": **Configuració avançada → Ves a … (no segur)**).
5. Copia la URL que acaba en `/exec` i enganxa-la a la primera línia d'`app.js`: `const API_URL = '…/exec';`
6. Els fitxers ja són al repositori `porra29n`, amb GitHub Pages activat. La web és a https://jaumeoliva1991.github.io/porra29n/

Les pestanyes `Pronostics` i `Config` del full es creen soles la primera vegada que algú obre la web.

## La nit electoral

Si canvies `Code.gs`, cal fer **Gestiona les implementacions → Edita → Versió nova**.

A la pestanya **Config** omple la columna `valor` d'aquestes files (escrit exactament igual que les opcions):

| clau | exemple |
|---|---|
| guanya | PP |
| absoluta | Sí o No (PP i Vox sols arriben a 176?) |
| bloc | PP-Vox, PSOE i altres o Cap |
| catalunya | PSC |
| escons PSC, escons ERC, escons Junts, escons Comuns, escons PP, escons Vox, escons Alhora, escons Altres | 19, 7, 7… |
| participacio_es | 66,5 (Espanya; si la fila no hi és, afegeix-la) |
| participacio | 62,1 (Catalunya) |

La classificació es calcula sola. Es poden anar omplint a mesura que se saben.

## Provar-la sense backend

Si `API_URL` és buida, la web funciona en mode demo (dades només al navegador). Afegeix `?demo=tancat` o `?demo=resultats` a l'adreça per veure les altres fases.

## Canviar preguntes

Tot és al bloc `CONFIG` de dalt d'`app.js`. Si hi afegeixes una pregunta, afegeix també el seu `id` a `RESULTATS` dins de `Code.gs` i torna a implementar (**Gestiona les implementacions → Edita → Versió nova**; la URL no canvia).

Pàgina amb què ha votat la gent (visible després del tancament): https://jaumeoliva1991.github.io/porra29n/gent.html
