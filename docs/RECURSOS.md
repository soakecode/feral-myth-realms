# Recursos

Casi todo lo que se ve y se oye se genera por código. Los archivos que se descargan son estos:

| Archivo | Tamaño | Contenido | Se crea con |
|---|---|---|---|
| `public/realm/cast.bin` | 656 KB | Cuerpos, armas, animales, esqueleto y animaciones | `tools/bake-cast.mjs` |
| `public/realm/mat0.webp`, `hgt0.webp` | 12 KB | Superficies en baja resolución, para la primera imagen | `tools/bake-textures.py` |
| `public/realm/mat1.webp`, `hgt1.webp` | 451 KB | Superficies en alta resolución | `tools/bake-textures.py` |

## Origen y licencias

| Recurso | Autor | Licencia | Uso |
|---|---|---|---|
| Esqueleto y animaciones humanas | [KayKit](https://kaylousberg.com), Kay Lousberg | CC0 | Movimiento de héroes, tropas y enemigos |
| Texturas fotoescaneadas de suelo, roca y corteza | [Poly Haven](https://polyhaven.com) | CC0 | Base de las superficies |
| Cinzel y Alegreya Sans | Google Fonts | OFL | Títulos y texto |

Los cuerpos, la ropa, las armas, los animales, los edificios, los árboles, la hierba, el terreno, el cielo, los sonidos y la música son propios y se generan por código.

## Volver a generarlos

```bash
cd apps/client
node tools/bake-cast.mjs          # personajes y animales
python tools/bake-textures.py     # superficies; necesita Pillow y NumPy
```

- Los cuerpos se describen con volúmenes en `tools/cast.mjs` y se convierten en malla con `tools/sdf.mjs`.
- `bake-cast.mjs` guarda resultados intermedios en `tools/.cache`. Con nombres separados por comas solo rehace esos modelos.
- Los originales de KayKit y Poly Haven están en `public-clasico/`.
