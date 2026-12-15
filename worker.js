/* ==========================================================
   App Yaya - Worker de Cloudflare
   - Las páginas de la app (carpeta public) las sirve Cloudflare solo.
   - Las preguntas a la IA (/api/preguntar) pasan por aquí.
   ========================================================== */
import { onRequestPost } from './functions/api/preguntar.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/preguntar') {
      if (request.method !== 'POST') {
        return new Response('Método no permitido', { status: 405 });
      }
      return onRequestPost({ request, env });
    }

    return env.ASSETS.fetch(request);
  }
};
