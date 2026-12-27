# Feral Myth: Realms

Aventura de acción, disparos con magia y conquista en Vorna, una isla de 3 × 3 km a escala real. Se juega en el navegador.

**Jugar:** https://feral-myth-realms.pages.dev

![Los tres héroes frente a Corona de Ceniza, en el menú de inicio](docs/img/menu.jpg)

Un naufragio te deja en una isla donde los muertos hacen guardia. Hay que encontrar a quien aún se acuerda de cómo empezó, liberar la isla aldea a aldea y bajar a lo que arde debajo del trono.

- **Historia en seis partes:** conversaciones con nueve personajes que caminan contigo, se sientan al fuego o te enseñan el camino, decisiones con consecuencias y dos finales.
- **Combate cuerpo a cuerpo con peso:** el filo hiere donde toca, los golpes frenan, empujan y derriban, y el mando los hace sentir.
- **Siete encargos y una isla habitada:** treinta y cinco vecinos con nombre, oficio y horario, que piden favores, cotillean y duermen en su cama.
- **Todas las puertas se abren:** casas, tabernas, talleres, torres, la mina y el castillo entero, con sus muebles, sus papeles y sus camas.
- **Seis focos:** armas de fuego que disparan magia, cada una con su manejo, su recarga y sus mejoras.
- **Movilidad:** correr por los muros, deslizarse, gancho, doble salto y alas.
- **El Umbral:** una arena de oleadas entre ruinas flotantes, con dones que se acumulan y marca personal.
- **Construcción:** empalizadas, portones, ballestas y tarimas colocadas a mano, y seis edificios.
- **Conquista:** nueve lugares, tres tipos de tropa, asaltos por los caminos y vista de mando desde el aire.
- **Recogida:** campesinos y soldados traen madera, hierro y oro de los árboles y las rocas de la isla.
- **Una isla viva:** nubes, niebla, lluvia y tormentas que cambian el combate, caballos para montar, ciervos, cuervos, gaviotas y gallinas.
- **Enemigos que se organizan:** piden refuerzos con el cuerno, se cubren tras los escudos y huyen si caen los suyos.
- **Voces en español:** cada personaje habla con la suya, los vecinos cotillean y la tropa avisa, celebra y se queja.
- **Tres héroes:** Guardián, Berserker y Arcanista, con botín y talentos. Se juega en tercera, primera o segunda persona, con teclado y ratón, mando o pantalla táctil.
- **Se adapta al equipo:** la resolución y el detalle lejano se ajustan solos a la tarjeta gráfica para que el movimiento sea fluido, también en un portátil con gráfica integrada.
- **Carga ligera:** unos 5 MB para empezar a jugar y unos 13 MB en total; las voces llegan según hacen falta. Después funciona sin conexión.

![Playa del Desembarco](docs/img/playa.jpg)

![La entrada de Aliso al caer la tarde](docs/img/aliso.jpg)

![Una oleada en el Umbral](docs/img/umbral.jpg)

![Conversación con Oria, herrera de Aliso](docs/img/dialogo.jpg)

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
| `npm test` | Pasa las pruebas de reglas, historia, edificios, cuerpos y sonido |
| `npm run build:client` | Compila en `apps/client/dist` |
| `npm run smoke` | Juega la versión compilada en un Chrome limpio e informa |
| `npm run portada` | Repite las fotos de la portada y la imagen de los enlaces compartidos |
| `npm run deploy` | Compila y publica |

## Documentación

| Documento | Contenido |
|---|---|
| [El juego](docs/JUEGO.md) | Actos, controles, interiores, vecinos y encargos, focos, Umbral, héroes, lugares y economía |
| [El mundo de Vorna](docs/MUNDO.md) | El mito, la gente, lo que Aliso calla, las decisiones y cómo habla cada uno |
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
