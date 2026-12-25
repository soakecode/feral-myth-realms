# Desarrollo

## Comprobar un cambio

```bash
npm run typecheck
npm run lint
npm test
npm run build:client
npm run smoke
```

- `npm test` cubre las reglas de `packages/shared` y `apps/server`, y de la isla: la coherencia de la historia y de los encargos, las oleadas y los dones, los sonidos, la voz, la música, los rostros, el movimiento de la cámara, el apoyo de pies y manos, el tiempo, el miedo de los enemigos, el mando y los rayos contra las paredes (`apps/client/test/`).
- `casas.test.ts` levanta todos los edificios y comprueba que se entra andando, que se llega a cada piso y que desde la puerta hay paso hasta cada asiento, cama y puesto de trabajo.
- `mallas.test.ts` revisa los cuerpos cocidos: ninguna pieza con agujeros ni triángulos del revés, ni de cerca ni de lejos.
- `bestias.test.ts` hace andar, trotar y galopar al caballo, al lobo y al ciervo, y comprueba que el pie que pisa no resbala.
- `npm run smoke` abre la versión compilada en un Chrome limpio, empieza una partida, camina, contrata a un campesino, manda recoger hierro con el ratón, recarga, continúa y entra en el Umbral. Mide el tiempo y los KB de cada visita, y deja capturas en `apps/client/tools/.cache/`.
- También acepta una dirección: `npm run smoke -- https://feral-myth-realms.pages.dev/`.

## Inspeccionar

- **`F3`** muestra imágenes por segundo, resolución interna, llamadas de dibujo y triángulos.
- **`__fmr()`** en la consola devuelve la escena. `__fmr().game` da acceso a `hero`, `war`, `story`, `rift`, `works`, `mobs` y `engine`.
- **`/dev.html`**, solo en local, abre la isla sin reglas de juego. Admite `?tier=low|medium|high|ultra` y `?h=` con la hora.

## Rendimiento de referencia

Medido en un portátil con gráfica integrada Radeon Vega 8, calidad Media.

| Situación | Resultado |
|---|---|
| 1920 × 1080 | 47–60 fps, con resolución interna de unos 1400 × 790 |
| 1280 × 720 | 54–60 fps |
| Trabajo del procesador | unos 3 ms por fotograma |
| Primera visita | 3245 KB, lista en 13–17 s |
| Visitas siguientes | 0 KB, lista en 7–10 s |

Las tres primeras filas son anteriores a la historia y al Umbral, medidas con el equipo en reposo; las dos últimas, con otros programas abiertos. Con Blender abierto a la vez, a 1280 × 720, la isla da 31–52 fps y el Umbral 50–54; la versión anterior da 29–45 en esas mismas condiciones.

Los tiempos dependen mucho de la memoria libre y de lo que haya abierto: para saber si un cambio cuesta rendimiento, mide las dos versiones seguidas en los mismos sitios.

## Recetas

**Cambiar el generador de la isla.** Sube el número de `KEY` en `world/worker.ts`. Sin ese cambio, quien ya haya jugado seguirá viendo la isla anterior.

**Añadir una casa.** `house()`, en `world/house.ts`, con sus medidas, plantas, puerta y oficio. El oficio decide los muebles (`world/rooms.ts`), si hay fuego y a qué va allí la gente. Después, `npx vitest run test/casas.test.ts` dice si se puede llegar a todo.

**Añadir algo a la calle.** Una función en `world/props.ts` y su sitio en el lugar que corresponda de `world/dress.ts`. `Yard.by()` busca hueco junto a una casa y `Yard.about()`, por los alrededores.

**Añadir un lugar.** Una entrada en `PLACES` y, si lleva camino, otra en `LINKS` (`world/layout.ts`); su guarnición e ingresos en `HOLD` (`game/defs.ts`). Un tipo nuevo de lugar necesita además su función en `SITE` (`world/sites.ts`). También hay que subir `KEY`.

**Añadir un enemigo.** Una entrada en `SPECS` (`game/defs.ts`) y su identificador en la guarnición de algún lugar. Las animaciones disponibles son las de `cast.bin`.

**Añadir un tiempo.** Una entrada en `WEATHER` (`game/weather.ts`) con sus nubes, niebla, lluvia, viento, duración y lo que puede venir después. Para verlo al momento: `__fmr().game.weather.set('tormenta', 5)`.

**Ajustar el valor de un enemigo.** `NERVE`, en `game/tactics.ts`: 1 es un saqueador. `relief()` decide quién acude al cuerno.

**Cambiar un botón del mando.** `PLAIN` y `WITH_LB`, en `game/pad.ts`: cada botón pulsa una tecla. El rótulo va en `PAD_KEYS`, con los nombres de Xbox: `caps()` los cambia por los de PlayStation cuando el mando es de Sony. Los símbolos `✕ ○ □ △` son una fuente de 1 KB que dibuja `node tools/glyphs.mjs` en `ui/pad.css`.

**Añadir un edificio, un talento o un poder.** `BUILD`, `PERKS` y `POWER`, en `game/defs.ts`. El efecto se aplica en `game/war.ts`, `game/hero.ts` o `game/game.ts`.

**Añadir una escena.** Sus líneas van en `SCENES` (`game/tale.ts`). Una línea puede ofrecer hasta tres respuestas, y cada respuesta puede dejar una marca que después se consulta con `story.has()`. Si forma parte del recorrido, necesita además un paso en `STEPS`; el orden de esa lista es el de la historia. `npm test` comprueba que las escenas obligadas existen, que las frases caben en el cuadro y que toda decisión deja su marca.

**Añadir un vecino.** Una entrada en `SOULS` (`game/town.ts`): nombre, oficio, aspecto (`WEAR`, en `game/wear.ts`) y lo que dice. Una frase puede depender del paso de la historia, de una marca, de la hora, de la lluvia o de la habitación.

**Añadir un encargo.** Una entrada en `ERRANDS` (`game/town.ts`): quién lo pide, desde qué paso, sus etapas (`look`, `tell`, `give`, `slay`) y la recompensa. Las respuestas dejan marcas que la historia consulta con `story.has()`.

**Añadir un papel.** Una página más en `PAPERS`, bajo el nombre del edificio y en el orden de sus libros.

**Añadir un personaje.** Una entrada en `PEOPLE` (`game/tale.ts`), sus rasgos en `LOOKS` (`gfx/faces.ts`) y su garganta en `PEOPLE` (`game/voice.ts`): tono, largo del tracto, aire y ronquera.

**Escribir un movimiento.** Una entrada en `gfx/gait.ts`: posturas a lo largo del ciclo, con los pies sobre el suelo y las manos, si hace falta, en un punto. Se calcula la primera vez que se usa.

**Cambiar un cuerpo o una prenda.** Se esculpe en `tools/bodies.mjs` (o `tools/arms.mjs`, para los brazos en primera persona) y se cuece con `node tools/bake-cast.mjs nombre`. Tarda de uno a dos minutos por pieza. `none` solo vuelve a empaquetar. Si la prenda tapa las piernas, la altura de su bajo y su anchura arriba y abajo van en `HEMS`: por encima del bajo, la pierna se mueve con la tela. Una prenda abierta por el centro usa `cleft` en lugar de `legs`: cada mitad sigue a su pierna. Si el cinturón queda más ancho que la camisa, su medida va en `WAIST`.

**Cambiar un animal.** Su cuerpo y sus articulaciones están en `tools/beasts.mjs`; su pelo, en `gfx/coats.ts`; su paso, en `WAYS` (`gfx/beast.ts`): altura de la cadera, cuánto levanta cada pie y cuánto arquea la espalda al galope.

**Cambiar lo que crece en el campo.** La lista de especies y dónde sale cada una está en `gfx/plants.ts`; sus dibujos, en `tools/bake-flora.py`.

**Añadir un grito.** Una frase más en `SHOUTS` (`game/voice.ts`). Se sintetiza la primera vez que alguien la dice.

**Ajustar la recogida.** `LOAD`, `BLOWS`, `BEAT` y `cap()` en `game/crew.ts`. `VEIN` decide qué rocas llevan oro.

**Añadir un foco.** Una entrada en `GUNS` (`game/guns.ts`) y su modelo en `SHAPES` (`gfx/foci.ts`).

**Añadir una criatura o un don al Umbral.** `POOL` o `GIFTS`, en `game/waves.ts`.

**Añadir una defensa.** Una entrada en `PIECES` y su modelo en `MODEL` (`game/works.ts`).

**Cambiar la partida guardada.** Si `Save` deja de ser compatible, sube su versión en `game/game.ts` y en `boot.ts`. Las partidas con otra versión se ignoran.

**Escribir un shader.** Usa `material()` y las funciones de `gfx/glsl.ts`, para compartir luz, niebla y sombras. Para que proyecte sombra, dale un `depthMaterial()` con `view.cast()`; si nunca se mueve y hay muchos, `view.root()` guarda su sombra y ahorra dibujarla en cada fotograma. Los mapas de sombra se leen en el shader de fragmentos: hacerlo en el de vértices bloquea algunos controladores de Windows. Dos cosas obligan a Direct3D a compilar otra vez en el primer dibujo, en cada visita y con la página parada: escribir en dos imágenes a la vez y los atributos enteros sin normalizar. Los números enteros se guardan normalizados y el shader los multiplica por 255.

**Añadir una escena de cámara.** `hero.rig.stage(unidad, segundos)`.

**Código que corre en cada fotograma.** Reutiliza vectores y listas, recorre con índice y usa `len()` y `len3()` de `world/metric.ts` en lugar de `Math.hypot`: así el recolector de memoria casi no trabaja.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| «Tu navegador tiene desactivada la aceleración gráfica» | Activar la aceleración por hardware en los ajustes del navegador |
| Algo no proyecta sombra o falta en pantalla | Mirar la consola: WebGL avisa ahí de los dibujos que rechaza |
| Un cambio en el terreno no se ve | Falta subir `KEY`, o borrar los datos del sitio |
| Tras publicar sigue la versión anterior | El *service worker* la sirve una vez más; recargar de nuevo |
| La dirección pública no cambia al publicar | Se publicó como vista previa; ver [Despliegue](DESPLIEGUE.md) |
| `npm run smoke` no encuentra Chrome | Indicar la ruta en la variable `CHROME` |
| `npm run typecheck` deja archivos en `dist` | Compilar después con `npm run build:client` |
