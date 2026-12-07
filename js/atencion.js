/* Centro de atención · el formulario crea un caso en «Atención y casos» de la plataforma.
   Va a la función pública «ventanilla» (acción «caso»), que devuelve el número ATN-0000. No guarda nada en el navegador. */
'use strict';
(() => {
  const API = 'https://api.manizalesconstruye.camacolcaldas.com/functions/v1/ventanilla';
  const CORREO = 'pqr@planrecuperacionmanizales.gov.co';
  const f = document.getElementById('formulario');
  if (!f) return;
  const aviso = document.getElementById('at-aviso'), boton = document.getElementById('at-enviar'), listo = document.getElementById('at-listo');
  const digitos = v => String(v).replace(/\D/g, '');
  const val = n => { const e = f.elements[n]; return e ? String(e.value || '').trim() : ''; };

  // cada regla devuelve '' si el dato sirve, o lo que se le dice a la persona
  const REGLAS = {
    nombre: () => val('nombre').length >= 3 ? '' : 'Escriba su nombre completo.',
    documento: () => { const d = digitos(val('documento')); return d.length >= 5 && d.length <= 15 ? '' : 'Escriba el número de documento, solo con números.'; },
    celular: () => { const d = digitos(val('celular')); return d.length >= 7 && d.length <= 12 ? '' : 'Escriba un número de celular, solo con números.'; },
    correo: () => !val('correo') || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val('correo')) ? '' : 'Revise el correo: le falta algo.',
    calidad: () => val('calidad') ? '' : 'Elija una opción.',
    afectado: () => val('afectado') ? '' : 'Elija una de las dos opciones.',
    // (7-dic) el estado de hoy: solo se pregunta el que corresponde a lo que resultó afectado
    estado_inmueble: () => val('afectado') !== 'inmueble' || val('estado_inmueble') ? '' : 'Elija una opción.',
    estado_comercio: () => val('afectado') !== 'comercio' || val('estado_comercio') ? '' : 'Elija una opción.',
    direccion: () => val('direccion').length >= 5 ? '' : 'Escriba la dirección del inmueble o del comercio.',
    visita: () => val('visita') ? '' : 'Elija una opción.',
    descripcion: () => val('descripcion').length >= 10 ? '' : 'Describa la afectación y lo que necesita.',
    autoriza: () => f.elements.autoriza.checked ? '' : 'Para recibir su caso necesitamos esta autorización.',
  };

  function marca(nombre, error) {
    const caja = f.querySelector(`[data-campo="${nombre}"]`), p = document.getElementById('e-' + nombre);
    if (!caja || !p) return;
    caja.classList.toggle('mal', !!error);
    p.textContent = error; p.hidden = !error;
    caja.querySelectorAll('input, textarea').forEach(e => error ? e.setAttribute('aria-invalid', 'true') : e.removeAttribute('aria-invalid'));
  }
  // (7-dic) si la página en caché no trae un campo, no se exige
  const revisa = nombre => { if (!f.querySelector(`[data-campo="${nombre}"]`)) return true; const e = REGLAS[nombre](); marca(nombre, e); return !e; };

  // el error de un campo se quita apenas se corrige
  f.addEventListener('input', e => { const n = e.target.name; if (REGLAS[n] && f.querySelector(`[data-campo="${n}"]`).classList.contains('mal')) revisa(n); });
  f.addEventListener('change', e => { const n = e.target.name; if (REGLAS[n] && f.querySelector(`[data-campo="${n}"]`).classList.contains('mal')) revisa(n); });

  // (7-dic) las preguntas del estado de hoy cambian según sea vivienda o comercio
  const estados = { inmueble: f.querySelector('[data-campo="estado_inmueble"]'), comercio: f.querySelector('[data-campo="estado_comercio"]') };
  const muestraEstado = () => {
    const a = val('afectado');
    for (const k in estados) {
      if (!estados[k]) continue;
      const ver = k === a;
      if (!ver && !estados[k].hidden) { estados[k].querySelectorAll('input').forEach(i => { i.checked = false; }); marca('estado_' + k, ''); }
      estados[k].hidden = !ver;
    }
  };
  f.addEventListener('change', e => { if (e.target.name === 'afectado') muestraEstado(); });
  f.addEventListener('reset', () => setTimeout(muestraEstado));

  const cuenta = document.getElementById('n-descripcion');
  f.elements.descripcion.addEventListener('input', e => { cuenta.textContent = e.target.value.length.toLocaleString('es-CO'); });

  function dice(texto, conCorreo) {
    aviso.textContent = texto;
    if (conCorreo) {
      const a = document.createElement('a'); a.href = 'mailto:' + CORREO; a.textContent = CORREO;
      aviso.append(' Si el problema sigue, escríbanos a ', a, '.');
    }
    aviso.hidden = false;
  }

  let enviando = false;
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (enviando) return;
    aviso.hidden = true;
    const malos = Object.keys(REGLAS).filter(n => !revisa(n));
    if (malos.length) {
      const primero = f.querySelector(`[data-campo="${malos[0]}"]`);
      (primero.querySelector('input, textarea') || primero).focus({ preventScroll: true });
      primero.scrollIntoView({ block: 'center', behavior: document.documentElement.classList.contains('quieto') ? 'auto' : 'smooth' });
      return;
    }
    const cuerpo = {
      accion: 'caso', nombre: val('nombre'), documento: digitos(val('documento')), celular: digitos(val('celular')), correo: val('correo'),
      calidad: val('calidad'), afectado: val('afectado'),
      estado_actual: val('afectado') === 'comercio' ? val('estado_comercio') : val('estado_inmueble'), direccion: val('direccion'), barrio: val('barrio'), visita: val('visita'),
      caso_previo: val('caso_previo'), descripcion: val('descripcion'), autoriza: true, sitio: val('sitio'),
    };
    enviando = true; boton.disabled = true;
    const rotulo = boton.querySelector('span'), antes = rotulo.textContent; rotulo.textContent = 'Enviando…';
    const corta = new AbortController(), reloj = setTimeout(() => corta.abort(), 30000);
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: corta.signal });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d && d.codigo) {
        document.getElementById('at-codigo').textContent = d.codigo;
        if (d.repetida) document.getElementById('at-listo-t').textContent = 'Ya teníamos registrado su caso';
        f.reset(); f.hidden = true; listo.hidden = false;
        listo.focus({ preventScroll: true });
        listo.closest('.at-card').scrollIntoView({ block: 'start', behavior: 'auto' });
        scrollBy(0, -110);
      } else if (r.status === 429) dice('Hoy ya recibimos varios casos desde esta conexión.', true);
      else if (r.status === 400) dice('Hay un dato que no pudimos leer. Revise el formulario y envíelo de nuevo.', false);
      else dice('No pudimos registrar su caso en este momento. Intente de nuevo en unos minutos.', true);
    } catch (_) {
      dice('No pudimos registrar su caso: revise su conexión a internet e intente de nuevo.', true);
    } finally {
      clearTimeout(reloj); enviando = false; boton.disabled = false; rotulo.textContent = antes;
    }
  });
})();
