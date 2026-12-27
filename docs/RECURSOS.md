# Recursos

El mundo, los edificios, las plantas, los efectos de sonido y la música se generan por código. Las personas parten de una anatomía y unas prendas abiertas, y las voces están grabadas. Los archivos que se descargan son estos:

| Archivo | Tamaño | Contenido | Se crea con |
|---|---|---|---|
| `public/realm/cast.bin` | 2,6 MB | Cuerpos, ropa, armas, animales, esqueleto y animaciones | `tools/bake-cast.mjs` |
| `public/realm/heads.bin` | 1,0 MB | Cabezas, expresiones, pelo y barbas | `tools/bake-heads.mjs` |
| `public/realm/face-*.webp` | 1,4 MB | Pieles de cara: nueve, según edad, sexo y tono. Llegan durante la partida | `tools/bake-heads.mjs` |
| `public/realm/hair0.webp` … `hair8.webp` | 0,6 MB | Mechones de pelo, cejas, barba y piel de animal | `tools/bake-heads.mjs` |
| `public/realm/voces/*.bin` | 10,6 MB | 1.289 frases en 177 archivos. Se piden de pocos en pocos, justo antes de que hagan falta | `tools/voices/pack.py` |
| `public/realm/skins.webp` | 158 KB | Color y relieve de cuerpos y armas, en pequeño, para la primera imagen | `tools/bake-cast.mjs` |
| `public/realm/skin0.webp` … `skin17.webp` | 3,7 MB | Lo mismo a tamaño completo. Llegan durante la partida, primero las del héroe elegido | `tools/bake-cast.mjs` |
| `public/realm/*Arm.webp` | 0,4 MB | Los brazos en primera persona; se descarga el del héroe elegido | `tools/bake-cast.mjs` |
| `public/realm/flora.webp` | 718 KB | Hojas de los árboles y plantas del suelo | `tools/bake-flora.py` |
| `public/realm/mat0.webp`, `hgt0.webp` | 16 KB | Superficies en baja resolución, para la primera imagen | `tools/bake-textures.py` |
| `public/realm/mat1.webp`, `hgt1.webp` | 547 KB | Superficies en alta resolución | `tools/bake-textures.py` |
| `public/realm/portada.webp`, `portada-v.webp` | 88 KB | La escena del menú, apaisada y en vertical, mientras se prepara la isla | `npm run portada` |
| `public/tarjeta.jpg` | 126 KB | Imagen de los enlaces compartidos; la piden las redes, no el juego | `npm run portada` |

## Origen y licencias

| Recurso | Autor | Licencia | Uso |
|---|---|---|---|
| Anatomía, prendas, peinados y expresiones | [MakeHuman](https://static.makehumancommunity.org/about/license.html) y los autores de sus [paquetes de la comunidad](https://static.makehumancommunity.org/assets/assetpacks.html) | CC0 | Cuerpos, caras, manos, ropa y pelo de todas las personas |
| Captura de movimiento | [Universidad Carnegie Mellon](http://mocap.cs.cmu.edu), en la versión [BVH](https://github.com/una-dinosauria/cmu-mocap) | Uso libre, también comercial | Esperas, conversación, risas y maneras de sentarse |
| Modelo de voz | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3), Supertone | OpenRAIL-M; sin derechos sobre lo que produce | Lectura de las frases. El modelo no se distribuye con el juego |
| Esqueleto y animaciones de combate | [KayKit](https://kaylousberg.com), Kay Lousberg | CC0 | Golpes, caídas y paradas de héroes, tropas y enemigos |
| Texturas fotoescaneadas de suelo, roca y corteza | [Poly Haven](https://polyhaven.com) | CC0 | Base de las superficies |
| Cinzel y Alegreya Sans | Google Fonts | OFL | Títulos y texto |

Los datos de la captura de movimiento se obtuvieron de mocap.cs.cmu.edu. La base de datos se creó con fondos de la NSF, EIA-0196217.

Los andares, el tiro con arco, los oficios, las armas, los animales, los edificios, los árboles, las plantas, el terreno, el cielo, los sonidos y la música son propios y se generan por código.

## Volver a generarlos

```bash
cd apps/client
node tools/bake-cast.mjs none     # empaqueta personajes, ropa, armas y animales
node tools/bake-heads.mjs         # empaqueta cabezas y pelo
python tools/bake-textures.py     # superficies
python tools/bake-flora.py        # hojas y plantas
```

- Necesitan Python con Pillow y NumPy; las personas, además, SciPy.
- Los animales se describen con volúmenes en `tools/beasts.mjs`; armas y cascos, en `tools/cast.mjs`. `tools/sdf.mjs` los convierte en malla y `tools/atlas.mjs` pasa a dibujos su relieve, su sombra, su brillo y su color.
- `bake-cast.mjs` guarda resultados intermedios en `tools/.cache`. Con nombres separados por comas solo rehace esos modelos (uno o dos minutos cada uno), y con `none` vuelve a empaquetar lo que ya está hecho.
- Los originales de KayKit y Poly Haven están en `public-clasico/`.

### Personas

Los originales no están en el repositorio. Hay que descargar de MakeHuman los datos de MPFB y los paquetes de ropa, calzado, guantes, pelo, pieles y expresiones, y dejarlos descomprimidos en una carpeta. Su ruta va en la variable `MH`.

```bash
cd apps/client
export MH=/ruta/a/los/paquetes
python tools/people/heads.py tools/.cache/heads mesh    # después, people, hair y skins, en ese orden
node tools/bake-heads.mjs
python tools/people/people.py tools/.cache/people       # los nueve conjuntos; o solo algunos: soldier,robe
python tools/people/viewarm.py tools/.cache/people      # los brazos en primera persona
python tools/people/moves.py /ruta/a/cmu/bvh tools/.cache/moves.json
node tools/bake-cast.mjs none
```

Pintar un conjunto lleva alrededor de un minuto. `moves.py` va antes que `bake-cast.mjs`, que se detiene si no encuentra `moves.json` o alguno de los conjuntos pintados.

### Voces

```bash
cd apps/client/tools/voices
export VOICES=/carpeta/de/trabajo MODEL=/ruta/al/modelo   # con onnx/ y voice_styles/
node lines.mjs      # escribe todo lo que hay que decir
python read.py      # lo lee; sigue donde lo dejó
python cries.py     # gritos y quejidos
python pack.py      # reúne las frases en archivos y anota los labios
python check.py     # las escucha y apunta lo que se entiende
```

- Solo se vuelve a leer lo que ha cambiado de texto, de voz o de ánimo.
- `check.py bad` enseña las frases que peor se entienden y `check.py again` pide otra lectura; después, `read.py` y `pack.py`.
- El timbre, el tono y el paso de cada voz están en `cast.py`.
- Hacen falta `onnxruntime` y PyAV, y `faster-whisper` para escuchar.
