/* ==========================================================
   App Yaya - Calculadora
   Suma, resta, multiplicación, división y paréntesis.
   No usa eval(): tiene su propio analizador de operaciones.
   ========================================================== */
'use strict';

const Calculadora = (() => {

  const OPERADORES = '+−×÷';

  /* ---------- Analizador de operaciones ---------- */

  // Convierte "12,5×(3+2)" en una lista de piezas
  function trocear(texto) {
    const piezas = [];
    let i = 0;
    while (i < texto.length) {
      const c = texto[i];
      if (c === ' ') { i++; continue; }
      if (/[0-9,]/.test(c)) {
        let num = '';
        while (i < texto.length && /[0-9,]/.test(texto[i])) num += texto[i++];
        if (num === ',' || (num.match(/,/g) || []).length > 1) throw new Error('Número mal escrito');
        piezas.push({ tipo: 'num', valor: parseFloat(num.replace(',', '.')) });
        continue;
      }
      if (OPERADORES.includes(c) || c === '(' || c === ')') {
        piezas.push({ tipo: c });
        i++;
        continue;
      }
      throw new Error('Símbolo desconocido');
    }
    return piezas;
  }

  // Calcula el resultado respetando el orden: primero paréntesis,
  // luego × y ÷, y al final + y −.
  function evaluar(texto) {
    const piezas = trocear(texto);
    let pos = 0;
    const mirar = () => piezas[pos];
    const tomar = () => piezas[pos++];

    function suma() {
      let valor = producto();
      while (mirar() && (mirar().tipo === '+' || mirar().tipo === '−')) {
        const op = tomar().tipo;
        const der = producto();
        valor = op === '+' ? valor + der : valor - der;
      }
      return valor;
    }

    function producto() {
      let valor = factor();
      for (;;) {
        const p = mirar();
        if (!p) break;
        if (p.tipo === '×' || p.tipo === '÷') {
          tomar();
          const der = factor();
          if (p.tipo === '÷') {
            if (der === 0) throw new Error('No se puede dividir entre 0');
            valor = valor / der;
          } else {
            valor = valor * der;
          }
        } else if (p.tipo === '(' || p.tipo === 'num') {
          // Multiplicación implícita: 2(3+1) o (2)(3)
          valor = valor * factor();
        } else {
          break;
        }
      }
      return valor;
    }

    function factor() {
      const p = tomar();
      if (!p) throw new Error('Operación incompleta');
      if (p.tipo === '−') return -factor();
      if (p.tipo === '+') return factor();
      if (p.tipo === 'num') return p.valor;
      if (p.tipo === '(') {
        const valor = suma();
        const cierre = tomar();
        if (!cierre || cierre.tipo !== ')') throw new Error('Falta cerrar un paréntesis');
        return valor;
      }
      throw new Error('Operación incompleta');
    }

    const resultado = suma();
    if (pos < piezas.length) throw new Error('Operación mal escrita');
    if (!Number.isFinite(resultado)) throw new Error('El número es demasiado grande');
    // Quita errores de decimales tipo 0,1 + 0,2 = 0,30000000000000004
    return parseFloat(resultado.toPrecision(12));
  }

  // Número para enseñar en pantalla: 12.345,5
  function formatear(n) {
    return n.toLocaleString('es-ES', { maximumFractionDigits: 10 });
  }

  // Número para seguir calculando con él: -12345,5 -> "−12345,5"
  function aTexto(n) {
    return n.toLocaleString('es-ES', { maximumFractionDigits: 10, useGrouping: false }).replace('-', '−');
  }

  /* ---------- Teclado y pantalla ---------- */

  const estado = { expr: '', terminado: false };
  let elOperacion = null;
  let elResultado = null;

  function pintar(texto, esError) {
    elResultado.textContent = texto;
    elResultado.classList.toggle('calc-error', Boolean(esError));
  }

  function pulsar(t) {
    if (t === 'C') {
      estado.expr = '';
      estado.terminado = false;
      elOperacion.textContent = '';
      return pintar('0');
    }

    if (t === '=') return calcular();

    if (t === 'borrar') {
      if (estado.terminado) { estado.terminado = false; elOperacion.textContent = ''; }
      estado.expr = estado.expr.slice(0, -1);
      return pintar(estado.expr || '0');
    }

    // Después de un resultado: un número empieza una cuenta nueva,
    // un operador sigue calculando con el resultado.
    if (estado.terminado) {
      if (!OPERADORES.includes(t)) estado.expr = '';
      estado.terminado = false;
      elOperacion.textContent = '';
    }

    if (OPERADORES.includes(t)) {
      const ultimo = estado.expr.slice(-1);
      if (OPERADORES.includes(ultimo)) estado.expr = estado.expr.slice(0, -1); // cambia el operador
      const anterior = estado.expr.slice(-1);
      if ((estado.expr === '' || anterior === '(') && t !== '−') return pintar(estado.expr || '0');
    }

    if (t === ',') {
      const numeroActual = estado.expr.split(/[+−×÷()]/).pop();
      if (numeroActual.includes(',')) return;
      if (numeroActual === '') estado.expr += '0';
    }

    if (estado.expr.length >= 60) return; // límite razonable
    estado.expr += t;
    pintar(estado.expr);
  }

  function calcular() {
    if (!estado.expr) return;
    let expr = estado.expr;
    // Cierra solos los paréntesis que se hayan quedado abiertos
    const abiertos = (expr.match(/\(/g) || []).length - (expr.match(/\)/g) || []).length;
    if (abiertos > 0) expr += ')'.repeat(abiertos);

    try {
      const r = evaluar(expr);
      elOperacion.textContent = expr + ' =';
      pintar(formatear(r));
      estado.expr = aTexto(r);
      estado.terminado = true;
    } catch (err) {
      elOperacion.textContent = estado.expr;
      pintar(err.message, true);
      estado.terminado = false;
    }
  }

  // Teclado físico (útil para probar en el ordenador)
  const TECLAS_FISICAS = {
    '+': '+', '-': '−', '*': '×', 'x': '×', '/': '÷', ',': ',', '.': ',',
    '(': '(', ')': ')', 'Enter': '=', '=': '=', 'Backspace': 'borrar', 'Escape': 'C', 'Delete': 'C'
  };

  function iniciar(contenedor) {
    elOperacion = contenedor.querySelector('#calcOperacion');
    elResultado = contenedor.querySelector('#calcResultado');

    contenedor.querySelectorAll('[data-tecla]').forEach((boton) => {
      boton.addEventListener('click', () => {
        pulsar(boton.dataset.tecla);
        if (navigator.vibrate) navigator.vibrate(15);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (contenedor.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = /^[0-9]$/.test(e.key) ? e.key : TECLAS_FISICAS[e.key];
      if (!t) return;
      e.preventDefault();
      pulsar(t);
    });
  }

  return { evaluar, formatear, aTexto, iniciar };
})();

if (typeof module !== 'undefined') module.exports = Calculadora;
