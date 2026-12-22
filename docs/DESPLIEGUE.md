# Despliegue

El juego es una página estática en Cloudflare Pages, proyecto `feral-myth-realms`.

## Publicar

```bash
npm run typecheck
npm run lint
npm test
npm run build:client
npm run smoke
npm run deploy
npm run smoke -- https://feral-myth-realms.pages.dev/
```

`npm run deploy` necesita una sesión de Wrangler (`npx wrangler login`).

- **Rama de producción.** En Cloudflare se llama `feral-myth-realms`, aunque la de Git sea `main`. Publicar con `--branch main` solo crea una vista previa y la dirección pública no cambia.
- **Orden.** `typecheck` escribe en `apps/client/dist`, por eso va antes de compilar.

Para confirmar que la dirección pública ya sirve la versión nueva, el nombre de `assets/index-*.js` debe coincidir con el de `apps/client/dist/index.html`:

```bash
curl -s https://feral-myth-realms.pages.dev/ | grep -o 'assets/index-[^"]*js'
```

## Volver atrás

En el panel de Cloudflare: *Workers & Pages → feral-myth-realms → Deployments*, y *Rollback* en la versión elegida. Para listarlas:

```bash
npx wrangler pages deployment list --project-name feral-myth-realms
```

## Caché

- **`404.html` debe existir.** Sin esa página, Cloudflare responde a cualquier archivo ausente con la portada y un código 200. Durante los segundos en que se propaga una versión, un navegador podría recibir HTML en lugar del código del juego.
- **Los archivos se sirven con `max-age=0, must-revalidate`,** el valor por defecto. Con una caché larga, un archivo equivocado se quedaría en el navegador del visitante. Las visitas siguientes ya son instantáneas gracias al *service worker*.
- **La portada reintenta** hasta cuatro veces si el código no llega y, si sigue fallando, muestra un aviso.

## Servidor del juego anterior

`render.yaml` y `Dockerfile` describen el servidor del juego en línea anterior. El juego actual no necesita servidor.

`render.yaml` tiene `autoDeploy: true`: si el servicio sigue conectado al repositorio, cada envío a `main` lo vuelve a desplegar.
