/* ==========================================================
   App Yaya - Lógica principal
   Navegación, tamaño de letra, micrófono, foto, respuestas
   de la IA, lectura en voz alta e historial.
   ========================================================== */
'use strict';

/* ---------- Configuración ---------- */
const API_URL = 'api/preguntar';      // función del servidor (functions/api/preguntar.js)
const MAX_HISTORIAL = 30;             // preguntas que se guardan en el móvil
const ESCALAS = [1, 1.15, 1.3, 1.5];  // tamaños de letra disponibles
const LADO_MAX_FOTO = 1600;           // px: se reduce la foto antes de enviarla

const TITULOS = {
  inicio: 'Ayuda con los deberes',
  preguntar: 'Preguntar hablando',
  foto: 'Foto del ejercicio',
  calculadora: 'Calculadora',
  historial: 'Mis preguntas'
};

const $ = (id) => document.getElementById(id);

/* ---------- Guardar datos en el móvil (localStorage) ---------- */
const almacen = {
  leer(clave, defecto) {
    try {
      const valor = localStorage.getItem(clave);
      return valor === null ? defecto : JSON.parse(valor);
    } catch {
      return defecto;
    }
  },
  guardar(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin espacio o bloqueado */ }
  },
  borrar(clave) {
    try { localStorage.removeItem(clave); } catch { /* nada */ }
  }
};

function escapar(texto) {
  return String(texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ==========================================================
   Navegación entre pantallas (#inicio, #foto, ...)
   ========================================================== */
let vengoDeInicio = false;

function mostrarPantalla() {
  const id = (location.hash || '#inicio').slice(1);
  const destino = TITULOS[id] ? id : 'inicio';

  document.querySelectorAll('.pantalla').forEach((s) => { s.hidden = s.id !== destino; });
  $('titulo').textContent = TITULOS[destino];
  $('btnVolver').hidden = destino === 'inicio';

  pararLectura();
  pararMicro();
  if (destino === 'historial') pintarHistorial();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', (e) => {
  const antes = new URL(e.oldURL).hash || '#inicio';
  vengoDeInicio = antes === '#inicio';
  mostrarPantalla();
});

// "← Inicio": si venimos del inicio, volvemos atrás (así el botón
// atrás del móvil también funciona como se espera).
$('btnVolver').addEventListener('click', () => {
  if (vengoDeInicio) history.back();
  else location.replace('#inicio');
});

/* ==========================================================
   Tamaño de letra
   ========================================================== */
let nivelLetra = Math.min(Math.max(Number(almacen.leer('nivelLetra', 0)) || 0, 0), ESCALAS.length - 1);

function aplicarLetra() {
  document.documentElement.style.setProperty('--escala', ESCALAS[nivelLetra]);
  $('letraMenos').disabled = nivelLetra === 0;
  $('letraMas').disabled = nivelLetra === ESCALAS.length - 1;
  almacen.guardar('nivelLetra', nivelLetra);
}

$('letraMenos').addEventListener('click', () => { nivelLetra = Math.max(0, nivelLetra - 1); aplicarLetra(); });
$('letraMas').addEventListener('click', () => { nivelLetra = Math.min(ESCALAS.length - 1, nivelLetra + 1); aplicarLetra(); });

/* ==========================================================
   Micrófono (dictado por voz del navegador)
   ========================================================== */
const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
let reconocedor = null;
let escuchando = false;

function ponerEstadoMicro(activo) {
  escuchando = activo;
  $('btnMicro').classList.toggle('escuchando', activo);
  $('textoMicro').textContent = activo ? 'Te escucho… (pulsa para parar)' : 'Pulsa aquí y habla';
}

function pararMicro() {
  if (reconocedor && escuchando) reconocedor.stop();
}

function empezarMicro() {
  const estado = $('estadoMicro');

  if (!Reconocimiento) {
    estado.textContent = 'En este móvil no puedo escuchar desde aquí. Toca el recuadro de abajo y usa el micrófono del teclado.';
    $('textoPregunta').focus();
    return;
  }

  const textoPrevio = $('textoPregunta').value.trim();
  let huboError = false;

  reconocedor = new Reconocimiento();
  reconocedor.lang = 'es-ES';
  reconocedor.interimResults = true;
  reconocedor.continuous = false;

  reconocedor.onresult = (e) => {
    let dicho = '';
    for (const resultado of e.results) dicho += resultado[0].transcript;
    $('textoPregunta').value = (textoPrevio ? textoPrevio + ' ' : '') + dicho;
  };

  reconocedor.onerror = (e) => {
    huboError = true;
    const mensajes = {
      'not-allowed': 'Hay que dar permiso para usar el micrófono. Revisa los permisos del navegador.',
      'service-not-allowed': 'Hay que dar permiso para usar el micrófono. Revisa los permisos del navegador.',
      'no-speech': 'No te he oído. Vuelve a pulsar el botón y habla un poco más alto.',
      'network': 'Para escuchar hace falta internet. Revisa la conexión.'
    };
    estado.textContent = mensajes[e.error] || 'No he podido escucharte. Prueba otra vez.';
  };

  reconocedor.onend = () => {
    ponerEstadoMicro(false);
    if (!huboError) {
      estado.textContent = $('textoPregunta').value.trim()
        ? 'Mira si está bien escrito y pulsa «Respóndeme».'
        : 'No te he oído. Vuelve a pulsar el botón.';
    }
  };

  try {
    reconocedor.start();
    ponerEstadoMicro(true);
    estado.textContent = 'Habla ahora. Cuando termines, espera un momento.';
  } catch {
    estado.textContent = 'No he podido abrir el micrófono. Prueba otra vez.';
  }
}

$('btnMicro').addEventListener('click', () => (escuchando ? pararMicro() : empezarMicro()));

$('btnBorrarTexto').addEventListener('click', () => {
  $('textoPregunta').value = '';
  $('respuestaVoz').hidden = true;
  $('estadoMicro').textContent = '';
});

/* ==========================================================
   Foto del ejercicio
   ========================================================== */
let fotoBase64 = null;

function cargarImagen(archivo) {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolver(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('No se ha podido abrir la foto.')); };
    img.src = url;
  });
}

// Reduce la foto para que se envíe rápido y gaste menos
async function prepararFoto(archivo) {
  const img = await cargarImagen(archivo);
  const factor = Math.min(1, LADO_MAX_FOTO / Math.max(img.naturalWidth, img.naturalHeight));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(img.naturalWidth * factor);
  lienzo.height = Math.round(img.naturalHeight * factor);
  lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL('image/jpeg', 0.85);
}

async function alElegirFoto(e) {
  const archivo = e.target.files && e.target.files[0];
  e.target.value = ''; // permite volver a elegir la misma foto
  if (!archivo) return;

  $('estadoFoto').textContent = 'Preparando la foto…';
  try {
    const dataUrl = await prepararFoto(archivo);
    fotoBase64 = dataUrl.split(',')[1];
    $('vistaFoto').src = dataUrl;
    $('vistaFoto').hidden = false;
    $('bloqueFoto').hidden = false;
    $('respuestaFoto').hidden = true;
    $('textoCamara').textContent = 'Hacer otra foto';
    $('estadoFoto').textContent = 'Mira si se lee bien. Si no, haz otra.';
  } catch (err) {
    $('estadoFoto').textContent = err.message;
  }
}

$('inputCamara').addEventListener('change', alElegirFoto);
$('inputGaleria').addEventListener('change', alElegirFoto);

/* ==========================================================
   Preguntar a la IA
   ========================================================== */
const NOMBRES_MODO = {
  pista: 'Pista',
  pregunta: 'Respuesta',
  solucion: 'Solución',
  comprobar: 'Comprobación',
  facil: 'Más fácil'
};

document.querySelectorAll('[data-modo]').forEach((boton) => {
  boton.addEventListener('click', () => {
    const modo = boton.dataset.modo;

    if (boton.dataset.origen === 'voz') {
      pararMicro();
      const texto = $('textoPregunta').value.trim();
      if (!texto) {
        $('estadoMicro').textContent = 'Primero pulsa el botón azul y dime tu pregunta.';
        return;
      }
      preguntar({ modo, origen: 'voz', texto, contenedor: $('respuestaVoz') });
    } else {
      if (!fotoBase64) {
        $('estadoFoto').textContent = 'Primero haz una foto a la hoja.';
        return;
      }
      preguntar({
        modo,
        origen: 'foto',
        texto: $('detalleFoto').value.trim(),
        imagen: fotoBase64,
        contenedor: $('respuestaFoto')
      });
    }
  });
});

function bloquearBotones(bloquear) {
  document.querySelectorAll('[data-modo], .respuesta-botones .btn').forEach((b) => { b.disabled = bloquear; });
}

async function preguntar(peticion) {
  const { modo, texto, imagen, contenedor, anterior } = peticion;

  pararLectura();
  contenedor.hidden = false;
  contenedor.innerHTML = '<p class="cargando"><span class="rueda" aria-hidden="true"></span>Pensando…</p>';
  contenedor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // Abierta con doble clic desde el ordenador (file://): no hay servidor para la IA
  if (location.protocol === 'file:') {
    contenedor.innerHTML = '<p class="error">Estás viendo la app desde el ordenador. ' +
      'La IA solo funciona cuando la app está publicada en internet.</p>';
    return;
  }

  bloquearBotones(true);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Codigo': almacen.leer('codigo', '')
      },
      body: JSON.stringify({ modo, texto, imagen, anterior })
    });

    // La app tiene código de acceso y no está guardado (o es incorrecto)
    if (res.status === 401) {
      almacen.borrar('codigo');
      const codigo = window.prompt('Escribe el código de acceso de la app:');
      if (codigo && codigo.trim()) {
        almacen.guardar('codigo', codigo.trim());
        bloquearBotones(false);
        return preguntar(peticion);
      }
      throw new Error('Hace falta el código de acceso para usar la ayuda.');
    }

    const datos = await res.json().catch(() => ({}));
    if (!res.ok || !datos.respuesta) {
      throw new Error(datos.error || 'El ayudante no ha podido responder. Prueba otra vez en un momento.');
    }

    pintarRespuesta(contenedor, datos.respuesta, peticion);
    guardarEnHistorial({
      fecha: Date.now(),
      modo,
      pregunta: describirPregunta(peticion),
      respuesta: datos.respuesta
    });
  } catch (err) {
    const mensaje = err instanceof TypeError
      ? 'No hay conexión a internet. Revisa el wifi o los datos y prueba otra vez.'
      : err.message;
    contenedor.innerHTML = `<p class="error">${escapar(mensaje)}</p>`;
  } finally {
    bloquearBotones(false);
  }
}

function describirPregunta({ origen, texto, anterior }) {
  if (anterior) return anterior.pregunta;
  if (origen === 'foto') return texto ? `Foto del ejercicio (${texto})` : 'Foto del ejercicio';
  return texto;
}

/* ---------- Mostrar la respuesta bonita ---------- */
function formatearRespuesta(texto) {
  const limpio = String(texto)
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*#+\s*/gm, '')
    .replace(/^\s*[*-]\s+/gm, '• ');

  return limpio
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((linea) => {
      const sol = linea.match(/^SOLUCI[ÓO]N\s*:\s*(.*)$/i);
      if (sol) {
        return `<div class="solucion"><span class="solucion-etiqueta">Solución</span>` +
               `<span class="solucion-texto">${escapar(sol[1])}</span></div>`;
      }
      if (/^est[áa] bien/i.test(linea)) return `<p class="veredicto-bien">✔ ${escapar(linea)}</p>`;
      if (/^hay (un|algún) error/i.test(linea)) return `<p class="veredicto-error">✘ ${escapar(linea)}</p>`;
      if (/^paso\s*\d+/i.test(linea)) return `<p class="paso">${escapar(linea)}</p>`;
      return `<p>${escapar(linea)}</p>`;
    })
    .join('');
}

function pintarRespuesta(contenedor, respuesta, peticion) {
  contenedor.innerHTML = `
    <div class="respuesta-cuerpo">${formatearRespuesta(respuesta)}</div>
    <div class="respuesta-botones">
      <button type="button" class="btn btn-secundario" data-accion="leer">🔊 Leer en voz alta</button>
      <button type="button" class="btn btn-secundario" data-accion="facil">Explícamelo más fácil</button>
    </div>`;

  contenedor.querySelector('[data-accion="leer"]').addEventListener('click', (e) => {
    leerEnVozAlta(respuesta, e.currentTarget);
  });

  contenedor.querySelector('[data-accion="facil"]').addEventListener('click', () => {
    preguntar({
      ...peticion,
      modo: 'facil',
      anterior: { pregunta: describirPregunta(peticion), respuesta }
    });
  });
}

/* ==========================================================
   Leer en voz alta
   ========================================================== */
let botonLeyendo = null;

function pararLectura() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (botonLeyendo) botonLeyendo.textContent = '🔊 Leer en voz alta';
  botonLeyendo = null;
}

// Cambia los símbolos para que la voz los diga bien
function textoParaVoz(texto) {
  return String(texto)
    .replace(/\*\*|__|`|#/g, '')
    .replace(/SOLUCI[ÓO]N\s*:/gi, 'Solución:')
    .replace(/×/g, ' por ')
    .replace(/÷/g, ' entre ')
    .replace(/−/g, ' menos ')
    .replace(/(\d)\s*\/\s*(\d)/g, '$1 entre $2')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 menos $2')
    .replace(/\s=\s/g, ' es igual a ');
}

function leerEnVozAlta(texto, boton) {
  if (!('speechSynthesis' in window)) {
    window.alert('Este móvil no puede leer en voz alta desde aquí.');
    return;
  }
  if (botonLeyendo === boton) { pararLectura(); return; }
  pararLectura();

  const frase = new SpeechSynthesisUtterance(textoParaVoz(texto));
  frase.lang = 'es-ES';
  frase.rate = 0.9;
  const voz = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith('es-es'))
           || speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith('es'));
  if (voz) frase.voice = voz;

  frase.onend = () => { if (botonLeyendo === boton) pararLectura(); };
  frase.onerror = frase.onend;

  botonLeyendo = boton;
  boton.textContent = '⏹ Parar';
  speechSynthesis.speak(frase);
}

// Algunos móviles cargan las voces tarde
if ('speechSynthesis' in window) speechSynthesis.getVoices();

/* ==========================================================
   Historial (se guarda solo en este móvil)
   ========================================================== */
function guardarEnHistorial(entrada) {
  const lista = almacen.leer('historial', []);
  lista.unshift(entrada);
  almacen.guardar('historial', lista.slice(0, MAX_HISTORIAL));
}

function pintarHistorial() {
  const lista = almacen.leer('historial', []);
  const caja = $('listaHistorial');
  $('btnBorrarHistorial').hidden = lista.length === 0;

  if (lista.length === 0) {
    caja.innerHTML = '<p class="historial-vacio">Todavía no has preguntado nada.<br>Aquí aparecerán tus preguntas.</p>';
    return;
  }

  caja.innerHTML = lista.map((e, i) => {
    const fecha = new Date(e.fecha).toLocaleString('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    });
    return `
      <details class="entrada">
        <summary>
          <span class="entrada-fecha">${escapar(fecha)} · ${escapar(NOMBRES_MODO[e.modo] || '')}</span>
          ${escapar(e.pregunta || 'Pregunta')}
        </summary>
        <div class="respuesta">
          ${formatearRespuesta(e.respuesta)}
          <div class="respuesta-botones">
            <button type="button" class="btn btn-secundario" data-leer="${i}">🔊 Leer en voz alta</button>
          </div>
        </div>
      </details>`;
  }).join('');

  caja.querySelectorAll('[data-leer]').forEach((boton) => {
    boton.addEventListener('click', () => leerEnVozAlta(lista[Number(boton.dataset.leer)].respuesta, boton));
  });
}

$('btnBorrarHistorial').addEventListener('click', () => {
  if (window.confirm('¿Seguro que quieres borrar todas tus preguntas guardadas?')) {
    almacen.borrar('historial');
    pintarHistorial();
  }
});

/* ==========================================================
   Arranque
   ========================================================== */
Calculadora.iniciar($('calculadora'));
aplicarLetra();
mostrarPantalla();

// Permite instalar la app en el móvil y que la calculadora funcione sin internet
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* no es grave */ });
}
