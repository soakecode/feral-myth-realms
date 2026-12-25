# Arquitectura

El juego es una sola página estática. No tiene servidor ni base de datos: el mundo se genera en el navegador y la partida se guarda en él.

- **Lenguaje y compilación:** TypeScript y Vite.
- **Gráficos:** WebGL 2. Three.js se usa como capa fina (contexto, matrices, geometrías); los materiales y el proceso de imagen son propios.
- **Unidades:** metros. +X es este, +Z es sur, el mar está en `y = 0` y un giro de 0 radianes mira a +Z.

## Arranque

```
index.html ── se pinta el menú
   │
boot.ts ──┬── worker.ts: genera la isla, o la recupera de IndexedDB
          ├── play.js y cast.bin: se descargan en paralelo
          └── tras el primer pintado: play.ts → stage()
                 1. primera visita: compila los shaders y dibuja un triángulo con cada uno, con una isla vacía
                 2. con la isla lista: motor, texturas pequeñas y menú vivo
                 3. en segundo plano: shaders que el menú no usa, el suelo definitivo y texturas grandes
```

- El menú responde desde el primer momento: se puede elegir héroe mientras la isla se prepara.
- El motor espera a que el menú esté pintado, porque al arrancar ocupa la tarjeta gráfica.
- Un shader con `late: true` no retrasa el menú: lo que lo usa aparece en cuanto está compilado.
- El suelo tiene dos versiones del mismo shader. Con la primera, que se compila en la mitad de tiempo, arranca el juego; la segunda se dibuja más deprisa y la releva a los pocos segundos.
- El *service worker* guarda todo el juego tres segundos después de la carga. Las visitas siguientes no descargan nada.

## La isla

`world/gen.ts` crea siempre la misma isla, a partir de semillas fijas:

1. Relieve general en una malla de 6 m: costa, macizos, lago y río.
2. Erosión hidráulica con 62.000 gotas sobre una malla de 3 m.
3. Suelo nivelado para cada lugar de `layout.ts` y estribos del puente.
4. Caminos: la ruta más barata entre lugares según la pendiente real.
5. Campo final de 2048 × 2048 alturas (una cada 1,5 m) con detalle de roca.
6. Normales, cuatro capas de cubierta (senda, bosque, orilla de la senda y tierra sembrada, y suelo pisado), árboles y rocas.

El procesador y los shaders leen los mismos datos, así que los pies, la hierba y las colisiones coinciden con lo que se ve.

`world/solids.ts` lleva las colisiones y las rutas a pie sobre celdas de 2 m. Los troncos y las rocas son cilindros con su grosor real, igual para el cuerpo que para la cámara.

## Los edificios

`world/sites.ts` levanta cada lugar con piezas a tamaño real (`gfx/build.ts`). Todo edificio devuelve además su plano (`Plan`, en `world/rooms.ts`): plantas, puertas, escaleras, ventanas y de qué oficio es.

- **Muebles.** `world/rooms.ts` amuebla cada planta según el oficio. Se hace la primera vez que alguien se acerca, repartido en varios fotogramas, y los edificios lejanos devuelven su memoria. Ninguna pieza puede cortar el paso a otra: antes de colocarla se comprueba que las demás sigan al alcance desde la puerta.
- **Camino.** `world/indoor.ts` conoce el suelo de cada planta y encuentra el paso de cualquier punto a cualquier otro por puertas y escaleras. Lo usan vecinos, tropas y enemigos.
- **Qué se dibuja.** Solo las habitaciones que se ven por una puerta abierta o un hueco sin hoja, y de ellas, la planta que toca.
- **Luz.** Cada habitación es una caja en la que el cielo cuenta menos. Lo que entra por las ventanas se calcula al amueblarla, y las velas y los hogares suman la suya.
- **La calle.** `world/dress.ts` coloca alrededor de las casas huertos, carros, tenderetes, colmenas, leña o redes (`world/props.ts`), buscando sitio libre fuera de sendas y solares.

`game/rooms.ts` abre las puertas, atiende a lo que se puede usar y lleva la cuenta de lo gastado.

## La imagen

Cada fotograma se dibuja en este orden:

1. **Sombras:** dos cascadas, de 32 y 126 m alrededor del héroe, con bordes suaves. La sombra del bosque se guarda en un mapa aparte, que se renueva por partes en varios fotogramas cuando el héroe avanza (2,6 m la cascada cercana, 8 m la lejana) o el sol gira; sobre una copia se dibuja lo que se mueve. La visibilidad del sol a gran distancia se calcula aparte sobre el relieve.
2. **Cuerpos:** personajes, animales y armas. Escriben su color y, en el canal alfa, cuánto se ha movido cada punto desde el fotograma anterior.
3. **El resto en HDR:** terreno, bosque, plantas, edificios, agua y cielo. Los árboles pasan antes por una pasada de profundidad que evita pintar hojas ocultas.
4. **Oclusión ambiental:** oscurece rincones y contactos a partir de la profundidad.
5. **Luz en el aire:** los rayos de sol recorren las cascadas de sombra; cada antorcha añade su halo.
6. **Desenfoque de lente:** se enfoca solo, en la mira o en quien protagoniza la escena.
7. **Suma en el tiempo:** cada fotograma mira por un punto distinto de cada píxel, y `resolve` los reúne siguiendo el movimiento de la cámara y de cada cuerpo. De ahí salen los bordes limpios, y una imagen con todas las líneas de la pantalla a partir de otra más pequeña.
8. **Resplandor.**
9. **Imagen final:** exposición, curva ACES, color, aberración cromática leve en los bordes y nitidez.

La imagen y la profundidad de cada fotograma se guardan para el siguiente: de ahí salen los reflejos del agua y el humo que se funde con las paredes.

Todos los materiales comparten un único conjunto de variables, `U`, y un único modelo de luz, en `gfx/glsl.ts`: brillo GGX, luz del cielo y rebote del suelo. Las llamas cercanas dejan su destello en metales, cuero y pelo, y en las habitaciones las paredes devuelven parte de su luz. Bajo los árboles la exposición sube poco a poco, como el ojo al acostumbrarse.

| | Ligera | Media | Alta | Cinemática |
|---|---|---|---|---|
| Mapa de sombras | 768 | 1024 | 2048 | 3072 |
| Lecturas por sombra | 4 | 4 | 8 | 12 |
| Oclusión (cortes × pasos) | – | 1 × 4 | 2 × 4 | 3 × 5 |
| Pasos de luz en el aire | – | 10 | 20 | 32 |
| Pasos de reflejo en el agua | – | 16 | 20 | 32 |
| Desenfoque de lente | – | en escenas | siempre | siempre |
| Relieve de la piedra | – | – | 10 pasos | 18 pasos |
| Motas en el aire | 120 | 260 | 480 | 760 |
| Hierba | 45 % | 75 % | 100 % | 120 % |
| Resolución interna | 50–72 % | 50–77 % | 58–87 % | 66–100 % |
| Líneas máx. | 720 | 900 | 1440 | 2160 |

Los valores están en `TIERS` (`gfx/view.ts`). Los que afectan a los shaders se compilan dentro de ellos y solo se recompilan los que cambian.

El modo automático elige Ligera en pantallas táctiles, Alta en tarjetas dedicadas recientes y Apple M, y Media en el resto; si aun así va lento, baja un nivel. `View.adapt()` ajusta la resolución interna cada 1,2 s: la baja si un fotograma pasa de 22 ms y la sube si queda por debajo de 17,4 ms.

**El tiempo.** `game/weather.ts` decide qué cielo toca y con qué fuerza, y lo deja en `sky.air`: nubes, niebla, lluvia, suelo mojado, destello y viento. `Sky.overcast()` lo convierte en luz —quita sol y lo reparte por toda la bóveda— y en `U.uAir`, que leen los demás shaders: las nubes se cierran, las superficies que miran arriba se oscurecen y brillan, el terreno llano junta charcos con ondas y el mar levanta oleaje. `gfx/rain.ts` dibuja la lluvia y las salpicaduras en una sola llamada, en una caja que acompaña a la cámara. En Media, a 1264 × 624, una tormenta en Aliso cuesta entre 0,5 y 2 ms más por fotograma que un cielo despejado y se mantiene a 60 fps.

**Plantas.** `gfx/plants.ts` siembra la hierba, los helechos, las zarzas y las flores en la propia tarjeta gráfica: cada mata se pregunta qué crece allí según el bosque, la altura, la senda y el suelo pisado, y elige su dibujo en `flora.webp`. La hierba corta es malla (`gfx/grass.ts`) y se aparta al paso.

**Animales.** El caballo, el lobo y el ciervo se esculpen en `tools/beasts.mjs` alrededor de sus articulaciones y comparten un esqueleto de veinticuatro huesos, orejas o mandíbula incluidas. `gfx/coats.ts` les hace crecer el pelo mechón a mechón sobre la piel: la crin y la cola del caballo, el pelaje de invierno del lobo, la gola del venado. `gfx/beast.ts` los mueve: la longitud del tranco y el tiempo que cada pie pasa en el suelo salen de la velocidad y de la altura de la cadera; el pie que pisa se queda donde está, y la pata calcula cómo alcanzarlo. Al paso, los pies caen de uno en uno; al trote, por diagonales; al galope, casi juntos. Las aves de `gfx/birds.ts` y las gallinas de `gfx/hens.ts` comparten una llamada por especie y se mueven en el shader. `game/fauna.ts` los guía; no cuentan como combatientes.

**Distancia.** Los árboles tienen malla completa, malla simplificada e imagen plana. Las figuras lejanas usan una malla reducida. La roca lleva el dibujo a tres tamaños, y de cerca y de lejos se ve el que corresponde.

**Cuerpos.** Se esculpen como volúmenes en `tools/bodies.mjs`, y `tools/atlas.mjs` pasa a dibujos lo que los triángulos no pueden llevar: relieve, sombra, brillo y color de cada costura, cota o hebilla. Las láminas del héroe que se juega se cargan las primeras, a tamaño completo.

**Ropa por capas.** Al empaquetar, `tuck()` hace que la pierna siga a la tela que la cubre, `gird()` ajusta la camisa y el cinturón, y `veil()` mide cuánta ropa tiene encima cada punto. El shader dibuja ese punto un poco más hondo, y así la capa de fuera tapa siempre a la de dentro aunque la tela se pliegue.

**Pieles.** El manto del Guardián y del Berserker y la cresta y la capucha de sus cascos son cientos de mechones, cada uno tendido sobre el siguiente (`gfx/pelts.ts`).

**Caras.** Cada cabeza se esculpe con volúmenes a partir de una ficha de rasgos (`gfx/faces.ts`) la primera vez que hace falta: unos 30.000 triángulos de cerca y entre 1.000 y 2.000 a partir de 9 m. La piel, el pelo y los ojos tienen su propio material en `gfx/cast.ts`: la piel deja pasar algo de luz, el pelo se deshace en mechones por las puntas y el ojo lleva un brillo fijo. La mandíbula y los párpados se mueven en el shader.

## La cámara y el cuerpo

`Rig` (`game/camera.ts`) es la única que mueve la cámara durante la acción. Cada fotograma calcula el encuadre que toca y lo mezcla con el anterior, siempre con salida y llegada suaves.

| Encuadre | Cuándo | Rasgos |
|---|---|---|
| Tercera persona | Por defecto | Sobre el hombro; el brazo se acorta ante una pared, un tronco o un techo; el campo de visión se abre al correr |
| Primera persona | Un toque de `V`, o al usar la mira de un foco | Balanceo del paso, inclinación en los giros, brazos y armas a la vista |
| Segunda persona | `V` mantenida | Desde quien tiene delante al héroe: un rival, un aliado o, a solas, de frente. `A` y `D` se invierten para que coincidan con la pantalla |
| Escena | Cae un jefe, se perdona a alguien o muere el héroe | `rig.stage(quién, segundos)`. Cualquier acción devuelve el control |

- El temblor parte de un valor de trauma entre 0 y 1 (`rig.trauma`) y crece con su cuadrado. `rig.jolt()` añade el empujón de un golpe en su dirección.
- Los disparos y la selección de objetivo usan `rig.sight`, la línea de mira limpia, sin temblor ni transiciones.
- Los suavizados de `game/motion.ts` tienen en cuenta la duración exacta de cada fotograma: el movimiento es igual a 30 que a 144 imágenes por segundo.

### Primera persona

Los brazos que se ven en primera persona son otros, esculpidos con todo su detalle (`tools/arms.mjs`), con quince huesos por mano. `gfx/arms.ts` calcula hombro, codo, muñeca y dedos a partir de dónde está la mano y hacia dónde apunta lo que lleva; `game/stance.ts` describe los movimientos de cada héroe con las armas, los focos, el escudo y las manos vacías. Usan su propia lente, para que no atraviesen las paredes, y del cuerpo solo queda la sombra: al mirar abajo se ven las piernas; la cabeza, los brazos y el cuello quedan ocultos. `Figure.behind()` mantiene el pecho debajo de los ojos cuando el cuerpo se inclina al correr.

### Movimiento

`gfx/gait.ts` contiene las animaciones escritas para la isla: andares de hombre, mujer, viejo, niño, soldado o cargado, carreras, esperas, conversación y oficios. Los pies siguen una trayectoria sobre el suelo y las rodillas se ajustan a ella. La cadencia sale de la velocidad real, y los pasos lentos y rápidos se mezclan entre sí.

`Walker` (`game/unit.ts`) es el modo de estar de quien no pelea: arranca y frena con peso, gira el cuerpo antes de andar, mira a quien pasa y ocupa asientos, camas y puestos de trabajo. `game/folk.ts` decide qué hace cada vecino según la hora y el tiempo.

`Figure.update()` (`gfx/figure.ts`) mezcla las animaciones y después corrige el cuerpo con `gfx/limb.ts`:

- **Pies:** cada uno busca el suelo que tiene debajo, la planta sigue la pendiente y la cadera baja hasta que ambos llegan. Se aplica a menos de 14 m.
- **Manos:** `left` y `right` llevan cada mano a un punto. Sujetan los focos con las dos.
- **Capa:** tres tramos que cuelgan de los hombros, calculados en pasos fijos. El viento y la marcha la llevan hacia atrás; las caderas deciden hacia dónde mira y solo en una caída larga sube por encima de los hombros.
- **A caballo:** la cadera va a la silla, los pies a los estribos y una mano a las riendas. El jinete se alza al ritmo del trote y, al galope, se queda en pie sobre los estribos.

## La historia

`game/tale.ts` contiene los textos y el orden de los pasos: personas, escenas, actos, diario y ecos. `game/story.ts` los pone en marcha: coloca a la gente, abre las conversaciones, mueve la cámara y comprueba cuándo termina cada paso. `war.ts` consulta a la historia en cuatro momentos: qué objetivo mostrar, si un lugar está en calma, si un capitán se rinde y qué ofrecer al pulsar `E`.

El paso actual y las decisiones se guardan como una lista de marcas. Al abrir una partida, la historia avanza sola por los pasos que ya estén cumplidos.

**Vecinos y encargos.** `game/town.ts` reúne a la gente del lugar, lo que dice según la hora, el tiempo y la historia, los papeles que se leen en las casas y los encargos con sus pasos. `game/errands.ts` contiene las reglas: a quién se le ocurre pedir algo, qué cuenta como hecho y qué se gana.

## La recogida

`game/crew.ts` lleva a campesinos y soldados que recogen. Cada uno guarda su orden (`Gather`) y pasa por tres estados: ir, trabajar y cargar. Los árboles y las rocas son los del generador, sin copias; una roca da hierro u oro según el mismo número que decide el color de sus vetas en `gfx/flora.ts`. El ritmo por minuto que se muestra sale de lo que tardó cada viaje.

`ui/command.ts` traduce ratón, teclado y toques en órdenes. Las tareas se guardan con la partida.

## El sonido

Todo se calcula en el dispositivo, sin archivos ni servicios externos.

- **Efectos.** `game/synth.ts` y `sounds.ts` son recetas. `synth.worker.ts` las cocina al empezar, en unos tres segundos, sin parar la imagen.
- **Voces.** `game/speech.ts` convierte texto en español en voz: separa los sonidos, coloca el acento y modela la garganta con filtros. Da los gritos de tropa y enemigos y, si el dispositivo no tiene una voz en español adecuada, los diálogos. `game/voice.ts` reparte las gargantas y elige entre la voz del navegador y la propia.
- **Boca.** `voice.mouth()` da la apertura en cada momento y mueve la mandíbula de quien habla.
- **Música.** `game/score.ts` compone frase a frase para cinco ambientes: día, noche, combate, Umbral y combate en el Umbral.
- **Espacio.** `game/audio.ts` mezcla, coloca cada sonido a su distancia y añade el eco del lugar.

## El Umbral

Es una arena aparte, a gran altura sobre el mar y lejos de la isla. Se construye la primera vez que se entra. Mientras se está dentro, la cámara dibuja solo la capa 2: la isla no se dibuja ni se actualiza.

| Capa | Contenido |
|---|---|
| 0 | La isla |
| 1 | Lo que proyecta sombra |
| 2 | El Umbral y todo lo que se ve en ambos sitios: personajes, efectos y focos |

`game/waves.ts` decide qué criaturas forman cada oleada y qué dones se ofrecen. `game/rift.ts` lleva la partida.

## Archivos

Todo cuelga de `apps/client/src/realm/`.

| Archivo | Responsabilidad |
|---|---|
| `boot.ts` | Menú, arranque del generador y errores de carga |
| `play.ts` | Escena del menú, bucle principal y paso a la partida |
| `engine.ts` | La isla dibujada, sin reglas de juego |
| `world/layout.ts` | Medidas, lugares, caminos, río y puente |
| `world/gen.ts`, `worker.ts` | Generación y guardado de la isla |
| `world/patterns.ts` | Texturas pequeñas de microrrelieve y ruido |
| `world/ground.ts` | Consulta de alturas, normales y bosque |
| `world/sites.ts`, `gfx/build.ts` | Los lugares y las piezas con que se construyen |
| `world/house.ts`, `keep.ts` | Casas, torres, murallas y castillo |
| `world/rooms.ts` | Planos y muebles de cada oficio |
| `world/indoor.ts` | El camino por dentro de los edificios |
| `world/props.ts`, `dress.ts` | Lo que hay en la calle y dónde se coloca |
| `world/solids.ts` | Colisiones, rayos y navegación |
| `world/metric.ts` | Longitudes de vectores en el código que corre en cada fotograma |
| `world/umbral.ts` | La arena del Umbral |
| `gfx/view.ts` | Pasadas, sombras, niveles de calidad y resolución dinámica |
| `gfx/post.ts` | Shaders de pantalla: oclusión, luz en el aire, lente, resplandor e imagen final |
| `gfx/glsl.ts` | Luz, niebla y funciones comunes de los shaders |
| `gfx/terrain.ts`, `flora.ts`, `sky.ts` | Terreno y agua, árboles y rocas, cielo |
| `gfx/grass.ts`, `plants.ts` | Hierba y plantas |
| `gfx/cast.ts`, `figure.ts`, `beast.ts` | Dibujo de los cuerpos, animación humana y paso de los animales |
| `gfx/gait.ts` | Andares, posturas, gestos y oficios |
| `gfx/arms.ts` | Los brazos en primera persona |
| `gfx/limb.ts` | Brazos y piernas que llegan a un punto |
| `gfx/faces.ts`, `packs.ts` | Cabezas de los personajes; cargas y herramientas |
| `gfx/pelts.ts`, `coats.ts` | Pieles que se visten; pelo de los animales |
| `gfx/foci.ts`, `bolts.ts` | Focos en la mano, disparos y rayos |
| `gfx/fx.ts` | Partículas, marcas, estelas y barras de vida |
| `gfx/motes.ts`, `rain.ts` | Polvo, polen y brasas en el aire; lluvia |
| `gfx/deer.ts`, `birds.ts`, `hens.ts` | Cornamentas, aves y gallinas |
| `gfx/textures.ts` | Carga de superficies y cálculo de sus relieves |
| `game/defs.ts` | Datos: héroes, enemigos, edificios, tropas, talentos y objetos |
| `game/game.ts` | Reglas del combate, botín, guardado y paso del día |
| `game/hero.ts` | Movimiento, ataques, habilidades y caballo |
| `game/stance.ts` | Qué hacen las manos en primera persona |
| `game/camera.ts` | Vistas, transiciones, temblor, enfoque y escenas |
| `game/motion.ts` | Curvas, muelles y ruido suave |
| `game/unit.ts` | Cuerpo común, andares e inteligencia de tropas y enemigos |
| `game/folk.ts`, `wear.ts` | La jornada de los vecinos; su ropa |
| `game/town.ts`, `errands.ts` | Vecinos, papeles y encargos: textos y reglas |
| `game/rooms.ts` | Puertas, luz de interior y lo que se usa en las casas |
| `game/tactics.ts` | Lo que el enemigo hace en grupo: cuerno, miedo y escudos |
| `game/weather.ts` | El tiempo, los rayos y su efecto en el combate |
| `game/fauna.ts` | Ciervos, aves, gallinas y el ciervo blanco |
| `game/war.ts` | Lugares, economía, edificios, tropas, asaltos y asedio |
| `game/crew.ts` | Campesinos, recursos, depósitos y recogida |
| `game/tale.ts`, `story.ts` | Textos de la historia y su desarrollo |
| `game/guns.ts` | Focos: puntería, disparo, recarga y mejoras |
| `game/agile.ts` | Deslizarse, muros, Garra, Alas y agua |
| `game/works.ts` | Defensas colocadas a mano |
| `game/rift.ts`, `waves.ts` | El Umbral: oleadas, dones y puntuación |
| `game/audio.ts` | Mezcla y espacio |
| `game/score.ts` | Composición de la música |
| `game/speech.ts`, `voice.ts` | Voz sintética en español y reparto de voces |
| `game/synth.ts`, `sounds.ts` | Receta de cada sonido; se cocinan en `synth.worker.ts`, fuera del hilo que dibuja |
| `game/input.ts`, `pad.ts` | Teclado, ratón y pantalla táctil; mando |
| `ui/hud.ts`, `map.ts` | Interfaz, paneles y mapa |
| `ui/talk.ts`, `panels.ts` | Conversaciones, tarjetas de acto y dones |
| `ui/arms.ts`, `works.ts` | Mira y focos; barra de construcción |
| `ui/command.ts` | Vista de mando: selección, órdenes y grupos |
| `ui/touch.ts` | Controles táctiles: cada botón declara cuándo se muestra |

## Datos en el navegador

| Dónde | Clave | Contenido |
|---|---|---|
| IndexedDB `fmr-realm`, almacén `world` | `isla-5` | La isla generada |
| localStorage | `fmr-realm` | La partida (`Save`, versión 1). `arms`, `works`, `story`, `errands` y `rooms` son opcionales |
| localStorage | `fmr-umbral` | Mejor marca del Umbral |
| localStorage | `fmr-realm-set` | Ajustes |
| localStorage | `fmr-isla` | La isla ya se guardó una vez |
| sessionStorage | `fmrTry` | Reintentos de carga de la portada |
