# Feral Myth: Realms

Rol de acción y conquista en una isla de 3 × 3 km, a escala real, que se juega en el navegador.

**Jugar:** https://feral-myth-realms.pages.dev

![Corona de Ceniza desde el menú](docs/img/menu.jpg)

Desembarcas con una espada y un caballo. Liberas la isla aldea a aldea, levantas edificios, reclutas un ejército y asaltas el castillo del Rey de Ceniza.

- **Tres héroes:** Guardián, Berserker y Arcanista, en tercera o primera persona.
- **Botín y talentos:** cinco rarezas, cuatro ranuras de equipo y ocho talentos.
- **Conquista:** nueve lugares, seis edificios, tres tipos de tropa y vista de mando desde el aire.
- **Isla viva:** día y noche, asaltos por los caminos, un coloso dormido y un asedio final.
- **Carga ligera:** menos de 1 MB en la primera visita. Después funciona sin conexión.

![Playa del Desembarco](docs/img/playa.jpg)

## Empezar

Hace falta Node.js 20 o posterior (22 para `npm run smoke`) y un navegador con WebGL 2.

```bash
npm install
npm run dev
```

El juego se abre en http://localhost:5173.

| Orden | Qué hace |
|---|---|
| `npm run dev` | Arranca el juego en local |
| `npm run typecheck` | Comprueba los tipos |
| `npm run lint` | Revisa el estilo del código |
| `npm test` | Pasa las pruebas de `packages/shared` y `apps/server` |
| `npm run build:client` | Compila en `apps/client/dist` |
| `npm run smoke` | Juega la versión compilada en un Chrome limpio e informa |
| `npm run deploy` | Compila y publica |

## Documentación

| Documento | Contenido |
|---|---|
| [El juego](docs/JUEGO.md) | Controles, héroes, lugares, economía y enemigos |
| [Arquitectura](docs/ARQUITECTURA.md) | Cómo se genera la isla, cómo se dibuja y dónde está cada cosa |
| [Desarrollo](docs/DESARROLLO.md) | Pruebas, medición, recetas para ampliar y problemas frecuentes |
| [Recursos](docs/RECURSOS.md) | Origen y licencia de modelos, texturas y tipografías |
| [Despliegue](docs/DESPLIEGUE.md) | Publicar, comprobar y volver atrás |

## Estructura

```
apps/client/
  index.html            menú y arranque
  src/realm/            el juego
  public/realm/         personajes y texturas empaquetados
  tools/                generadores de recursos y comprobación automática
docs/                   documentación
```

El resto (`apps/server`, `packages/shared`, `supabase`, `apps/client/public-clasico` y las demás carpetas de `apps/client/src`) pertenece al juego en línea anterior. Se arranca con `npm run dev:clasico` y está descrito en [docs/clasico](docs/clasico/README.md).
