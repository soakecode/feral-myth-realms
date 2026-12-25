# Recursos

Casi todo lo que se ve y se oye se genera por código. Los archivos que se descargan son estos:

| Archivo | Tamaño | Contenido | Se crea con |
|---|---|---|---|
| `public/realm/cast.bin` | 1,9 MB | Cuerpos, ropa, armas, animales, esqueleto y animaciones | `tools/bake-cast.mjs` |
| `public/realm/skins.webp` | 237 KB | Color y relieve de cuerpos y armas, en pequeño, para la primera imagen | `tools/bake-cast.mjs` |
| `public/realm/skin0.webp` … `skin17.webp` | 5,7 MB | Lo mismo a tamaño completo. Llegan durante la partida, primero las del héroe elegido | `tools/bake-cast.mjs` |
| `public/realm/*Arm.webp` | 0,8 MB | Los brazos en primera persona; se descarga el del héroe elegido | `tools/bake-cast.mjs` |
| `public/realm/flora.webp` | 744 KB | Hojas de los árboles y plantas del suelo | `tools/bake-flora.py` |
| `public/realm/mat0.webp`, `hgt0.webp` | 16 KB | Superficies en baja resolución, para la primera imagen | `tools/bake-textures.py` |
| `public/realm/mat1.webp`, `hgt1.webp` | 547 KB | Superficies en alta resolución | `tools/bake-textures.py` |

## Origen y licencias

| Recurso | Autor | Licencia | Uso |
|---|---|---|---|
| Esqueleto y animaciones de combate | [KayKit](https://kaylousberg.com), Kay Lousberg | CC0 | Golpes, caídas y paradas de héroes, tropas y enemigos |
| Texturas fotoescaneadas de suelo, roca y corteza | [Poly Haven](https://polyhaven.com) | CC0 | Base de las superficies |
| Cinzel y Alegreya Sans | Google Fonts | OFL | Títulos y texto |

Los andares y los gestos, los cuerpos, la ropa, las armas, los animales, los edificios, los árboles, las plantas, el terreno, el cielo, los sonidos y la música son propios y se generan por código.

## Volver a generarlos

```bash
cd apps/client
node tools/bake-cast.mjs          # personajes, ropa, armas y animales
python tools/bake-textures.py     # superficies
python tools/bake-flora.py        # hojas y plantas
```

- Los tres necesitan Python con Pillow y NumPy.
- Los cuerpos y la ropa se describen con volúmenes en `tools/bodies.mjs`; los brazos en primera persona, en `tools/arms.mjs`; los animales, en `tools/beasts.mjs`; armas y cascos, en `tools/cast.mjs`. `tools/sdf.mjs` los convierte en malla y `tools/atlas.mjs` pasa a dibujos su relieve, su sombra, su brillo y su color.
- `bake-cast.mjs` guarda resultados intermedios en `tools/.cache`. Con nombres separados por comas solo rehace esos modelos (uno o dos minutos cada uno), y con `none` vuelve a empaquetar lo que ya está hecho.
- Los originales de KayKit y Poly Haven están en `public-clasico/`.
