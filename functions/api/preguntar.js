/* ==========================================================
   App Yaya - Función del servidor: POST /api/preguntar
   Se ejecuta en Cloudflare Pages Functions (gratis).

   Recibe la pregunta (texto y/o foto) desde la app y se la
   pasa a Google Gemini. La clave de la IA está guardada como
   variable secreta en Cloudflare, NUNCA en el navegador.

   Variables de entorno:
     GEMINI_API_KEY  (obligatoria, secreta)  clave de Google AI Studio
     GEMINI_MODEL    (opcional)              modelo a usar
     CODIGO_ACCESO   (opcional, secreta)     si se pone, la app lo pide una vez
   ========================================================== */

const MODELO_POR_DEFECTO = 'gemini-flash-latest';

const INSTRUCCIONES_BASE = `Eres un profesor muy paciente que ayuda a una persona mayor con sus deberes.
- Escribe en español de España, con frases cortas y palabras sencillas. Trátala de tú, con cariño, pero sin hablarle como a una niña.
- No uses markdown: nada de asteriscos, almohadillas, tablas ni fórmulas LaTeX.
- Escribe las operaciones con símbolos normales: +, −, ×, ÷ y =. Usa la coma para los decimales (3,5).
- Si la foto no se ve bien o falta información, dilo con amabilidad y pide otra foto más cerca y con más luz.
- Si en la hoja hay varios ejercicios y no te dice cuál, hazlos todos por orden, indicando el número de cada uno.
- Si algo no lo sabes con seguridad, dilo. No te inventes datos.`;

const INSTRUCCIONES_MODO = {
  pista: `Da SOLO una pista corta (dos o tres frases) para que llegue ella sola a la respuesta.
No des la solución final ni hagas la operación completa. No escribas ninguna línea "SOLUCIÓN:".`,

  solucion: `Explícalo paso a paso. Cada paso va en su propia línea, que empieza por "Paso 1:", "Paso 2:", etc.
Al final escribe una última línea que empiece exactamente por "SOLUCIÓN:" con la respuesta final, clara y corta.`,

  comprobar: `En la foto está el ejercicio ya hecho por ella. Revisa si lo ha hecho bien.
Empieza tu respuesta exactamente con "Está bien." o con "Hay un error.".
Si hay un error, explica dónde está y cómo se hace bien, con cariño y paso a paso ("Paso 1:", "Paso 2:"...).
Termina con una línea que empiece exactamente por "SOLUCIÓN:" con la respuesta correcta.`,

  pregunta: `Responde a su pregunta.
Si es un ejercicio o un problema, explícalo paso a paso (líneas "Paso 1:", "Paso 2:"...) y termina con una línea que empiece exactamente por "SOLUCIÓN:".
Si es una pregunta para saber algo (qué es, quién fue, qué significa una palabra), responde en pocas frases claras y termina con una línea "SOLUCIÓN:" que lo resuma en una frase.`,

  facil: `Ya le diste una explicación, pero no la ha entendido bien.
Vuelve a explicarlo de forma todavía más sencilla, con un ejemplo de la vida cotidiana (la compra, la cocina, el dinero...).
Termina con una línea que empiece exactamente por "SOLUCIÓN:".`
};

const TAMANO_MAX_FOTO = 6_000_000; // caracteres en base64 (unos 4,5 MB)

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) {
    return json({ error: 'Falta configurar la clave de la IA (GEMINI_API_KEY) en Cloudflare.' }, 500);
  }

  if (env.CODIGO_ACCESO && request.headers.get('X-Codigo') !== env.CODIGO_ACCESO) {
    return json({ error: 'Código de acceso incorrecto.' }, 401);
  }

  let datos;
  try {
    datos = await request.json();
  } catch {
    return json({ error: 'Petición no válida.' }, 400);
  }

  const modo = INSTRUCCIONES_MODO[datos.modo] ? datos.modo : 'pregunta';
  const texto = String(datos.texto || '').slice(0, 2000).trim();
  const imagen = typeof datos.imagen === 'string' ? datos.imagen : '';

  if (!texto && !imagen) return json({ error: 'No hay ninguna pregunta ni foto.' }, 400);
  if (imagen.length > TAMANO_MAX_FOTO) return json({ error: 'La foto es demasiado grande.' }, 413);

  // Lo que se le envía a la IA
  const partes = [];
  if (modo === 'facil' && datos.anterior && datos.anterior.respuesta) {
    partes.push({ text: `Esta fue tu explicación anterior:\n${String(datos.anterior.respuesta).slice(0, 6000)}` });
  }
  if (imagen) partes.push({ inline_data: { mime_type: 'image/jpeg', data: imagen } });
  partes.push({
    text: texto
      ? (imagen ? `Lo que me pide sobre la foto: ${texto}` : texto)
      : 'Mira la foto del ejercicio.'
  });

  const modelo = env.GEMINI_MODEL || MODELO_POR_DEFECTO;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;

  const cuerpo = {
    system_instruction: { parts: [{ text: `${INSTRUCCIONES_BASE}\n\n${INSTRUCCIONES_MODO[modo]}` }] },
    contents: [{ role: 'user', parts: partes }]
  };

  // Velocidad: en preguntas de texto y pistas, que la IA "piense" poco (responde mucho antes).
  // Con fotos de ejercicios se deja pensar normal, porque así se equivoca menos.
  const pensarPoco = !imagen || modo === 'pista';
  if (pensarPoco) {
    cuerpo.generationConfig = { thinkingConfig: { thinkingLevel: 'low' } };
  }

  const llamar = (datosEnvio) => fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY
    },
    body: JSON.stringify(datosEnvio)
  });

  let respuestaIA;
  try {
    respuestaIA = await llamar(cuerpo);
    // Si el modelo elegido no admite ese ajuste, se repite la pregunta sin él
    if (respuestaIA.status === 400 && cuerpo.generationConfig) {
      delete cuerpo.generationConfig;
      respuestaIA = await llamar(cuerpo);
    }
    // Si Google está saturado (500/503/504), se espera un poco y se reintenta hasta 2 veces
    for (let intento = 1; intento <= 2 && [500, 503, 504].includes(respuestaIA.status); intento++) {
      console.log('Gemini saturado, reintento', intento, 'estado', respuestaIA.status);
      await new Promise((r) => setTimeout(r, 1500 * intento));
      respuestaIA = await llamar(cuerpo);
    }
  } catch {
    return json({ error: 'No se ha podido contactar con la IA. Prueba otra vez en un momento.' }, 502);
  }

  const resultado = await respuestaIA.json().catch(() => ({}));

  if (!respuestaIA.ok) {
    // Se ve en los registros de Cloudflare (Functions > Logs) para depurar
    console.log('Error de Gemini', respuestaIA.status, JSON.stringify(resultado).slice(0, 800));
    if (respuestaIA.status === 429) {
      return json({ error: 'Se han hecho muchas preguntas seguidas. Espera un minuto y vuelve a probar.' }, 429);
    }
    const motivo = (resultado.error && resultado.error.message) ? ` ${String(resultado.error.message).slice(0, 160)}` : '';
    return json({
      error: `La IA no ha podido responder ahora. Prueba otra vez en un rato. (Error ${respuestaIA.status}.${motivo})`
    }, 502);
  }

  const partesRespuesta = (resultado.candidates && resultado.candidates[0] &&
                           resultado.candidates[0].content && resultado.candidates[0].content.parts) || [];
  const respuesta = partesRespuesta
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();

  if (!respuesta) {
    return json({ error: 'La IA no ha sabido responder. Prueba con otra foto o explícalo de otra forma.' }, 502);
  }

  return json({ respuesta });
}

function json(objeto, estado = 200) {
  return new Response(JSON.stringify(objeto), {
    status: estado,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
