# Plan para la próxima sesión: Feral Myth Realms

**Objetivo del juego:** combinar tres juegos de referencia:
- **Diablo:** botín, progresión del personaje y enemigos con peso.
- **Age of Empires:** economía, tropas y órdenes desde la vista aérea.
- **Call of Duty:** movilidad y combate en primera persona.

**Regla de trabajo:** no se despliega ninguna fase sin antes medir los FPS, jugarla y hacer capturas. Cada fase se publica aparte, para poder volver atrás.

---

## Fase 0 · Sonido: eliminar el pitido (lo primero)

**Diagnóstico probable:**
- **El ruido que no paraba:** venía de la partida de prueba abierta en el panel de navegador oculto de la app de Claude, no de Chrome. Al cerrar el navegador seguía sonando por eso. Ya está cerrada.
- **Fallos reales del juego que lo agravan:**
  - El audio no se pausa al ocultar la pestaña, minimizar o cambiar de app: no hay control de `visibilitychange` ni de `pagehide`.
  - No hay limitador en la salida. Varios sonidos sintetizados a la vez (cuerno, golpes, bloqueos…) se acumulan y saturan.
  - El sonido ambiente de viento es un bucle infinito de osciladores y ruido sin límite de volumen.
  - El cuerno suena en cada orden a las tropas, lo que lo vuelve repetitivo e irritante.

**Correcciones:**
1. Suspender el audio (`ctx.suspend()`) al ocultar la página y reanudarlo al volver. Cerrar el contexto en `pagehide` y en `dispose()`.
2. Poner un compresor y limitador antes de la salida, y bajar el volumen general por defecto.
3. Limitar cuántas veces seguidas puede sonar cada efecto (por ejemplo, un mínimo de 80–150 ms entre repeticiones) y cuántas voces suenan a la vez (unas 12).
4. Sustituir los sonidos sintetizados por grabaciones reales CC0 (Kenney, Sonniss GDC u OpenGameArt), cortas y comprimidas a OGG/MP3:
   - golpes de espada, impacto en carne, bloqueo metálico, pasos sobre hierba y piedra, ambiente de bosque nocturno.
5. Usar sonido posicional 3D (`PositionalAudio`): los golpes lejanos se oyen más bajos y en su dirección.
6. Añadir en Ajustes deslizadores de volumen (general, efectos, ambiente) y un botón de silencio visible.

**Comprobación:** 10 minutos de partida con asedio sin saturación ni pitidos, y silencio total al ocultar la pestaña.

---

## Fase 1 · Rendimiento (que vaya fluido)

**Primero medir, no suponer:**
- Añadir un contador de FPS y de llamadas de dibujo (`renderer.info`) que se active con F3.
- Medir en tu equipo con cada ajuste de calidad.

**Sospechosos principales:**
- La hierba son unas 5.200 tarjetas con transparencia recortada, y las copas de unos 420 árboles son 6 planos cada una. Todo eso se pinta muchas veces encima de sí mismo, lo que sobrecarga la GPU.
- Todos los modelos animados del mapa se actualizan cada frame aunque estén lejos o fuera de cámara.
- El postprocesado encadena brillo, gradación de color y viñeta a resolución alta.
- Sombras en tiempo real en muchos objetos.
- Cada frame se crean objetos temporales (números de daño, raycasts) que luego hay que liberar de memoria, y eso produce tirones.

**Acciones:**
1. **Resolución dinámica:** bajar la resolución interna si el frame pasa de 18 ms y subirla cuando haya margen.
2. **Detección automática de calidad** (GPU, memoria, móvil), con tres niveles: Baja, Media y Alta.
3. **Vegetación por trozos de mapa:** solo se dibuja lo que la cámara ve y se reduce la densidad con la distancia. La hierba lejana se sustituye por color en el suelo.
4. **Animaciones por distancia:** los modelos fuera de cámara no se animan y los lejanos se actualizan a 15 fps.
5. **Postprocesado unificado** en una sola pasada. En calidad Baja, sin brillo.
6. **Texturas en KTX2/Basis:** menos memoria de vídeo y carga más rápida.
7. **Reutilizar objetos** en lugar de crearlos en el bucle principal.

**Objetivo:** 60 FPS estables en tu PC y 40 o más en un móvil de gama media.

---

## Fase 2 · Árboles y aspecto del mundo

**Problema:** las copas son planos con una textura de hojas, y de cerca se nota que son ramas planas.

**Solución:** árboles 3D de verdad, con tronco y ramas modelados y racimos de hojas con volumen.
- **Fuente:** modelos CC0 de Poly Haven o Quaternius, o árboles generados en Blender (generador de árboles con corteza y hojas fotoescaneadas) y exportados a GLB.
- **Tres niveles de detalle por árbol:**
  - de cerca, malla completa;
  - a media distancia, malla simplificada;
  - de lejos, una imagen plana que siempre mira a la cámara.
- **Movimiento:** viento en el shader, de forma que las hojas se mueven y el tronco no.
- **Variedad:** de 3 a 4 especies (roble, pino, árbol muerto en las ruinas, sauce en la ciénaga).
- **Suelo:** mezcla de dos texturas en las transiciones entre zonas, y caminos de tierra hechos con texturas de detalle.
- **Ambiente:** niebla por altura y rayos de luz suaves entre los árboles.

**Requisito:** Blender abierto con el complemento MCP actualizado (`uvx mcp-for-blender install-addon`).

---

## Fase 3 · Combate en primera persona tipo Call of Duty

**Movilidad:**
- correr (ya existe), salto, agacharse y deslizarse al agacharse mientras corres;
- inercia de movimiento real (aceleración y frenada);
- balanceo de cámara y pasos que se oyen.

**Puntería y armas:**
- **Clases a distancia (bruja):** modo apuntar con el botón derecho, con zoom, menos dispersión y retroceso visual. Los proyectiles impactan al instante a corta distancia.
- **Clases cuerpo a cuerpo:** ataque ligero (clic) y ataque cargado (mantener pulsado), golpe a la cabeza con multiplicador y ejecuciones sobre enemigos aturdidos.
- **Bloqueo** con una tecla propia (Q o Ctrl) para las clases que apuntan con el botón derecho.

**Información en pantalla:**
- registro de bajas;
- marcadores de impacto distintos para golpe normal, crítico y muerte;
- indicador de dirección del daño recibido;
- munición o energía junto a la mira.

**Servidor:** validar el salto y el deslizamiento, y añadir la detección de impactos en la cabeza.

**Enemigos:**
- que flanqueen y retrocedan cuando están heridos;
- arqueros enemigos que obliguen a moverse y usar coberturas.

---

## Fase 4 · Capa de estrategia tipo Age of Empires

**Base ya hecha:** selección por recuadro, orden con clic derecho y 4 soldados por cuartel.

**Lo que falta:**
1. **Aldeanos** que recolectan madera, piedra y esencia de forma automática, y se envían a recolectar con clic derecho sobre un recurso.
2. **Cola de producción** en el cuartel (soldado, arquero, lancero), con coste y tiempo de entrenamiento.
3. **Grupos de control:** Ctrl+1…9 para guardar un grupo y 1…9 para seleccionarlo. Mover la tecla de construir a B, con un menú radial.
4. **Formaciones y posturas:** agresiva, defensiva o mantener posición.
5. **Niebla de guerra:** las zonas sin explorar se ven oscuras y el minimapa solo muestra lo descubierto.
6. **Campamentos enemigos fijos** que hay que destruir, cada uno con su jefe.
7. **Cambio fluido de cámara:** Tab alterna entre la vista de mando (desde arriba, ratón libre) y la de combate (primera persona). Las órdenes también se pueden dar desde la primera persona: apuntas, pulsas una tecla y las tropas van a ese punto.

---

## Fase 5 · Progresión tipo Diablo

1. **Botín:** al morir, los enemigos sueltan objetos con rareza por color (común, mágico, raro, legendario) y un haz de luz que se ve de lejos.
2. **Inventario y equipo:** arma, armadura, amuleto y anillos, con atributos aleatorios (daño, vida, robo de vida, velocidad).
3. **Enemigos de élite** con afijos (rápido, ardiente, invocador) y su nombre sobre la cabeza.
4. **Pociones** en teclas rápidas.
5. **Mazmorras** a las que se entra por portales: zonas cerradas, oleadas y un jefe final.
6. **Árbol de talentos** por clase que amplíe las ventajas actuales.

---

## Fase 6 · Personajes serios (con tu permiso)

**Material:**
- Quaternius *Universal Base Characters*: proporciones adultas, CC0, unos 122 MB.
- Quaternius *Modular Character Outfits – Fantasy*: armaduras.
- Quaternius *Universal Animation Library*: más de 120 animaciones.

**Montaje en Blender:**
- un cuerpo, una armadura y un arma por clase;
- enemigos humanoides con el mismo esqueleto;
- exportación a GLB con texturas comprimidas.

**En el juego:** se sustituyen los modelos actuales sin tocar la lógica, y los menús 3D los mostrarán automáticamente.

---

## Orden de trabajo y lo que necesito de ti

**Orden:** 0 → 1 → 2 → 3 → 4 → 5 → 6.

Las fases 0 y 1 son prioritarias: sin sonido limpio y sin fluidez, lo demás no se puede disfrutar.

**Antes de empezar necesito:**
1. **Tu equipo:** qué tarjeta gráfica tiene (o modelo del portátil) y si también juegas en móvil. Es para fijar el objetivo de rendimiento.
2. **Blender abierto** con el complemento MCP actualizado, para los árboles y los personajes.
3. **Permiso para descargar** los paquetes de recursos CC0 indicados: sonidos, árboles y personajes de Quaternius.
4. **Prioridad de cámara:** ¿el modo principal es la primera persona, con la vista aérea como modo de mando, o al revés?
