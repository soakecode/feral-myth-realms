# Desarrollo

## Comprobar un cambio

```bash
npm run typecheck
npm run lint
npm test
npm run build:client
npm run smoke
```

- `npm test` cubre las reglas de `packages/shared` y `apps/server`. El juego de la isla se comprueba con `npm run smoke`.
- `npm run smoke` abre la versión compilada en un Chrome limpio, empieza una partida, camina, recarga y continúa. Mide el tiempo y los KB de cada visita, y deja capturas en `apps/client/tools/.cache/`.
- También acepta una dirección: `npm run smoke -- https://feral-myth-realms.pages.dev/`.

## Inspeccionar

- **`F3`** muestra imágenes por segundo, resolución interna, llamadas de dibujo y triángulos.
- **`__fmr()`** en la consola devuelve la escena. `__fmr().game` da acceso a `hero`, `war`, `mobs` y `engine`.
- **`/dev.html`**, solo en local, abre la isla sin reglas de juego. Admite `?tier=low|medium|high` y `?h=` con la hora.

## Rendimiento de referencia

Medido en un portátil con gráfica integrada Radeon Vega 8, calidad Media.

| Situación | Resultado |
|---|---|
| 1920 × 1080 | 47–60 fps, con resolución interna de unos 1400 × 790 |
| 1280 × 720 | 54–60 fps |
| Trabajo del procesador | unos 3 ms por fotograma |
| Primera visita | 973 KB, lista en 6–12 s |
| Visitas siguientes | 0 KB, lista en 2–4 s |

Los tiempos de carga dependen mucho de la memoria libre: conviene cerrar otros programas y repetir la medida.

## Recetas

**Cambiar el generador de la isla.** Sube el número de `KEY` en `world/worker.ts`. Sin ese cambio, quien ya haya jugado seguirá viendo la isla anterior.

**Añadir un lugar.** Una entrada en `PLACES` y, si lleva camino, otra en `LINKS` (`world/layout.ts`); su guarnición e ingresos en `HOLD` (`game/defs.ts`). Un tipo nuevo de lugar necesita además su función en `SITE` (`world/sites.ts`). También hay que subir `KEY`.

**Añadir un enemigo.** Una entrada en `SPECS` (`game/defs.ts`) y su identificador en la guarnición de algún lugar. Las animaciones disponibles son las de `cast.bin`.

**Añadir un edificio, un talento o un poder.** `BUILD`, `PERKS` y `POWER`, en `game/defs.ts`. El efecto se aplica en `game/war.ts`, `game/hero.ts` o `game/game.ts`.

**Cambiar la partida guardada.** Si `Save` deja de ser compatible, sube su versión en `game/game.ts` y en `boot.ts`. Las partidas con otra versión se ignoran.

**Escribir un shader.** Usa `material()` y las funciones de `gfx/glsl.ts`, para compartir luz, niebla y sombras.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| «Tu navegador tiene desactivada la aceleración gráfica» | Activar la aceleración por hardware en los ajustes del navegador |
| Un cambio en el terreno no se ve | Falta subir `KEY`, o borrar los datos del sitio |
| Tras publicar sigue la versión anterior | El *service worker* la sirve una vez más; recargar de nuevo |
| La dirección pública no cambia al publicar | Se publicó como vista previa; ver [Despliegue](DESPLIEGUE.md) |
| `npm run smoke` no encuentra Chrome | Indicar la ruta en la variable `CHROME` |
| `npm run typecheck` deja archivos en `dist` | Compilar después con `npm run build:client` |
