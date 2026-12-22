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
                 1. primera visita: compila los shaders con una isla vacía
                 2. con la isla lista: motor, texturas pequeñas y menú vivo
                 3. en segundo plano: texturas grandes
```

- El menú responde desde el primer momento: se puede elegir héroe mientras la isla se prepara.
- El motor espera a que el menú esté pintado, porque al arrancar ocupa la tarjeta gráfica.
- El *service worker* guarda todo el juego tres segundos después de la carga. Las visitas siguientes no descargan nada.

## La isla

`world/gen.ts` crea siempre la misma isla, a partir de semillas fijas:

1. Relieve general en una malla de 6 m: costa, macizos, lago y río.
2. Erosión hidráulica con 62.000 gotas sobre una malla de 3 m.
3. Suelo nivelado para cada lugar de `layout.ts` y estribos del puente.
4. Caminos: la ruta más barata entre lugares según la pendiente real.
5. Campo final de 2048 × 2048 alturas (una cada 1,5 m) con detalle de roca.
6. Normales, cubierta del suelo, árboles y rocas.

El procesador y los shaders leen los mismos datos, así que los pies, la hierba y las colisiones coinciden con lo que se ve.

`world/sites.ts` levanta los edificios con piezas a tamaño real, `world/solids.ts` lleva las colisiones y las rutas a pie sobre celdas de 2 m.

## La imagen

Cada fotograma se dibuja en este orden:

1. **Sombras:** dos cascadas, una cercana y otra lejana. La visibilidad del sol a gran distancia está precalculada.
2. **Escena en HDR:** terreno, bosque, hierba, edificios, figuras, agua y cielo. Los árboles pasan antes por una pasada de profundidad que evita pintar hojas ocultas.
3. **Rayos de sol y resplandor.**
4. **Imagen final:** exposición, color y nitidez.

Todos los materiales comparten un único conjunto de variables, `U`, y un único modelo de luz, en `gfx/glsl.ts`.

| Nivel | Muestras | Sombras | Resolución interna | Líneas máx. | Hierba |
|---|---|---|---|---|---|
| Ligera | 0 | 768 | 50–85 % | 720 | 45 % |
| Media | 2 | 1024 | 55–100 % | 800 | 75 % |
| Alta | 4 | 2048 | 70–100 % | 1440 | 100 % |

El modo automático elige Ligera en pantallas táctiles, Alta en tarjetas dedicadas recientes y Apple M, y Media en el resto. `View.adapt()` ajusta la resolución interna cada 1,2 s: la baja si un fotograma pasa de 22 ms y la sube si queda por debajo de 17,4 ms.

**Distancia.** Los árboles tienen malla completa, malla simplificada e imagen plana. Las figuras lejanas usan una malla reducida.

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
| `world/sites.ts`, `gfx/build.ts` | Edificios y sus piezas |
| `world/solids.ts` | Colisiones y navegación |
| `gfx/view.ts` | Pasadas, sombras, niveles de calidad y resolución dinámica |
| `gfx/glsl.ts` | Luz, niebla y funciones comunes de los shaders |
| `gfx/terrain.ts`, `grass.ts`, `flora.ts`, `sky.ts` | Terreno y agua, hierba, árboles y rocas, cielo |
| `gfx/cast.ts`, `figure.ts`, `beast.ts` | Personajes, animación humana y animales |
| `gfx/fx.ts` | Partículas, marcas, estelas y barras de vida |
| `gfx/textures.ts` | Carga de superficies y cálculo de sus relieves |
| `game/defs.ts` | Datos: héroes, enemigos, edificios, tropas, talentos y objetos |
| `game/game.ts` | Reglas del combate, botín, guardado y paso del día |
| `game/hero.ts` | Movimiento, cámara, ataques, habilidades y caballo |
| `game/unit.ts` | Cuerpo común e inteligencia de tropas y enemigos |
| `game/war.ts` | Lugares, economía, construcción, tropas, asaltos, asedio y objetivos |
| `game/audio.ts` | Sonidos y música, sintetizados |
| `game/input.ts` | Teclado, ratón y pantalla táctil |
| `ui/hud.ts`, `ui/map.ts` | Interfaz, paneles y mapa |

## Datos en el navegador

| Dónde | Clave | Contenido |
|---|---|---|
| IndexedDB `fmr-realm`, almacén `world` | `isla-4` | La isla generada |
| localStorage | `fmr-realm` | La partida (`Save`, versión 1) |
| localStorage | `fmr-realm-set` | Ajustes |
| localStorage | `fmr-isla` | La isla ya se guardó una vez |
| sessionStorage | `fmrTry` | Reintentos de carga de la portada |
