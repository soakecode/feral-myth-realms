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
- `obra.test.ts` levanta la isla entera y busca lo que no debe verse: caras del revés, escaleras en las que alguien se queda parado, terreno que asoma por un suelo, rocas en el aire, muebles o paredes dentro de un cuerpo, cámaras metidas en un muro. Recorre también los sitios de cada escena y comprueba que hay paso y asiento. Tarda un minuto y medio.
- `golpe.test.ts` comprueba el combate cuerpo a cuerpo: los tiempos de cada ataque, dónde toca el filo, la vibración y los empujones.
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

Medido en un portátil con procesador Ryzen 5 3500U y gráfica integrada Radeon Vega 8, enchufado, con la ventana a 1872 × 872 puntos. La partida está avanzada: 44 soldados y 22 campesinos en Aliso, el sitio más cargado de la isla, en primera persona. La segunda columna es con el equipo libre; la tercera, con otros programas ocupando el procesador entero.

| Calidad | Fotogramas, equipo libre | Fotogramas, equipo ocupado |
|---|---|---|
| Ligera | 59–60 | 51–60 |
| Media | 60 | 41–51 |
| Alta | 60 | 39–45 |
| Cinemática | 60 | 31–40 |

| Carga | Resultado |
|---|---|
| Primera visita | 5355 KB, lista en 17 s |
| Segunda visita | 0 KB, lista en 11 s |
| Visitas siguientes | 0 KB, lista en 4–5 s |
| Cambiar de calidad en plena partida | menos de medio segundo |

En una pantalla de 60 Hz el tope son 60 fotogramas. La gráfica de un portátil comparte energía con el procesador: con otros programas trabajando puede ir a poco más de la mitad de su velocidad, y la resolución se ajusta a la que haya en cada momento. La carga también se resiente: con el procesador ocupado, la primera visita llega a 30 s.

**Medir un cambio.**

- Mide la versión de antes y la nueva seguidas, en los mismos sitios y con lo mismo abierto. Hazlo con una partida avanzada: con la recién empezada apenas hay gente en pantalla.
- Mide la gráfica con su propio reloj (`EXT_disjoint_timer_query_webgl2`); el tiempo entre fotogramas mezcla procesador, gráfica y espera de la pantalla.
- `__fmr().game.engine.view.adapt = () => {}` deja quieta la resolución mientras se comparan dos imágenes.
- Un shader con un `define` que la gráfica aún no ha usado detiene el juego la primera vez que se dibuja, aunque se haya compilado aparte. La calidad se pasa por variables.

## Recetas

**Cambiar el generador de la isla.** Sube el número de `KEY` en `world/worker.ts`. Sin ese cambio, quien ya haya jugado seguirá viendo la isla anterior.

**Añadir una casa.** `house()`, en `world/house.ts`, con sus medidas, plantas, puerta y oficio. El oficio decide los muebles (`world/rooms.ts`), si hay fuego y a qué va allí la gente. Después, `npx vitest run test/casas.test.ts` dice si se puede llegar a todo.

**Cambiar la escena del menú.** `HOME` (cámara, objetivo y hora) y `BAND` (dónde está cada héroe), en `play.ts`. Después, `npm run build:client` y `npm run portada` repiten las dos fotos que se ven mientras carga el juego y `public/tarjeta.jpg`, la imagen que acompaña a un enlace compartido. Compila otra vez para que entren en la versión.

**Construir una pieza.** `Builder` (`gfx/build.ts`) dibuja y a la vez deja su colisión. `box`, `drum`, `beam`, `turned`, `drape` y `tube` ya gastan las aristas y llevan su material; con `quad` hay que dar a cada cara el sentido de su normal, y lo que se vea por los dos lados va dentro de `b.open()`. `npx vitest run test/obra.test.ts` avisa si algo queda del revés o si lo dibujado no coincide con lo que estorba.

**Añadir algo a la calle.** Una función en `world/props.ts` y su sitio en el lugar que corresponda de `world/dress.ts`. `Yard.by()` busca hueco junto a una casa y `Yard.about()`, por los alrededores.

**Añadir un lugar.** Una entrada en `PLACES` y, si lleva camino, otra en `LINKS` (`world/layout.ts`); su guarnición e ingresos en `HOLD` (`game/defs.ts`). Un tipo nuevo de lugar necesita además su función en `SITE` (`world/sites.ts`). También hay que subir `KEY`.

**Añadir un enemigo.** Una entrada en `SPECS` (`game/defs.ts`) y su identificador en la guarnición de algún lugar. Las animaciones disponibles son las de `cast.bin`.

**Añadir un tiempo.** Una entrada en `WEATHER` (`game/weather.ts`) con sus nubes, niebla, lluvia, viento, duración y lo que puede venir después. Para verlo al momento: `__fmr().game.weather.set('tormenta', 5)`.

**Ajustar el valor de un enemigo.** `NERVE`, en `game/tactics.ts`: 1 es un saqueador. `relief()` decide quién acude al cuerno.

**Cambiar un botón del mando.** `PLAIN` y `WITH_LB`, en `game/pad.ts`: cada botón pulsa una tecla. El rótulo va en `PAD_KEYS`, con los nombres de Xbox: `caps()` los cambia por los de PlayStation cuando el mando es de Sony. Los símbolos `✕ ○ □ △` son una fuente de 1 KB que dibuja `node tools/glyphs.mjs` en `ui/pad.css`.

**Añadir un edificio, un talento o un poder.** `BUILD`, `PERKS` y `POWER`, en `game/defs.ts`. El efecto se aplica en `game/war.ts`, `game/hero.ts` o `game/game.ts`.

**Añadir una escena.** Sus líneas van en `SCENES` (`game/tale.ts`). Una línea puede ofrecer hasta tres respuestas, y cada respuesta puede dejar una marca que después se consulta con `story.has()`. Para que ocurra algo mientras se habla, añade indicaciones a la línea: `go: 'fire'` echa a andar hacia un sitio, `sit: true` espera a estar sentados, `shot: 'over'` elige el plano, `mood: 'sad'` cambia la voz y la cara, `beat: 0.8` guarda silencio antes de hablar. Los sitios son los de `mark()`, en `game/marks.ts`. Una palabra entre `*asteriscos*` lleva el énfasis. Si forma parte del recorrido, necesita además un paso en `STEPS`; el orden de esa lista es el de la historia. `npm test` comprueba que las escenas obligadas existen, que las frases caben en el cuadro y que toda decisión deja su marca.

**Añadir un vecino.** Una entrada en `SOULS` (`game/town.ts`): nombre, oficio, aspecto (`WEAR`, en `game/wear.ts`) y lo que dice. Una frase puede depender del paso de la historia, de una marca, de la hora, de la lluvia o de la habitación.

**Añadir un encargo.** Una entrada en `ERRANDS` (`game/town.ts`): quién lo pide, desde qué paso, sus etapas (`look`, `tell`, `give`, `slay`) y la recompensa. Las respuestas dejan marcas que la historia consulta con `story.has()`.

**Añadir un papel.** Una página más en `PAPERS`, bajo el nombre del edificio y en el orden de sus libros.

**Añadir un personaje.** Una entrada en `PEOPLE` (`game/tale.ts`), su tono de piel, pelo y ojos en `LOOKS` (`gfx/faces.ts`), sus facciones y su peinado en `PEOPLE` (`tools/people/heads.py`) y su voz en `V` (`tools/voices/cast.py`). Después se rehacen `heads.bin` y las voces; ver [Recursos](RECURSOS.md#volver-a-generarlos).

**Escribir un movimiento.** Una entrada en `gfx/gait.ts`: posturas a lo largo del ciclo, con los pies sobre el suelo y las manos, si hace falta, en un punto. Se calcula la primera vez que se usa. Para tomarlo de una persona real, una línea en `MAKE` (`tools/people/moves.py`) con la toma y los fotogramas; `moves.py find` busca en una toma los trozos que mejor se repiten; `calm` suaviza los gestos demasiado amplios y `near` recoge los brazos hacia el cuerpo.

**Cambiar una prenda.** Cada conjunto es una función de `tools/people/people.py`: qué prendas lleva, de qué tejido, con qué color y qué tapa a qué. `python tools/people/people.py tools/.cache/people nombre` lo pinta en un minuto y `node tools/bake-cast.mjs none` lo empaqueta. Con `again` al final conserva los dibujos y rehace solo la forma y los pesos, en unos segundos. `LAW`, en `outfit.py`, dice cómo cuelga lo que baja de la cintura: `legs` hasta la rodilla, `gown` si baja más, `full` si además tiene vuelo. `hands()` y `gloves()` cierran el puño alrededor de un mango del grosor que se les dé.

**Cambiar un arma o un casco.** Su forma está en `tools/cast.mjs`; `node tools/bake-cast.mjs nombre` la esculpe y la empaqueta. Lo que cae sobre los hombros lleva `ride` en su receta y se mueve con la ropa de debajo.

**Cambiar un animal.** Su cuerpo y sus articulaciones están en `tools/beasts.mjs`; su pelo, en `gfx/coats.ts`; su paso, en `WAYS` (`gfx/beast.ts`): altura de la cadera, cuánto levanta cada pie y cuánto arquea la espalda al galope.

**Cambiar lo que crece en el campo.** La lista de especies y dónde sale cada una está en `gfx/plants.ts`; sus dibujos, en `tools/bake-flora.py`.

**Ajustar un golpe.** Los tiempos salen de la animación (`arcOf()`, en `game/blow.ts`); la velocidad, el alcance, el empuje y el aturdimiento están en el `combo` de cada héroe y en los ataques de cada enemigo (`game/defs.ts`). La pausa del impacto es `bite()` y la fuerza de la vibración, `haptics.give()`, en `game/game.ts`.

**Cambiar cómo habla alguien.** El timbre está en `V` y lo que hace cada estado de ánimo, en `MOOD`, los dos en `tools/voices/cast.py`. Las pausas, y la voz del dispositivo, siguen a `MOODS` (`game/prose.ts`). Una frase nueva o corregida se queda en texto hasta que se graba: `lines.mjs`, `read.py` y `pack.py`, en ese orden. `npx vitest run test/voz.test.ts` dice si falta alguna.

**Añadir un grito.** Una frase más en `SHOUTS` (`game/voice.ts`), y grabarla.

**Ajustar la recogida.** `LOAD`, `BLOWS`, `BEAT` y `cap()` en `game/crew.ts`. `VEIN` decide qué rocas llevan oro.

**Añadir un foco.** Una entrada en `GUNS` (`game/guns.ts`) y su modelo en `SHAPES` (`gfx/foci.ts`).

**Añadir una criatura o un don al Umbral.** `POOL` o `GIFTS`, en `game/waves.ts`.

**Añadir una defensa.** Una entrada en `PIECES` y su modelo en `MODEL` (`game/works.ts`).

**Cambiar la partida guardada.** Si `Save` deja de ser compatible, sube su versión en `game/game.ts` y en `boot.ts`. Las partidas con otra versión se ignoran.

**Escribir un shader.** Usa `material()` y las funciones de `gfx/glsl.ts`, para compartir luz, niebla y sombras. Para que proyecte sombra, dale un `depthMaterial()` con `view.cast()`; si nunca se mueve y hay muchos, `view.root()` guarda su sombra y ahorra dibujarla en cada fotograma. Los mapas de sombra se leen en el shader de fragmentos: hacerlo en el de vértices bloquea algunos controladores de Windows. Dos cosas obligan a Direct3D a compilar otra vez en el primer dibujo, en cada visita y con la página parada: escribir en dos imágenes a la vez y los atributos enteros sin normalizar. Los números enteros se guardan normalizados y el shader los recupera con `floor(x * 255. + .5)`. Una tabla que se consulta con un índice distinto en cada punto entra como `uniform` (`uKind`, en `gfx/cast.ts`): escrita con `const` dentro del shader, Direct3D la copia entera en cada punto, y una tabla de dieciséis valores llegó a doblar el coste del fotograma. Dentro de una línea larga, comenta con `/* */`: un `//` deja fuera todo lo que venga detrás.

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
