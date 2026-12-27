# Arquitectura

El juego es una sola página estática. No tiene servidor ni base de datos: el mundo se genera en el navegador y la partida se guarda en él.

- **Lenguaje y compilación:** TypeScript y Vite.
- **Gráficos:** WebGL 2. Three.js se usa como capa fina (contexto, matrices, geometrías); los materiales y el proceso de imagen son propios.
- **Unidades:** metros. +X es este, +Z es sur, el mar está en `y = 0` y un giro de 0 radianes mira a +Z.

## Arranque

```
index.html ── se pinta el menú sobre una foto de su propia escena
   │
boot.ts ──┬── worker.ts: genera la isla, o la recupera de IndexedDB
          ├── play.js, cast.bin y heads.bin: se descargan en paralelo
          └── tras el primer pintado: play.ts → stage()
                 1. primera visita: compila los shaders y dibuja un triángulo con cada uno, con una isla vacía
                 2. con la isla lista: motor, lugares, texturas pequeñas y menú vivo
                 3. en segundo plano: shaders que el menú no usa, el suelo definitivo, los enseres
                    de los lugares que el menú no enseña, las demás caras y texturas grandes
```

- El menú responde desde el primer momento: se puede elegir héroe mientras la isla se prepara.
- La foto de espera (`portada.webp`; en vertical, `portada-v.webp`) está hecha desde el mismo punto y a la misma hora que la escena viva. Cuando la isla aparece, el castillo y los tres héroes siguen en su sitio y solo empiezan a moverse.
- El motor espera a que el menú esté pintado, porque al arrancar ocupa la tarjeta gráfica.
- `View.order()` encarga los shaders antes de levantar los lugares y `View.warm()` los recoge después: mientras el controlador de la gráfica los prepara, el procesador construye. Primero van los pequeños que colocan las imágenes (`View.early`); detrás, los demás, del más lento al más rápido (`slow` en `material()`, en segundos). `sample()`, en `play.ts`, pone una malla de cada material de los edificios para que se encarguen con los demás.
- Las pieles que visten los héroes se tallan una sola vez. `gfx/kept.ts` las guarda junto a la isla y las visitas siguientes empiezan leyéndolas. La clave lleva el nombre del archivo compilado: cada versión del juego talla las suyas y borra las anteriores.
- `skins.webp` trae todos los cuerpos en pequeño para la primera imagen. `Wardrobe` (`gfx/textures.ts`) y `Likeness` (`gfx/heads.ts`) los sustituyen por los definitivos, de los que están más cerca a los que están más lejos.
- Los enseres (`world/dress.ts`) se colocan con el menú ya abierto, un lugar cada pocos fotogramas, salvo los del castillo, que es el que se ve. `War.dressed()` coloca los del siguiente lugar y `Game.begin` termina los que falten.
- Los lugares se construyen con las mismas listas, que `Builder.spare` pasa de uno a otro ya crecidas.
- Un shader con `late: true` no retrasa el menú: `View.rest()` lo encarga cuando ya está abierto, y lo que lo usa aparece en cuanto está compilado.
- Los troncos solo ocupan sitio donde hacen falta: `Solids.plant()` levanta los de cada cuadro de 32 m la primera vez que algo pregunta por él.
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

El procesador y los shaders leen los mismos datos y parten cada cuadro de 1,5 m en los mismos dos triángulos (`Ground.y()` y `groundH()`), así que los pies, la hierba y las colisiones coinciden con lo que se ve.

`world/solids.ts` lleva las colisiones y las rutas a pie sobre celdas de 2 m. Cada pieza choca con la forma que se ve: cajas, cilindros que se estrechan, tejados inclinados, postes ladeados, rampas de caracol y caras sueltas de una malla. Cuerpos, disparos y cámara consultan las mismas piezas. Un cuerpo sube de una zancada hasta 40 cm (`STEP`) y se sostiene en pendientes de hasta 50° (`STEEP`).

Cada escalera está dos veces: una rampa por la que sube el cuerpo y los peldaños que encuentran los pies, los disparos y la cámara.

## Los edificios

`world/sites.ts` levanta cada lugar con piezas a tamaño real (`gfx/build.ts`). Todo edificio devuelve además su plano (`Plan`, en `world/rooms.ts`): plantas, puertas, escaleras, ventanas y de qué oficio es.

- **Muebles.** `world/rooms.ts` amuebla cada planta según el oficio. Se hace la primera vez que alguien se acerca, repartido en varios fotogramas, y los edificios lejanos devuelven su memoria. Ninguna pieza puede cortar el paso a otra: antes de colocarla se comprueba que las demás sigan al alcance desde la puerta.
- **Camino.** `world/indoor.ts` conoce el suelo de cada planta y encuentra el paso de cualquier punto a cualquier otro por puertas y escaleras. Lo usan vecinos, tropas y enemigos.
- **Qué se dibuja.** Solo las habitaciones que se ven por una puerta abierta o un hueco sin hoja, y de ellas, la planta que toca.
- **Luz.** Cada habitación es una caja en la que el cielo cuenta menos. Lo que entra por las ventanas se calcula al amueblarla, y las velas y los hogares suman la suya.
- **Piezas.** `gfx/build.ts` da vigas, sillares, tablas, telas y hierros con las aristas gastadas y la superficie irregular. Con ellas trabajan `world/ware.ts` (menaje, pan, velas, toneles, tejidos), `world/garden.ts` (huertos), `world/stone.ts` (piedras hincadas, losas y peñas) y `world/bridge.ts` (el puente).
- **Caras.** Solo se dibuja el lado al que mira la normal. Lo que se ve por los dos, como una lona o una hoja, se construye dentro de `b.open()`.
- **El suelo.** Bajo cada planta baja el terreno se rebaja (`Ground.sink`), y donde hay algo apoyado no crece la hierba (`b.bed()`).
- **La calle.** `world/dress.ts` coloca alrededor de las casas huertos, carros, tenderetes, colmenas, leña o redes (`world/props.ts`), buscando sitio libre fuera de sendas y solares.

`game/rooms.ts` abre las puertas, atiende a lo que se puede usar y lleva la cuenta de lo gastado.

## La imagen

Cada fotograma se dibuja en este orden:

1. **Sombras:** dos cascadas, de 32 y 126 m alrededor del héroe, con bordes suaves. Todo lo que está quieto —bosque, casas, rocas— guarda su sombra en un mapa aparte, que se renueva por partes en varios fotogramas cuando el héroe avanza (2,6 m la cascada cercana, 8 m la lejana) o el sol gira. En cada fotograma se restauran desde ese mapa las casillas por las que pasó algo y se dibuja encima lo que se mueve. La visibilidad del sol a gran distancia se calcula aparte sobre el relieve.
2. **Cuerpos:** personajes, animales y armas. Escriben su color y, en el canal alfa, cuánto se ha movido cada punto desde el fotograma anterior.
3. **El resto en HDR:** terreno, bosque, plantas, edificios, agua y cielo. Los árboles pasan antes por una pasada de profundidad que evita pintar hojas ocultas.
4. **Oclusión ambiental:** oscurece rincones y contactos a partir de la profundidad.
5. **Luz en el aire:** los rayos de sol recorren las cascadas de sombra; cada antorcha añade su halo.
6. **Desenfoque de lente:** se enfoca solo, en la mira o en quien protagoniza la escena.
7. **Suma en el tiempo:** cada fotograma mira por un punto distinto de cada píxel, y `resolve` los reúne siguiendo el movimiento de la cámara y de cada cuerpo. De ahí salen los bordes limpios, y una imagen con todas las líneas de la pantalla a partir de otra más pequeña.
8. **Resplandor.**
9. **Imagen final:** exposición, curva ACES, color, aberración cromática leve en los bordes y nitidez. La exposición sale de la propia imagen: `meter`, en `gfx/post.ts`, mide su luz en 35 puntos que van cambiando y la recuerda, y el ojo se acostumbra poco a poco al pasar de la calle a una bodega o de una cueva al sol.

La imagen y la profundidad de cada fotograma se guardan para el siguiente: de ahí salen los reflejos del agua y el humo que se funde con las paredes.

Todos los materiales comparten un único conjunto de variables, `U`, y un único modelo de luz, en `gfx/glsl.ts`: brillo GGX, luz del cielo y rebote del suelo. Las llamas cercanas dejan su destello en metales, cuero y pelo, y en las habitaciones las paredes devuelven parte de su luz.

| | Ligera | Media | Alta | Cinemática |
|---|---|---|---|---|
| Mapa de sombras | 768 | 1024 | 2048 | 2560 |
| Lecturas por sombra | 4 | 4 | 8 | 12 |
| Oclusión (cortes × pasos) | – | 1 × 4 | 2 × 4 | 3 × 5 |
| Pasos de luz en el aire | – | 10 | 20 | 32 |
| Pasos de reflejo en el agua | – | 16 | 20 | 32 |
| Desenfoque de lente | – | en escenas | siempre | siempre |
| Relieve de la piedra | – | – | 10 pasos | 18 pasos |
| Luz de lo que no es metal | sencilla | sencilla | completa | completa |
| Motas en el aire | 120 | 260 | 480 | 760 |
| Hierba | 45 % | 75 % | 100 % | 120 % |
| Líneas de la imagen | 640 | 810 | 1440 | 2160 |
| Puntos dibujados por cada uno que se muestra, a lo largo | 52–78 % | 52–80 % | 50–87 % | 54–100 % |
| Detalle lejano, como mínimo | 80 % | 70 % | 50 % | 50 % |
| Líneas, como mínimo | 74 % | 70 % | 62 % | 62 % |
| Tiempo de gráfica por imagen | 12,2 ms | 12,2 ms | 12,6 ms | 13,2 ms |

Los valores están en `TIERS` (`gfx/view.ts`). Todas las calidades comparten los mismos shaders, que los leen de variables: al cambiar de una a otra solo se preparan los pases de pantalla que falten.

**Resolución y detalle.** `Clock` (`gfx/pace.ts`) pregunta a la tarjeta gráfica cuánto tarda en cada imagen y `trim()` ajusta el corte para que quepa en su tiempo. Primero quita puntos; después, hierba, árboles y piezas menudas a lo lejos; líneas, solo si no basta. Lo devuelve en orden inverso. Un procesador lento no emborrona la imagen, porque lo que cuenta es la gráfica. El navegador estira el lienzo hasta llenar la ventana, y cuanto más lo estira, más nitidez se aplica al final. El corte de cada calidad se recuerda para la visita siguiente.

**Modo automático.** Empieza en Ligera en pantallas táctiles, en Alta con tarjetas dedicadas recientes y Apple M, y en Media en el resto. Baja un nivel si, con todo recortado, los fotogramas pasan de 23 ms durante cinco segundos. Sube uno, como mucho una vez por visita, si a la gráfica le sobra la mitad del tiempo durante veinte.

**Conversaciones.** Mientras se habla (`View.staged`) cada imagen dispone de más tiempo, un 50 % en Ligera y Media y un 30 % en las otras dos, y tiene su propio corte: algún fotograma menos y caras con más detalle. Lo que tapan las franjas negras no se pinta (`View.band`).

**Llamadas de dibujo.** Las piezas de cada lugar van en una sola malla, agrupadas y ordenadas por tamaño. En cada fotograma se eligen las que caen en la imagen y ocupan bastantes líneas (`grain`), y salen todas en una llamada. Las hojas de las puertas de un lugar comparten otra malla y giran en el shader según una textura de bisagras. Del bosque se dibuja lo que hay delante de la lente, y los árboles lejanos caben en una llamada. La gente que está a más de unos pasos y todas las sombras de personas van en seis: `gfx/troupe.ts` reúne en una malla común las prendas, las herramientas y las cabezas, y una lista que se envía en cada fotograma dice qué trozo lleva cada uno. Luz, niebla, lámparas y matrices viajan juntas en el bloque `Shared` (`SHARED`, en `gfx/glsl.ts`).

**Envíos a la gráfica.** Las imágenes grandes suben por franjas, una en cada fotograma (`trickle()`, en `gfx/textures.ts`). Si el controlador de la gráfica se reinicia, la página guarda la partida y vuelve a empezar desde ella.

**El tiempo.** `game/weather.ts` decide qué cielo toca y con qué fuerza, y lo deja en `sky.air`: nubes, niebla, lluvia, suelo mojado, destello y viento. `Sky.overcast()` lo convierte en luz —quita sol y lo reparte por toda la bóveda— y en `U.uAir`, que leen los demás shaders: las nubes se cierran, las superficies que miran arriba se oscurecen y brillan, el terreno llano junta charcos con ondas y el mar levanta oleaje. `gfx/rain.ts` dibuja la lluvia y las salpicaduras en una sola llamada, en una caja que acompaña a la cámara. En Media, a 1264 × 624, una tormenta en Aliso cuesta entre 0,5 y 2 ms más por fotograma que un cielo despejado y se mantiene a 60 fps.

**Agua.** `fx.ripple()` deja un anillo en el agua. El shader lee los ocho últimos (`uRip`): cada uno se abre, mueve los reflejos y levanta espuma. Los dejan las piernas al vadear, los brazos al nadar y quien cae.

**Plantas.** `gfx/plants.ts` siembra la hierba, los helechos, las zarzas y las flores en la propia tarjeta gráfica: cada mata se pregunta qué crece allí según el bosque, la altura, la senda y el suelo pisado, y elige su dibujo en `flora.webp`. La hierba corta es malla (`gfx/grass.ts`) y se aparta al paso.

**Animales.** El caballo, el lobo y el ciervo se esculpen en `tools/beasts.mjs` alrededor de sus articulaciones y comparten un esqueleto de veinticuatro huesos, orejas o mandíbula incluidas. `gfx/coats.ts` les hace crecer el pelo mechón a mechón sobre la piel: la crin y la cola del caballo, el pelaje de invierno del lobo, el pelo corto de su cara y sus patas, la gola del venado. `gfx/beast.ts` los mueve: la longitud del tranco y el tiempo que cada pie pasa en el suelo salen de la velocidad y de la altura de la cadera; el pie que pisa se queda donde está, y la pata calcula cómo alcanzarlo. Al paso, los pies caen de uno en uno; al trote, por diagonales; al galope, casi juntos. Las aves de `gfx/birds.ts` y las gallinas de `gfx/hens.ts` comparten una llamada por especie y se mueven en el shader. `game/fauna.ts` los guía; no cuentan como combatientes.

**Distancia.** Los árboles tienen malla completa, malla simplificada e imagen plana. Un cuerpo tiene cuatro mallas, y le toca una u otra según las líneas de la imagen que ocupe un metro suyo (`level()`, en `gfx/cast.ts`); la cabeza lleva su propia cuenta. La tercera se simplifica pieza por pieza para que conserve manos, capucha y botas. La última, para quien mide unos pocos puntos, la calcula `gfx/afar.ts` la primera vez que hace falta. La roca lleva el dibujo a tres tamaños, y de cerca y de lejos se ve el que corresponde.

**Cuerpos.** La anatomía viene de MakeHuman: una malla de persona a la que se da edad, sexo y complexión. `tools/people/bind.py` la lleva al esqueleto del juego. `outfit.py` le ajusta cada prenda sobre la anterior, quita lo que nadie va a ver y cierra las manos alrededor de lo que empuñan. `sheet.py` reúne el conjunto en una lámina con su color, su relieve, su sombra y su brillo; los pliegues salen de ropa fotografiada. Hay nueve conjuntos en `people.py`, y varios se cortan también para mujer (`~`) y para niño (`^`). De cerca, `gfx/cast.ts` repite encima la trama del paño, el poro del cuero o los eslabones de la malla. A menos de tres metros la ropa cambia además a una versión redondeada: `gfx/round.ts` parte cada arista que corta una curva y lleva su centro a donde dicen las pendientes de sus dos extremos. Se calcula una vez por conjunto en un worker, así que no ocupa descarga. Armas, cascos y escudos se esculpen como volúmenes en `tools/cast.mjs`, y `tools/atlas.mjs` pasa a dibujos lo que sus triángulos no pueden llevar.

**Ropa por capas.** `tuck()`, en `outfit.py`, hace que la pierna siga a la tela que la cubre y anota qué puntos tienen otra prenda encima. El shader los dibuja un poco más hondos, igual que los forros, y así la capa de fuera tapa siempre a la de dentro aunque la tela se pliegue. `flow()` reparte las faldas entre las dos piernas siguiendo la tela, con los dos lados de cada pliegue siempre juntos; al andar, el shader las gira con la línea que une las piernas, y lo de delante nunca cruza lo de detrás. Las capuchas y el almófar de los cascos se mueven con los hombros de la ropa sobre la que caen (`ride`, en `tools/bake-cast.mjs`).

**Pieles.** El manto del Guardián y del Berserker, la cresta y la capucha de sus cascos y el forro de los abrigos son cientos de mechones, cada uno tendido sobre el siguiente. `gfx/pelts.ts` da la forma de las pieles sueltas y `gfx/coats.ts` les pone el pelo. El pelo de cada mechón lo dibuja `tools/people/fur.py`.

**Caras.** Todas las cabezas comparten una malla, y de cada persona se guarda en qué se aparta de ella: huesos, nariz, labios, edad. `gfx/heads.ts` las monta a partir de `heads.bin`. Doce formas mueven párpados, cejas, labios y mandíbula, y `gfx/mien.ts` las mezcla según el ánimo, lo que se dice y adónde se mira. Pelo, cejas, pestañas y barba son láminas de mechones que se afinan hacia la punta y nacen hebra a hebra; bajo ellas, la piel lleva pintadas las raíces. La piel deja pasar algo de luz, y los ojos llevan córnea y humedad (`gfx/cast.ts`). A cada cara le corresponden unos 26.000 triángulos de cerca y 4.000 de lejos.

## La cámara y el cuerpo

`Rig` (`game/camera.ts`) es la única que mueve la cámara durante la acción. Cada fotograma calcula el encuadre que toca y lo mezcla con el anterior, siempre con salida y llegada suaves.

| Encuadre | Cuándo | Rasgos |
|---|---|---|
| Tercera persona | Por defecto | Sobre el hombro; la cámara se acerca ante una pared, un tronco o un techo; el campo de visión se abre al correr |
| Primera persona | Un toque de `V`, o al usar la mira de un foco | Balanceo del paso, inclinación en los giros, brazos y armas a la vista |
| Segunda persona | `V` mantenida | Desde quien tiene delante al héroe: un rival, un aliado o, a solas, de frente. `A` y `D` se invierten para que coincidan con la pantalla |
| Escena | Cae un jefe, se perdona a alguien o muere el héroe | `rig.stage(quién, segundos)`. Cualquier acción devuelve el control |
| Conversación | Habla alguien de la historia | Planos y travellings del guion, con el foco en quien habla; ver [La historia](#la-historia) |

- `game/lens.ts` busca sitio para la cámara: cuánto puede alejarse de la cabeza con un margen libre alrededor, y cuánto deben apartarse de las paredes las esquinas de la imagen. Lo usan todas las vistas.
- El temblor parte de un valor de trauma entre 0 y 1 (`rig.trauma`) y crece con su cuadrado. `rig.jolt()` añade el empujón de un golpe en su dirección.
- Los disparos y la selección de objetivo usan `rig.sight`, la línea de mira limpia, sin temblor ni transiciones.
- Los suavizados de `game/motion.ts` tienen en cuenta la duración exacta de cada fotograma: el movimiento es igual a 30 que a 144 imágenes por segundo.

### Primera persona

Los brazos que se ven en primera persona son otros, con la misma anatomía y la misma ropa que el cuerpo, el doble de puntos en la mano y quince huesos para los dedos (`tools/people/viewarm.py`): venas, nudillos, uñas y vello en las manos desnudas, costuras y arrugas en los guantes. `gfx/arms.ts` calcula hombro, codo, muñeca y dedos a partir de dónde está la mano y hacia dónde apunta lo que lleva; `game/stance.ts` describe los movimientos de cada héroe con las armas, los focos, el escudo y las manos vacías. Usan su propia lente, para que no atraviesen las paredes, y del cuerpo solo queda la sombra: al mirar abajo se ven las piernas; la cabeza, los brazos y el cuello quedan ocultos. `Figure.behind()` mantiene el pecho debajo de los ojos cuando el cuerpo se inclina al correr.

### Movimiento

`gfx/gait.ts` contiene las animaciones escritas para la isla: andares de hombre, mujer, viejo, niño, soldado o cargado, carreras (con falda larga, recogiéndola con las dos manos), el tiro con arco y los oficios. Los pies siguen una trayectoria sobre el suelo y las rodillas se ajustan a ella. La cadencia sale de la velocidad real, y los pasos lentos y rápidos se mezclan entre sí.

Las esperas, los gestos al hablar, la risa y las maneras de sentarse son de personas reales. Proceden de la base de datos de captura de movimiento de la Universidad Carnegie Mellon, y `tools/people/moves.py` las adapta: lleva cada articulación a este esqueleto, deja quietos los pies que pisan y busca el trozo de cada toma que puede repetirse sin salto.

`Walker` (`game/unit.ts`) es el modo de estar de quien no pelea: arranca y frena con peso, gira el cuerpo antes de andar, mira a quien pasa y ocupa asientos, camas y puestos de trabajo. `game/folk.ts` decide qué hace cada vecino según la hora y el tiempo.

`Figure.update()` (`gfx/figure.ts`) mezcla las animaciones y después corrige el cuerpo con `gfx/limb.ts`:

- **Pies:** `gfx/soles.ts` elige el peldaño o el trozo de suelo donde cae cada uno, levanta la puntera hasta librar el canto siguiente, inclina la planta con la pendiente y baja la cadera hasta que ambos llegan. En las escaleras el paso se acorta y la marcha se hace más lenta. Se aplica a menos de 14 m.
- **Manos:** `left` y `right` llevan cada mano a un punto. Sujetan los focos con las dos. `clasp()` lleva la mano izquierda al asta de una lanza, un bastón o un mazo y la desliza por ella hasta donde alcanza el brazo; `string()` pone la derecha en la cuerda del arco, la acompaña hasta la mejilla y la suelta.
- **Armas en reposo:** `carry()` decide cómo se lleva cada una cuando no hay pelea. El bastón se apoya en el suelo y avanza con el paso; la lanza se planta de pie, va al hombro en marcha y nivelada junto a la cadera al correr; el mazo descansa en el hombro; espadas y hachas cuelgan bajas y separadas de las piernas.
- **Beber, comer y tocar el cuerno:** lo hace la mano libre, y lo que lleva a la boca se ve en ella (`taste`). Con las dos ocupadas, la derecha guarda el arma un momento.
- **Capa:** tres tramos que cuelgan de los hombros, calculados en pasos fijos. El viento y la marcha la llevan hacia atrás; las caderas deciden hacia dónde mira y solo en una caída larga sube por encima de los hombros.
- **A caballo:** la cadera va a la silla, los pies a los estribos y una mano a las riendas. El jinete se alza al ritmo del trote y, al galope, se queda en pie sobre los estribos.

### El cuerpo a cuerpo

`game/blow.ts` lee cada animación de ataque y saca de ella sus tiempos: cuándo se echa atrás el brazo, cuándo empieza a cortar el filo, cuándo deja de hacerlo y hasta dónde llega. Con eso, cada golpe pasa por cuatro momentos:

1. **Anticipación.** El arma retrocede, el tronco se gira hacia el blanco y el cuerpo entra lo justo para que el filo llegue.
2. **Filo vivo.** En cada fotograma se compara dónde estaba el arma y dónde está; entre los dos momentos gira alrededor de los hombros, que avanzan con el golpe. `meet()` busca si ese barrido cruza la cabeza, el pecho, las piernas o el escudo de alguien, y en qué punto.
3. **Impacto.** `game.hurt()` detiene un instante los dos cuerpos (`hold`), empuja al que recibe en la dirección del filo, dobla su cuerpo por la parte tocada y suelta chispas, astillas o sangre en ese punto, según haya dado en metal, madera, piedra, hueso o carne. `game/haptics.ts` manda el mismo golpe al mando o al teléfono.
4. **Recuperación.** El brazo termina el recorrido. Contra una pared el arma rebota, y contra una guardia vuelve atrás.

Un cuerpo lanzado contra algo sólido se golpea también con ello (`smash()`). Para quien no está en pantalla, para los gigantes y a caballo, el golpe se decide por distancia y ángulo (`cone()`).

## La historia

`game/tale.ts` contiene los textos y el orden de los pasos: personas, escenas, actos, diario y ecos. `game/story.ts` los pone en marcha: coloca a la gente, abre las conversaciones, mueve la cámara y comprueba cuándo termina cada paso. `war.ts` consulta a la historia en cuatro momentos: qué objetivo mostrar, si un lugar está en calma, si un capitán se rinde y qué ofrecer al pulsar `E`.

**Las escenas.** Cada línea de `SCENES` puede llevar indicaciones: hacia dónde se camina (`go`), quién se sienta (`sit`), se arrodilla (`kneel`), entra (`enter`) o se marcha (`leave`), el plano (`shot`), el estado de ánimo (`mood`) y un silencio antes de hablar (`beat`). `game/scene.ts` las pone en escena:

- `Track` traza una senda para dos. Redondea las esquinas, esquiva lo que haya y pone a uno detrás del otro donde no caben juntos.
- El paso se ajusta a lo que dura la frase, y los andares son los mismos que fuera de las escenas.
- La cámara recorre un travelling, mira por encima de un hombro o se acerca a la cara. Antes de usar un plano comprueba que nada lo tape.
- `game/marks.ts` busca en la isla los sitios que nombra el guion: un banco libre, el borde del agua o el punto del camino desde el que se ve el castillo.

`game/prose.ts` parte el texto en frases y respiraciones, reconoce preguntas, exclamaciones y puntos suspensivos, y da a cada estado de ánimo su tono, su velocidad y sus pausas. `ui/talk.ts` escribe las palabras al ritmo de la voz.

El paso actual y las decisiones se guardan como una lista de marcas. Al abrir una partida, la historia avanza sola por los pasos que ya estén cumplidos.

**Vecinos y encargos.** `game/town.ts` reúne a la gente del lugar, lo que dice según la hora, el tiempo y la historia, los papeles que se leen en las casas y los encargos con sus pasos. `game/errands.ts` contiene las reglas: a quién se le ocurre pedir algo, qué cuenta como hecho y qué se gana.

## La recogida

`game/crew.ts` lleva a campesinos y soldados que recogen. Cada uno guarda su orden (`Gather`) y pasa por tres estados: ir, trabajar y cargar. Los árboles y las rocas son los del generador, sin copias; una roca da hierro u oro según el mismo número que decide el color de sus vetas en `gfx/flora.ts`. El ritmo por minuto que se muestra sale de lo que tardó cada viaje.

`ui/command.ts` traduce ratón, teclado y toques en órdenes. Las tareas se guardan con la partida.

## El sonido

Los efectos y la música se calculan en el dispositivo. Las voces están grabadas y llegan por grupos. No hay servicios externos.

- **Efectos.** `game/synth.ts` y `sounds.ts` son recetas. `synth.worker.ts` las cocina desde el menú, primero las que antes van a oírse, y las guarda en el navegador para la visita siguiente.
- **Voces.** Las escenas, las respuestas del héroe, los vecinos, los avisos y los quejidos del combate están leídos de antemano, cada personaje con su timbre, por un modelo de voz que funciona en el propio ordenador (`tools/voices`). `game/voices.json` dice en qué archivo de `realm/voces/` está cada línea, y `game/reel.ts` los trae cuando alguien está a punto de hablar. `game/voice.ts` reparte las voces, espera las pausas y coloca cada una en su sitio. En Ajustes se puede elegir la voz del dispositivo o quedarse solo con el texto. En el guion, una palabra entre asteriscos lleva el peso de la frase.
- **Boca.** Cada grabación lleva apuntado qué hace la boca cincuenta veces por segundo. `gfx/mien.ts` lo convierte en labios, lengua y mandíbula, y lo suma al gesto de quien habla.
- **Música.** `game/score.ts` compone frase a frase para cinco ambientes: día, noche, combate, Umbral y combate en el Umbral.
- **Espacio.** `game/audio.ts` mezcla, coloca cada sonido a su distancia y añade el eco del lugar, que hace `game/echo.ts` con una convolución de 66 ms y cuatro retardos que se realimentan. Los fondos que no se oyen —viento, olas, lluvia— se desconectan hasta que vuelven a hacer falta.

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
| `play.ts` | Escena del menú (`HOME`, la cámara y la hora; `BAND`, los tres héroes), bucle principal y paso a la partida |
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
| `world/ware.ts`, `garden.ts` | Menaje, tejidos y comida; huertos y colmenas |
| `world/stone.ts`, `bridge.ts` | Piedras hincadas, losas y peñas; el puente |
| `world/solids.ts` | Colisiones, rayos y navegación |
| `world/metric.ts` | Longitudes de vectores en el código que corre en cada fotograma |
| `world/umbral.ts` | La arena del Umbral |
| `gfx/view.ts` | Pasadas, sombras, niveles de calidad y qué se dibuja en cada fotograma |
| `gfx/pace.ts` | Reloj de la gráfica; resolución y detalle que caben en su tiempo |
| `gfx/post.ts` | Shaders de pantalla: oclusión, luz en el aire, lente, resplandor e imagen final |
| `gfx/glsl.ts` | Luz, niebla y funciones comunes de los shaders |
| `gfx/terrain.ts`, `flora.ts`, `sky.ts` | Terreno y agua, árboles y rocas, cielo |
| `gfx/grass.ts`, `plants.ts` | Hierba y plantas |
| `gfx/cast.ts`, `figure.ts`, `beast.ts` | Dibujo de los cuerpos, animación humana y paso de los animales |
| `gfx/gait.ts` | Andares, posturas, gestos y oficios |
| `gfx/round.ts`, `round.worker.ts` | Redondeo de la ropa de quien está cerca, fuera del hilo que dibuja |
| `gfx/afar.ts`, `troupe.ts` | Cuerpos vistos de muy lejos; la gente que se dibuja junta |
| `gfx/kept.ts` | Pieles ya talladas, guardadas para la visita siguiente |
| `gfx/packed.ts` | Lectura de `cast.bin` y `heads.bin` |
| `gfx/arms.ts` | Los brazos en primera persona |
| `gfx/limb.ts`, `soles.ts` | Brazos y piernas que llegan a un punto; dónde pisa cada pie |
| `gfx/heads.ts`, `mien.ts` | Cabezas, pelo y barba de cada persona; sus expresiones |
| `gfx/faces.ts`, `packs.ts` | Tono de piel, pelo y ojos de cada uno; cargas, herramientas, cuerda, flecha y carcaj |
| `gfx/pelts.ts`, `coats.ts` | Pieles que se visten; pelo de los animales |
| `gfx/foci.ts`, `bolts.ts` | Focos en la mano, disparos y rayos |
| `gfx/fx.ts` | Partículas, marcas, estelas, anillos en el agua y barras de vida |
| `gfx/cracks.ts` | Grietas con fuego dentro |
| `gfx/motes.ts`, `rain.ts` | Polvo, polen y brasas en el aire; lluvia |
| `gfx/deer.ts`, `birds.ts`, `hens.ts` | Cornamentas, aves y gallinas |
| `gfx/textures.ts` | Carga de superficies y cálculo de sus relieves |
| `game/defs.ts` | Datos: héroes, enemigos, edificios, tropas, talentos y objetos |
| `game/game.ts` | Reglas del combate, botín, guardado y paso del día |
| `game/hero.ts` | Movimiento, ataques, habilidades y caballo |
| `game/stance.ts` | Qué hacen las manos en primera persona |
| `game/blow.ts`, `haptics.ts` | Tiempos y barrido de cada golpe; vibración |
| `game/camera.ts`, `lens.ts` | Vistas, transiciones, temblor y enfoque; sitio para la cámara |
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
| `game/scene.ts`, `marks.ts` | Conversaciones en marcha: sendas, asientos y planos; los sitios donde ocurren |
| `game/prose.ts` | Frases, respiraciones, entonación y estados de ánimo |
| `game/guns.ts` | Focos: puntería, disparo, recarga y mejoras |
| `game/agile.ts` | Deslizarse, muros, Garra, Alas y agua |
| `game/works.ts` | Defensas colocadas a mano |
| `game/rift.ts`, `waves.ts` | El Umbral: oleadas, dones y puntuación |
| `game/audio.ts`, `echo.ts` | Mezcla y espacio; eco |
| `game/score.ts` | Composición de la música |
| `game/voice.ts`, `reel.ts`, `voices.json` | Quién habla con qué voz; las grabaciones y su índice |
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
| IndexedDB `fmr-realm`, almacén `world` | `isla-6` | La isla generada |
| IndexedDB `fmr-realm`, almacén `world` | `tallas <archivo> <pieza>` | Cada piel ya tallada |
| Cache Storage | `voces` | Las voces que ya se han oído: hasta 220 archivos |
| localStorage | `fmr-realm` | La partida (`Save`, versión 1). `arms`, `works`, `story`, `errands` y `rooms` son opcionales |
| localStorage | `fmr-umbral` | Mejor marca del Umbral |
| localStorage | `fmr-realm-set` | Ajustes |
| localStorage | `fmr-corte` | Resolución y detalle con que acabó cada calidad |
| localStorage | `fmr-auto` | Calidad a la que llegó el modo automático |
| localStorage | `fmr-isla` | La isla ya se guardó una vez |
| sessionStorage | `fmrTry` | Reintentos de carga de la portada |
| sessionStorage | `fmr-grafica` | Última vez que la página volvió a empezar por un reinicio de la gráfica |
