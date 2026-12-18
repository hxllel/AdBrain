# AdBrain

Crea anuncios para redes sociales a partir de lo que vende tu negocio (productos, servicios,
suscripciones, cursos, eventos o una comunidad), los publica en Instagram, Facebook y TikTok y mide su alcance. Un equipo de
agentes (LangGraph) analiza el producto, escribe y evalúa frases, diseña la imagen y la revisa.

```
frontend/AdBrain  React + Vite        :5173  (proxy /api → backend)
backend           Express + Postgres  :3000  (sesiones en Postgres)
procesamiento     FastAPI + LangGraph :5000  (solo lo llama el backend, con token interno)
```

## Pipeline de agentes

```
analista → estratega → copywriter ⇄ crítico → director de arte → generador ⇄ revisor visual → community manager
```

- **Crítico:** puntúa cada frase (gancho 30 %, claridad 20 %, tono de marca 20 %, beneficio 15 %, largo 15 %),
  penaliza palabras prohibidas y frases largas. Si no hay 3 frases ≥ 8.0, el copywriter reescribe con esa
  retroalimentación (máx. 3 rondas).
- **Revisor visual:** comprueba que el texto de la imagen sea exacto y legible y que el producto se parezca a
  la foto; las imágenes que fallan se regeneran con las correcciones (máx. 3 intentos).
- El progreso se transmite en vivo (Server-Sent Events) a la pantalla "Los agentes están creando tu anuncio".

Código: `procesamiento/adbrain_agents/graph.py`.

## Qué se puede anunciar

El catálogo acepta varios tipos de oferta: producto, servicio, suscripción, curso o taller, evento,
comunidad o red (por ejemplo, un grupo de compra-venta), promoción general u otro. Cada tipo tiene sus
propios campos (periodo de pago, modalidad, fecha, plataforma…), un enlace opcional y objetivos propios.
Los productos físicos necesitan su foto real; las demás ofertas pueden ir sin foto y los agentes crean
la imagen desde cero.

## Redes sociales: publicar y medir

Cada **negocio** tiene sus propias cuentas, y puede tener varias de cada red: por ejemplo, dos páginas de
Facebook, un Instagram y dos cuentas de TikTok. En **Redes y métricas** (con el negocio elegido arriba a la
izquierda) se conectan; desde el detalle de cada anuncio se publica en todas las que elijas a la vez, al
momento o programado, y las métricas se juntan en un solo panel.

- **Una cuenta pertenece a un solo negocio.** Si intentas conectarla en otro negocio tuyo, AdBrain te dice
  en cuál está; desconéctala allá primero. (Otro usuario de AdBrain sí puede conectar la misma página a su
  propio negocio, por ejemplo una agencia.)
- **Instagram y Facebook:** al volver del inicio de sesión de Facebook, AdBrain muestra todas las páginas y
  cuentas de Instagram que encontró y eliges cuáles son de este negocio. Las que ya estaban en el negocio solo
  renuevan su conexión.
- **TikTok:** TikTok autoriza una cuenta a la vez. Para conectar otra, cierra sesión en tiktok.com (o cambia
  de cuenta en esa pantalla) y vuelve a pulsar **TikTok**.
- **Límites por cuenta:**
  - **Instagram:** el cupo oficial que reporta Meta (100 publicaciones por API cada 24 h).
  - **Facebook:** Meta no fija un tope para páginas, así que AdBrain aplica uno de seguridad (`FB_LIMITE_24H`, 25 por defecto).
  - **TikTok:** máximo 5 envíos pendientes en la bandeja de borradores cada 24 h y unas 15 publicaciones
    directas al día (`TT_LIMITE_24H`).
  - Al llegar al límite, la publicación se bloquea.
- **Programadas:** las publica una cola dentro del backend; cada 20 s revisa si hay alguna lista.
- **Métricas:** alcance, vistas, me gusta, comentarios, compartidos, guardados e interacciones. Se actualizan
  solas cada 3 h o con el botón "Actualizar". Meta puede tardar hasta 48 h en reflejarlas. TikTok solo da
  métricas de publicaciones públicas; de las cuentas muestra seguidores, me gusta y número de publicaciones.
- **Tokens:** se guardan cifrados (AES-256-GCM con `TOKEN_ENCRYPTION_KEY`) y nunca llegan al navegador. Los
  de TikTok vencen cada día y AdBrain los renueva solo; si la renovación vence (1 año) o cambias la llave,
  la cuenta aparece con **Volver a conectar**.

### Configurar la app de Meta (uso personal, sin revisión de Meta)

1. Cambia tus Instagram a cuenta profesional (empresa o creador) y liga cada uno a una página de Facebook.
2. En https://developers.facebook.com crea una app de tipo **Empresa** y agrega
   "Inicio de sesión con Facebook para empresas".
3. Registra esta URI de redirección: `<PUBLIC_URL>/api/redes/meta/callback`.
   - En desarrollo es `http://localhost:5173/api/redes/meta/callback`.
   - Con Docker es `http://localhost:8080/api/redes/meta/callback`.
4. Pon `META_APP_ID` y `META_APP_SECRET` en `.env` (Docker) o en `backend/.env`.
5. Deja la app en **modo desarrollo**. Así funciona con las cuentas de las personas que tienen rol en la
   app, sin revisión. Si después quieres conectar cuentas de otros negocios, Meta pide revisión de la app y
   verificación del negocio.

### Configurar la app de TikTok (uso personal)

1. En https://developers.tiktok.com crea una app y agrega **Login Kit** y **Content Posting API**
   (con "Direct Post" activado si quieres publicar directo).
2. Registra la URI de redirección `<PUBLIC_URL>/api/redes/tiktok/callback`. TikTok **exige HTTPS**, así que
   necesitas un dominio o un túnel también para conectar.
3. En "URL properties" verifica el dominio (o prefijo de URL) de `PUBLIC_URL`: TikTok descarga las fotos
   desde ahí y rechaza dominios sin verificar.
4. Agrega tus cuentas como usuarios de prueba (sandbox) y pon `TIKTOK_CLIENT_KEY` y `TIKTOK_CLIENT_SECRET`
   en `.env`.
5. Sin auditoría de TikTok:
   - **Enviar a borradores** (lo predeterminado) funciona normal: la foto llega a la bandeja de TikTok y la
     publicas desde la app, donde también puedes agregar música.
   - **Publicar directo** solo se permite como "Solo yo" y en cuentas privadas, con un máximo de 5 usuarios
     al día. Para publicar directo en público hay que pasar la auditoría de TikTok.

**Instagram y TikTok descargan la imagen desde tu servidor** con un enlace firmado que vence en 1 h. Para eso,
`PUBLIC_URL` tiene que ser accesible desde internet y servirse por HTTPS: un dominio o un túnel como
`cloudflared tunnel --url http://localhost:8080`. Facebook no tiene esta restricción, porque la imagen se
le sube directamente.

## Con Docker (recomendado)

```bash
cp .env.example .env      # completa secretos y claves de IA
docker compose up -d --build
```

Abre http://localhost:8080. Se levantan 4 contenedores: Postgres (el esquema se crea solo la primera vez),
el servicio de agentes (sin puerto expuesto), el backend y nginx, que sirve el frontend y pasa `/api` al backend.

Subir las imágenes a un registro:

```bash
REGISTRY=tuusuario TAG=1.0.0 docker compose build && REGISTRY=tuusuario TAG=1.0.0 docker compose push
```

En producción sirve la app por HTTPS y pon `COOKIE_SECURE=true` y `PUBLIC_URL` con tu dominio.

**Versión de Node:** una sola, Node 24, para frontend y backend: `.nvmrc`, `"engines"` en ambos
`package.json` (con `engine-strict`, `npm` se niega a instalar con otra versión) y `NODE_VERSION` en compose.
El contenedor del frontend final no lleva Node: es solo nginx con los archivos compilados.

## Puesta en marcha sin Docker

### 1. Base de datos

Instalación nueva:

```bash
psql -U postgres -d adbrain -f backend/bd.sql
```

Si ya tenías una base anterior, aplica las migraciones en orden. Conservan los datos y se pueden
repetir sin problema:

```bash
psql -U postgres -d adbrain -f backend/migrations/001_saas_v2.sql      # solo si viene del esquema original
psql -U postgres -d adbrain -f backend/migrations/002_redes_y_ofertas.sql
psql -U postgres -d adbrain -f backend/migrations/003_multicuenta_tiktok.sql
```

Con Docker:

```bash
docker compose exec -T db psql -U adbrain -d adbrain < backend/migrations/002_redes_y_ofertas.sql
docker compose exec -T db psql -U adbrain -d adbrain < backend/migrations/003_multicuenta_tiktok.sql
```

### 2. Variables de entorno

Copia los ejemplos y completa los valores (los `.env` no se suben a git):

```bash
cp backend/.env.example backend/.env
cp procesamiento/.env.example procesamiento/.env
```

`PIPELINE_TOKEN` debe ser igual en los dos archivos. En `procesamiento/.env` van `OPENAI_API_KEY`
y `GOOGLE_API_KEY` (imágenes con Gemini). Los modelos de texto se configuran por agente con
`proveedor:modelo` (por ejemplo `anthropic:claude-sonnet-5-5` instalando `langchain-anthropic`).

### 3. Servicios

```bash
cd procesamiento && python -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/uvicorn main:app --port 5000
```

```bash
cd backend && npm install && npm run dev
```

```bash
cd frontend/AdBrain && npm install && npm run dev
```

Abre http://localhost:5173.

## Pruebas

```bash
cd procesamiento && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/pytest
```

Las pruebas usan modelos simulados: no gastan créditos de API.

## Sesiones y seguridad

- Sesión en la cookie `adbrain.sid` (httpOnly, SameSite=Lax, `secure` en producción) guardada en la tabla
  `session` de Postgres. "Mantener la sesión iniciada" = 30 días; si no, 1 día.
- El id de sesión se regenera al iniciar sesión; al cerrar sesión se destruye en el servidor.
- Todas las rutas `/api` (menos `/api/auth/*`) exigen sesión y filtran por usuario: un recurso de otro
  usuario responde 404.
- Límite de 20 intentos de login/registro por IP cada 15 minutos.
