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
npx wrangler pages dev public
```

Abre http://localhost:8788. En `localhost`, el micrófono y la cámara funcionan sin HTTPS.

## 3. Publicarla gratis (Cloudflare Pages)

**Opción A, con GitHub** (recomendada, y además te sirve para el portfolio):

1. Sube la carpeta a un repositorio de GitHub. Puede ser privado. El `.gitignore` ya evita que se suba `.dev.vars`.
2. En https://dash.cloudflare.com ve a **Workers & Pages → Create → Pages → Connect to Git** y elige el repositorio.
3. Configuración del build:
   - **Framework preset**: None
   - **Build command**: (vacío)
   - **Build output directory**: `public`
4. En **Settings → Variables and Secrets**, añade `GEMINI_API_KEY` como **Secret**.
5. Vuelve a desplegar. Tendrás una dirección del tipo `https://app-yaya.pages.dev`.

A partir de ahí, cada `git push` publica la nueva versión automáticamente.

**Opción B, desde la terminal**, sin GitHub:

```bash
npx wrangler pages deploy public --project-name app-yaya
npx wrangler pages secret put GEMINI_API_KEY --project-name app-yaya
```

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
