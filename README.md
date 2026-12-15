# App Yaya · Ayuda con los deberes

Esta app web está pensada para que mi abuela haga los deberes más fácilmente. Se instala en el móvil como si fuera una app normal.

- **Preguntar hablando**: dicta la duda con el micrófono, o la escribe, y la IA la responde.
- **Foto del ejercicio**: hace una foto a la hoja y puede elegir entre tres opciones:
  - *Dame una pista*
  - *Solución paso a paso*
  - *Comprueba mi respuesta*
- **Calculadora**: suma, resta, multiplicación, división y paréntesis. Funciona sin internet.
- **Mis preguntas**: guarda en el móvil las últimas 30 respuestas.
- Además:
  - Botón para leer la respuesta en voz alta.
  - Botón «Explícamelo más fácil».
  - Letra ajustable con los botones A− y A+.

## Estructura

```
App_Yaya/
├── public/                  ← lo que ve el navegador
│   ├── index.html
│   ├── styles.css
│   ├── app.js               ← navegación, micro, foto, IA, voz, historial
│   ├── calculadora.js       ← calculadora (sin eval)
│   ├── sw.js                ← permite instalarla y usarla sin conexión
│   ├── manifest.webmanifest
│   └── icons/
├── functions/api/
│   └── preguntar.js         ← servidor: guarda la clave y llama a Gemini
├── worker.js                ← entrada del Worker de Cloudflare
├── wrangler.jsonc           ← configuración de Cloudflare
├── .dev.vars.example        ← plantilla para probar en local
└── .gitignore
```

La clave de la IA **solo** está en el servidor (Cloudflare). El navegador nunca la ve.

## 1. Conseguir la clave gratis de la IA (Gemini)

1. Entra en https://aistudio.google.com con una cuenta de Google.
2. Pulsa **Get API key → Create API key**. Copia la clave.
3. Con el plan gratuito no hace falta tarjeta. Ten en cuenta que, en ese plan, Google puede usar lo que se envía para mejorar sus productos. Por eso, no conviene fotografiar documentos con datos personales.

## 2. Probarla en el ordenador

Hace falta tener Node.js instalado.

```bash
cd App_Yaya
copy .dev.vars.example .dev.vars              # en Windows (en Linux/Mac: cp)
# Edita .dev.vars y pega tu clave
npx wrangler dev
```

Abre http://localhost:8787. En `localhost`, el micrófono y la cámara funcionan sin HTTPS.

## 3. Publicarla gratis (Cloudflare Workers)

La app se publica como un Worker con archivos estáticos. `wrangler.jsonc` indica que la carpeta `public` es la web y que `worker.js` atiende `/api/preguntar`.

1. Sube los archivos a un repositorio de GitHub. Puede ser público: la clave nunca está en el código.
2. En https://dash.cloudflare.com pulsa **Create app**, conecta GitHub y elige el repositorio.
3. Deja la configuración por defecto:
   - **Build command**: vacío
   - **Deploy command**: `npx wrangler deploy`
4. Pulsa **Deploy**. Tendrás una dirección del tipo `https://app-yaya.<tu-usuario>.workers.dev`.
5. En el Worker, ve a **Settings → Variables and Secrets** y añade `GEMINI_API_KEY` como **Secret**. Si quieres, añade también `CODIGO_ACCESO`.

A partir de ahí, cada cambio que subas a GitHub se publica solo.

Desde la terminal, sin GitHub:

```bash
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY
```

Para probarla en local con la IA, crea `.dev.vars` y ejecuta `npx wrangler dev`.

### Variables opcionales

| Variable        | Para qué sirve |
|-----------------|----------------|
| `GEMINI_MODEL`  | Cambia el modelo (por defecto `gemini-flash-latest`). Los nombres disponibles se ven en AI Studio. |
| `CODIGO_ACCESO` | Si la pones, la app pide este código una sola vez y lo guarda en el móvil. Así nadie más puede gastar tu cuota aunque encuentre la dirección. |

## 4. Instalarla en el móvil de la abuela

- **Android (Chrome)**: abre la dirección y pulsa el menú ⋮ → **Instalar aplicación** (o *Añadir a pantalla de inicio*).
- **iPhone (Safari)**: abre la dirección y pulsa **Compartir → Añadir a pantalla de inicio**.

La primera vez que use el micrófono o la cámara, el móvil pedirá permiso. Hay que pulsar **Permitir**.

> Si en algún móvil el botón del micrófono no funciona, puede tocar el recuadro de texto y usar el micrófono del propio teclado.

## Al cambiar archivos

Sube el número de `VERSION` en `public/sw.js` (por ejemplo, `app-yaya-v2`). Si no lo haces, el móvil puede seguir mostrando la versión anterior guardada.

## Cambiar de IA más adelante

Toda la conexión con la IA está en `functions/api/preguntar.js`. Para usar otra (Claude, OpenAI o un modelo propio con Ollama), solo hay que cambiar ese archivo. La app no se toca.
