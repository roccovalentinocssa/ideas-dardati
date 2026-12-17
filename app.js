/* Ideas para videos · Farmacia Dardati
   Sin dependencias. Los datos viven en Supabase (dirección y llave pública en config.js).
   Qué puede ver y hacer cada persona lo decide la base de datos según su clave
   (ver supabase.sql y supabase-2.sql): con la de Marilina nunca salen los borradores del equipo. */

const K_LINK = 'dardati-link';
const K_EQUIPO = 'dardati-equipo';
const K_BORRADOR = 'dardati-ideas-borrador';
const K_ELEGIR = 'dardati-elegir';

const caja = {
  leer(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  borrar(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

let enlace = caja.leer(K_LINK);
let equipo = caja.leer(K_EQUIPO);

let datos = null;         // lo último que devolvió el servidor
let claveDeDatos = null;  // con qué clave se pidió
let turno = 0;
let enVuelo = 0;
let sucio = false;        // hay algo escrito sin guardar en la pantalla
let recienMandada = null; // la idea que se acaba de mandar: se muestra que llegó y que se puede editar
let editando = null;      // la idea que se está editando

const esPanel = () => location.hash.startsWith('#equipo');
const claveActual = () => (esPanel() ? equipo : (enlace || equipo));

/* Editar, prioridad, comentarios y elegir necesitan la base en su segunda versión (supabase-2.sql). */
const completa = () => !!datos && datos.v >= 2;

function olvidarClave() {
  const c = claveActual();
  if (c === equipo) { equipo = ''; caja.borrar(K_EQUIPO); }
  if (c === enlace) { enlace = ''; caja.borrar(K_LINK); }
  datos = null; claveDeDatos = null;
}

class Fallo extends Error {
  constructor(tipo) { super(tipo); this.tipo = tipo; }
}

async function pedir(accion = 'leer', cuerpo = {}, clave = claveActual()) {
  const mio = ++turno;
  const r = await consultar(accion, cuerpo, clave);
  if (mio === turno) { datos = r; claveDeDatos = clave; }
  return r;
}

async function consultar(accion, cuerpo, clave) {
  const { url, llave } = window.DARDATI;
  let res;
  try {
    res = await fetch(url + '/rest/v1/rpc/dardati', {
      method: 'POST',
      headers: { apikey: llave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_clave: clave, p_accion: accion, p_datos: cuerpo })
    });
  } catch (e) { throw new Fallo('red'); }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Fallo(err && err.code === '28000' ? 'acceso' : 'otro');
  }
  return res.json();
}

/* Hace un cambio en el servidor. Devuelve true si se guardó; si no, lo avisa. */
async function accionar(accion, cuerpo, boton) {
  if (boton) boton.disabled = true;
  enVuelo++;
  try {
    await pedir(accion, cuerpo);
    return true;
  } catch (e) {
    if (e.tipo === 'acceso') { olvidarClave(); pintar(); }
    else avisar(e.tipo === 'red'
      ? 'No hay conexión. Fijate que tengas internet y probá de nuevo.'
      : 'No se pudo guardar. Probá de nuevo en un ratito.');
    return false;
  } finally {
    enVuelo--;
    if (boton) boton.disabled = false;
  }
}

const borrador = {
  leer() {
    const base = { texto: '', link: '', prioridad: 'normal' };
    try { return { ...base, ...JSON.parse(caja.leer(K_BORRADOR) || '{}') }; }
    catch (e) { return base; }
  },
  guardar(v) { caja.guardar(K_BORRADOR, JSON.stringify(v)); }
};

/* Los videos tildados para pedir, todavía sin mandar. */
const carrito = {
  leer() {
    try { const v = JSON.parse(caja.leer(K_ELEGIR) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  },
  guardar(ids) { caja.guardar(K_ELEGIR, JSON.stringify(ids)); },
  poner(id, si) {
    const v = this.leer().filter(x => x !== id);
    if (si) v.push(id);
    this.guardar(v);
  }
};

const ESTADOS = {
  nueva:     { grupo: 'Nos llegaron',                 equipo: 'Nueva',                     paso: 0 },
  armando:   { grupo: 'Te las estamos desarrollando', equipo: 'Desarrollándola',           paso: 0 },
  lista:     { grupo: 'Listas para elegir',           equipo: 'Para que elija',            paso: 1 },
  elegida:   { grupo: 'Elegidas para grabar',         equipo: 'Eligió grabarla',           paso: 2 },
  grabada:   { grupo: 'Las estamos editando',         equipo: 'Grabada, falta editarla',   paso: 3 },
  terminada: { grupo: 'Listas para publicar',         equipo: 'Editada, falta publicarla', paso: 4 },
  publicada: { grupo: 'Publicadas',                   equipo: 'Publicada',                 paso: 5 }
};
const ORDEN_GRUPOS = ['terminada', 'lista', 'elegida', 'grabada', 'armando', 'nueva', 'publicada'];
const CAMINO = ['La pensamos', 'La elegís', 'La grabamos', 'La editamos', 'La publicás'];
const TEMAS = ['Verano', 'Humor', 'Para que comenten', 'La farmacia por dentro', 'Producto', 'Mito o verdad'];

const PRIORIDADES = {
  urgente: { nombre: 'Urgente',       ayuda: 'Es tendencia o se viene una fecha. Va primera.' },
  normal:  { nombre: 'Normal',        ayuda: 'La hacemos en el orden de siempre.' },
  espera:  { nombre: 'Puede esperar', ayuda: 'Está buena, pero no hay apuro.' }
};
const ORDEN_PRIORIDAD = ['urgente', 'normal', 'espera'];
const prioridadDe = x => (PRIORIDADES[x.prioridad] ? x.prioridad : 'normal');
const porPrioridad = (a, b) => ORDEN_PRIORIDAD.indexOf(prioridadDe(a)) - ORDEN_PRIORIDAD.indexOf(prioridadDe(b));
const SOLO_LINK = 'Un video que vi y me gustó';

const ICONOS = {
  foco:     '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V18h6v-1.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/>',
  listado:  '<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M3 6l1.2 1.2L6.5 5"/><path d="M3 12l1.2 1.2L6.5 11"/><path d="M3 18l1.2 1.2L6.5 17"/>',
  persona:  '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3.5"/><path d="M5.6 19.4a8 8 0 0 1 12.8 0"/>',
  micro:    '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/>',
  link:     '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  flecha:   '<path d="M9 5l7 7-7 7"/>',
  atras:    '<path d="M15 5l-7 7 7 7"/>',
  reloj:    '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  ojo:      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  mensaje:  '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z"/>',
  chispa:   '<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 17v4"/><path d="M17 19h4"/>',
  lapiz:    '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  check:    '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  elegir:   '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M8 12.3l2.8 2.8L16.3 9.6"/>',
  whatsapp: '<path d="M3 21l1.6-4.6A8.7 8.7 0 1 1 8 19.6z"/><path d="M9 8.6c-.4 3 3.2 6.800 6.300 6.400l.6-1.600-2.100-1-.9 1a6 6 0 0 1-2.500-2.500l1-.9-1-2.100z"/>'
};
const icono = n => `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n]}</svg>`;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nuevoId = prefijo => prefijo + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fecha = iso => new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' }).format(new Date(iso));
function urlSegura(v) {
  let s = String(v || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null; } catch (e) { return null; }
}

/* ---------------- consultas sobre los datos ---------------- */
const esPropuesta = x => !x.origen;
const tituloDe = x => (x.receta && x.receta.titulo) || x.titulo || x.texto;
const hilosDe = i => [i.id, i.propuesta].filter(Boolean);
const comentariosDe = ids => (datos.comentarios || []).filter(c => ids.includes(c.sobre));
const ultimoComentario = ids => comentariosDe(ids).slice(-1)[0] || null;
const propuestasLibres = () => datos.propuestas.filter(p =>
  p.visible && !datos.descartadas.includes(p.id) && !datos.ideas.some(i => i.propuesta === p.id));
const paraElegir = () => [...datos.ideas.filter(i => i.estado === 'lista').sort(porPrioridad), ...propuestasLibres()];
const paraGrabar = () => datos.ideas.filter(i => i.estado === 'elegida').sort(porPrioridad);

function mensajeWhatsApp() {
  const corto = s => { s = s.replace(/\s+/g, ' ').trim(); return s.length > 90 ? s.slice(0, 88).trimEnd() + '…' : s; };
  const v = paraGrabar();
  const lineas = v.map((i, n) => `${n + 1}. ${corto(tituloDe(i))}${prioridadDe(i) === 'urgente' ? ' (urgente)' : ''}`);
  return (v.length === 1 ? 'Hola Rocco! Ya elegí el video que quiero grabar:' : 'Hola Rocco! Ya elegí los videos que quiero grabar:')
    + '\n\n' + lineas.join('\n') + '\n\n¿Qué día grabamos?';
}
const linkWhatsApp = () => 'https://wa.me/' + (datos.whatsapp || '') + '?text=' + encodeURIComponent(mensajeWhatsApp());

const $vista = document.getElementById('vista');
const $barra = document.getElementById('barra');
const $aviso = document.getElementById('aviso');

let relojAviso = null;
function avisar(texto, accion) {
  clearTimeout(relojAviso);
  $aviso.innerHTML = `<span>${esc(texto)}</span>` + (accion ? `<button type="button">${esc(accion.texto)}</button>` : '');
  $aviso.hidden = false;
  if (accion) $aviso.querySelector('button').onclick = () => { $aviso.hidden = true; accion.hacer(); };
  relojAviso = setTimeout(() => { $aviso.hidden = true; }, 5500);
}

function ir(ruta) {
  if (location.hash === ruta) pintar(); else location.hash = ruta;
}

/* Para borrar hay que mantener apretado dos segundos: ni un toque ni dos seguidos borran nada. */
function pedirBorrado(lugar, pregunta, borrar) {
  sucio = true; // que el refresco automático no cierre la pregunta
  lugar.innerHTML = `
    <div class="confirmar">
      <p>${esc(pregunta)}</p>
      <button type="button" class="boton principal ancho" data-no>No, dejarla</button>
      <button type="button" class="boton mantener ancho" data-si>Mantené apretado para borrar</button>
      <p class="ayuda-borrar" role="status"></p>
    </div>`;
  lugar.querySelector('[data-no]').onclick = pintar;

  const si = lugar.querySelector('[data-si]');
  const ayuda = lugar.querySelector('.ayuda-borrar');
  let reloj = null;
  const apretar = () => {
    if (reloj || si.disabled) return;
    ayuda.textContent = '';
    si.classList.add('apretando');
    reloj = setTimeout(() => {
      reloj = null;
      si.classList.remove('apretando');
      borrar(si);
    }, 2000);
  };
  const soltar = () => {
    if (!reloj) return;
    clearTimeout(reloj);
    reloj = null;
    si.classList.remove('apretando');
    ayuda.textContent = 'No la borramos. Para borrarla, dejá apretado hasta que se llene el botón.';
  };
  si.addEventListener('pointerdown', e => { if (e.button === 0) apretar(); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup'].forEach(t => si.addEventListener(t, soltar));
  si.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) apretar();
  });
  si.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------------- prioridad ---------------- */
function selectorPrioridad(actual, pregunta) {
  return `<fieldset class="prioridad">
    <legend>${pregunta}</legend>
    <div class="opciones-prioridad">${ORDEN_PRIORIDAD.map(k => `
      <label class="op ${k}"><input type="radio" name="prioridad" value="${k}" ${k === actual ? 'checked' : ''}><span>${PRIORIDADES[k].nombre}</span></label>`).join('')}
    </div>
    <p class="ayuda" data-ayuda>${PRIORIDADES[actual].ayuda}</p>
  </fieldset>`;
}
const etiquetaPrioridad = x => `<span class="prio ${prioridadDe(x)}">${PRIORIDADES[prioridadDe(x)].nombre}</span>`;

/* Se guarda apenas se toca, sin volver a dibujar la pantalla (para no pisar lo que se esté escribiendo). */
function escucharPrioridad(idea, alGuardar) {
  const grupo = $vista.querySelector('.prioridad');
  if (!grupo) return;
  let guardada = prioridadDe(idea);
  grupo.addEventListener('change', async e => {
    const k = e.target.value;
    const ayuda = grupo.querySelector('[data-ayuda]');
    ayuda.textContent = PRIORIDADES[k].ayuda;
    if (await accionar('prioridad', { id: idea.id, prioridad: k })) {
      guardada = k;
      avisar(`Listo, quedó como “${PRIORIDADES[k].nombre}”.`);
      if (alGuardar) alGuardar(k);
    } else {
      const antes = grupo.querySelector(`input[value="${guardada}"]`);
      if (antes) { antes.checked = true; ayuda.textContent = PRIORIDADES[guardada].ayuda; }
    }
  });
}

/* ---------------- comentarios de ida y vuelta ---------------- */
const seccionComentarios = ids => `<section class="charla" data-charla="${esc(ids.join(','))}"></section>`;

function montarComentarios() {
  const lugar = $vista.querySelector('[data-charla]');
  if (!lugar || !completa()) return;
  const ids = lugar.dataset.charla.split(',');
  const nombre = c => c.autor === datos.rol
    ? (c.autor === 'equipo' ? 'Nosotros' : 'Vos')
    : (c.autor === 'equipo' ? 'CE.md' : 'Marilina');

  const dibujar = () => {
    const lista = comentariosDe(ids);
    const campoViejo = lugar.querySelector('textarea');
    const escrito = campoViejo ? campoViejo.value : '';
    lugar.innerHTML = `
      <h3>Comentarios</h3>
      <p class="bajada">${esPanel()
        ? 'Esto lo ve Marilina. Es para ir y venir con la idea hasta que quede lista para grabar.'
        : '¿Cambiarías alguna palabra? ¿Hay algo para corregir desde lo profesional? Escribinos acá y lo ajustamos.'}</p>
      ${lista.length ? `<ul class="mensajes">${lista.map(c => `
        <li class="${c.autor === datos.rol ? 'mio' : 'suyo'}">
          <span class="quien">${nombre(c)} · ${fecha(c.fecha)}</span>
          <p>${esc(c.texto)}</p>
          ${c.autor === datos.rol ? `<button type="button" class="quitar" data-quitar="${esc(c.id)}">Borrar</button>` : ''}
        </li>`).join('')}</ul>` : ''}
      <form class="comentar" novalidate>
        <textarea class="campo" placeholder="Escribí tu comentario" aria-label="Tu comentario">${esc(escrito)}</textarea>
        <p class="error" role="alert" hidden></p>
        <div class="fila">
          <button type="button" class="boton segundo" data-dictar hidden>${icono('micro')}<span>Hablar</span></button>
          <button type="submit" class="boton principal">Enviar comentario</button>
        </div>
      </form>`;

    const form = lugar.querySelector('form');
    const campo = form.querySelector('textarea');
    const error = form.querySelector('.error');
    const pararDictado = prepararDictado(form.querySelector('[data-dictar]'), campo, error, () => {});
    let idPendiente = null; // si falla y reintenta, no se duplica

    form.addEventListener('submit', async e => {
      e.preventDefault();
      pararDictado();
      const texto = campo.value.trim();
      if (!texto) {
        error.textContent = 'Escribí el comentario primero.';
        error.hidden = false; campo.focus(); return;
      }
      idPendiente = idPendiente || nuevoId('c');
      if (!await accionar('comentar', { id: idPendiente, sobre: ids[0], texto }, form.querySelector('[type=submit]'))) return;
      campo.value = '';
      dibujar();
      avisar(esPanel() ? 'Listo, ya lo ve.' : 'Listo, ya nos llegó.');
    });

    lugar.querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
      if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro? Tocá de nuevo'; return; }
      if (await accionar('borrar_comentario', { id: b.dataset.quitar }, b)) dibujar();
    });
  };
  dibujar();
}

/* ---------------- entrada, espera y errores ---------------- */
const FIRMA = '<p class="firma">Somos <b>CE.md</b>, Consultores Externos de Marketing Digital.<span>Rocco Chiavassa · Camila Aguilar</span></p>';

function puerta(contenido) {
  $barra.hidden = true;
  $vista.innerHTML = `<div class="puerta"><div class="puerta-caja">${contenido}</div></div>`;
}

function pantallaSinLink() {
  puerta(`
    <img src="perfil.jpg" alt="">
    <h1>Ideas para videos</h1>
    <p>Para entrar, abrí esta página desde el link que te mandamos por WhatsApp.</p>
    <a class="texto-boton" href="#equipo">Soy del equipo</a>
    ${FIRMA}`);
}

function pantallaEspera() {
  puerta(`<img src="perfil.jpg" alt=""><p role="status">Cargando…</p>`);
}

function pantallaFallo() {
  puerta(`
    <h1>No pudimos cargar</h1>
    <p>Fijate que tengas internet y probá de nuevo.</p>
    <button class="boton principal ancho" id="reintentar">Probar de nuevo</button>`);
  document.getElementById('reintentar').onclick = cargar;
}

function pantallaClave() {
  puerta(`
    <h1>Panel del equipo</h1>
    <form id="form-clave" novalidate>
      <label for="clave">Contraseña</label>
      <input class="campo" id="clave" type="password" autocomplete="current-password">
      <p class="error" id="clave-error" role="alert" hidden></p>
      <button class="boton principal ancho">Entrar</button>
    </form>`);
  const campo = document.getElementById('clave');
  const error = document.getElementById('clave-error');
  document.getElementById('form-clave').addEventListener('submit', async e => {
    e.preventDefault();
    const intento = campo.value.trim();
    const boton = e.target.querySelector('button');
    error.hidden = true;
    if (!intento) { error.textContent = 'Escribí la contraseña.'; error.hidden = false; return; }
    boton.disabled = true;
    try {
      const r = await pedir('leer', {}, intento);
      if (r.rol !== 'equipo') throw new Fallo('acceso');
      equipo = intento; caja.guardar(K_EQUIPO, intento);
      pintar();
    } catch (err) {
      error.textContent = err.tipo === 'acceso' ? 'Esa contraseña no es.' : 'No pudimos entrar. Fijate que tengas internet y probá de nuevo.';
      error.hidden = false;
      boton.disabled = false;
    }
  });
  campo.focus();
}

async function cargar() {
  pantallaEspera();
  try {
    await pedir();
    pintar();
  } catch (e) {
    if (e.tipo === 'acceso') { olvidarClave(); pintar(); }
    else pantallaFallo();
  }
}

/* ---------------- barra de abajo ---------------- */
function pintarBarra(activa) {
  const tab = (ruta, clave, ic, texto, n = 0, que = '') =>
    `<a href="${ruta}" ${activa === clave ? 'aria-current="page"' : ''}>${icono(ic)}<span>${texto}</span>${
      n ? `<b class="globito" aria-label="${n} ${que}">${n}</b>` : ''}</a>`;
  const porPublicar = datos.ideas.filter(i => i.estado === 'terminada').length;
  const tabs = completa()
    ? [tab('#ideas', 'ideas', 'foco', 'Anotar'),
       tab('#elegir', 'elegir', 'elegir', 'Elegir', paraElegir().length, 'para elegir'),
       tab('#mis-ideas', 'mis', 'listado', 'Mis ideas', porPublicar, 'listas para publicar'),
       tab('#instagram', 'instagram', 'persona', 'Instagram')]
    : [tab('#ideas', 'ideas', 'foco', 'Ideas'),
       tab('#mis-ideas', 'mis', 'listado', 'Mis ideas'),
       tab('#instagram', 'instagram', 'persona', 'Mi Instagram')];
  $barra.style.setProperty('--tabs', tabs.length);
  $barra.innerHTML = tabs.join('');
  $barra.hidden = false;
}

/* ---------------- pantalla: Anotar ---------------- */
function pantallaInicio() {
  const b = borrador.leer();
  const v2 = completa();
  const mandada = (v2 && datos.ideas.find(i => i.id === recienMandada)) || null;

  const anotar = mandada ? `
    <div class="anotar recibida" role="status">
      <p class="titulo">Ya nos llegó tu idea</p>
      <p class="cita">${esc(mandada.texto)}</p>
      <p class="texto">¿Te equivocaste o querés cambiarle algo? <b>La podés editar</b>, ahora o más tarde desde “Mis ideas”.</p>
      <div class="fila">
        <button type="button" class="boton segundo" id="editar-mandada">${icono('lapiz')}Editar</button>
        <button type="button" class="boton principal" id="otra">Anotar otra</button>
      </div>
    </div>` : `
    <form class="anotar" id="form-idea" novalidate>
      <label class="titulo" for="idea-texto">¿Qué se te ocurrió?</label>
      <textarea class="campo" id="idea-texto" placeholder="Por ejemplo: algo que te preguntaron hoy en el mostrador.">${esc(b.texto)}</textarea>
      <div class="link-campo" id="caja-link" ${b.link ? '' : 'hidden'}>
        <input class="campo" id="idea-link" type="url" inputmode="url" placeholder="Pegá acá el link del video" aria-label="Link del video que viste" value="${esc(b.link)}">
      </div>
      <button type="button" class="agregar-link" id="ver-link" ${b.link ? 'hidden' : ''}>${icono('link')}Vi un video parecido</button>
      ${v2 ? selectorPrioridad(prioridadDe(b), '¿Qué tan urgente es?') : ''}
      <p class="error" id="idea-error" role="alert" hidden></p>
      <div class="fila">
        <button type="button" class="boton segundo" id="dictar" hidden>${icono('micro')}<span>Hablar</span></button>
        <button type="submit" class="boton principal" id="mandar">Mandar idea</button>
      </div>
      ${v2 ? '<p class="nota-pie">Si te equivocás, después la podés editar.</p>' : ''}
    </form>`;

  let abajo;
  if (v2) {
    const n = paraElegir().length;
    abajo = `${n ? `
    <a class="atajo" href="#elegir">
      ${icono('elegir')}
      <span><b>${n === 1 ? 'Tenés 1 video listo para elegir' : `Tenés ${n} videos listos para elegir`}</b>Miralos y tildá los que querés grabar este mes.</span>
      ${icono('flecha')}
    </a>` : ''}
    <section class="seccion">
      <h2>Cómo funciona</h2>
      <ol class="pasos como">
        <li><span><b>Nos contás la idea.</b> Escrita o hablando, como te salga. Después la podés editar.</span></li>
        <li><span><b>Te la desarrollamos.</b> Si cambiarías algo, nos lo escribís en los comentarios.</span></li>
        <li><span><b>Elegís qué grabamos.</b> Tildás los videos del mes y nos avisás por WhatsApp para poner día.</span></li>
        <li><span><b>Lo grabamos y lo editamos.</b> Te lo pasamos listo para que lo publiques.</span></li>
      </ol>
    </section>`;
  } else {
    const disponibles = propuestasLibres();
    abajo = `
    <section class="seccion">
      <h2>Videos que te proponemos</h2>
      <p class="bajada">Te los pensamos nosotros. Tocá uno y te mostramos cómo es.</p>
      ${disponibles.length ? `<ul class="lista">${disponibles.map(p => `
        <li><a class="item" href="#propuesta/${esc(p.id)}">
          <span class="cuerpo">
            <span class="nombre">${esc(p.titulo)}</span>
            <span class="dato">${esc([p.tema, p.dura].filter(Boolean).join(' · '))}</span>
          </span>${icono('flecha')}
        </a></li>`).join('')}</ul>`
      : `<div class="vacio" style="margin:16px 0 0"><h2>Por ahora no hay ninguno</h2><p style="margin-bottom:0">Cuando te preparemos alguno, aparece acá.</p></div>`}
    </section>`;
  }

  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo">
      <div class="marca"><img src="perfil.jpg" alt=""><span>Farmacia Dardati</span></div>
      <h1>Hola, Marilina</h1>
      <p>Contanos qué video querés. Nosotros lo grabamos, lo editamos y te lo pasamos listo para publicar.</p>
      ${FIRMA}
    </header>
    ${anotar}
    ${abajo}
  </div>`;
  pintarBarra('ideas');

  if (mandada) {
    document.getElementById('editar-mandada').onclick = () => {
      editando = mandada.id; recienMandada = null; ir('#idea/' + mandada.id);
    };
    document.getElementById('otra').onclick = () => { recienMandada = null; pintar(); };
    return;
  }

  const form = document.getElementById('form-idea');
  const texto = document.getElementById('idea-texto');
  const link = document.getElementById('idea-link');
  const error = document.getElementById('idea-error');
  const prioridadElegida = () => {
    const r = form.querySelector('input[name=prioridad]:checked');
    return r ? r.value : prioridadDe(b);
  };
  const recordar = () => borrador.guardar({ texto: texto.value, link: link.value, prioridad: prioridadElegida() });
  texto.addEventListener('input', () => { recordar(); error.hidden = true; });
  link.addEventListener('input', () => { recordar(); error.hidden = true; });
  form.addEventListener('change', e => {
    if (e.target.name !== 'prioridad') return;
    form.querySelector('[data-ayuda]').textContent = PRIORIDADES[e.target.value].ayuda;
    recordar();
  });

  document.getElementById('ver-link').onclick = e => {
    e.currentTarget.hidden = true;
    document.getElementById('caja-link').hidden = false;
    link.focus();
  };

  const pararDictado = prepararDictado(document.getElementById('dictar'), texto, error, recordar);
  let idPendiente = null; // si falla y reintenta, no se duplica

  form.addEventListener('submit', async e => {
    e.preventDefault();
    pararDictado();
    const t = texto.value.trim();
    const url = urlSegura(link.value);
    if (url === null) {
      error.textContent = 'Ese link no parece completo. Copialo de nuevo desde Instagram, o borralo.';
      error.hidden = false; link.focus(); return;
    }
    if (!t && !url) {
      error.textContent = 'Primero contanos la idea. Con una frase alcanza.';
      error.hidden = false; texto.focus(); return;
    }
    idPendiente = idPendiente || nuevoId('i');
    const cuerpo = { id: idPendiente, texto: t, link: url };
    if (v2) cuerpo.prioridad = prioridadElegida();
    if (!await accionar('crear_idea', cuerpo, document.getElementById('mandar'))) return;
    borrador.guardar({ texto: '', link: '', prioridad: 'normal' });
    recienMandada = v2 ? idPendiente : null;
    pintar();
    window.scrollTo(0, 0);
    if (!v2) avisar('Listo, ya nos llegó tu idea.', { texto: 'Verla', hacer: () => ir('#mis-ideas') });
  });
}

/* ---------------- dictado por voz ---------------- */
let dictado = null;
function prepararDictado(boton, campo, error, alCambiar) {
  const Reconocedor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reconocedor) return () => {};
  boton.hidden = false;
  const reposo = () => {
    dictado = null;
    boton.classList.remove('escuchando');
    boton.innerHTML = icono('micro') + '<span>Hablar</span>';
  };
  boton.onclick = () => {
    if (dictado) { dictado.stop(); return; }
    const r = new Reconocedor();
    r.lang = 'es-AR'; r.continuous = true; r.interimResults = true;
    const antes = campo.value.trim() ? campo.value.trim() + ' ' : '';
    r.onresult = ev => {
      let dicho = '';
      for (const res of ev.results) dicho += res[0].transcript;
      campo.value = antes + dicho.trimStart();
      alCambiar();
    };
    r.onerror = ev => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        error.textContent = 'No pudimos usar el micrófono. Dale permiso en el navegador, o escribilo.';
        error.hidden = false;
      }
    };
    r.onend = reposo;
    try { r.start(); } catch (e) { return; }
    dictado = r;
    error.hidden = true;
    boton.classList.add('escuchando');
    boton.innerHTML = '<i class="punto"></i><span>Parar</span>';
  };
  return () => { if (dictado) dictado.abort(); };
}

/* ---------------- pantalla: Elegir qué grabamos ---------------- */
function pantallaElegir() {
  const opciones = paraElegir();
  const elegidas = paraGrabar();
  const marcadas = carrito.leer().filter(id => opciones.some(o => o.id === id));
  carrito.guardar(marcadas);

  const opcion = o => {
    const prop = esPropuesta(o);
    const n = comentariosDe(prop ? [o.id] : hilosDe(o)).length;
    const dato = [prop || o.origen === 'propuesta' ? 'Te lo proponemos nosotros' : 'Idea tuya',
                  n ? (n === 1 ? '1 comentario' : n + ' comentarios') : ''].filter(Boolean).join(' · ');
    return `<li class="opcion">
      <label>
        <input type="checkbox" value="${esc(o.id)}" ${marcadas.includes(o.id) ? 'checked' : ''}>
        <span class="tilde">${icono('check')}</span>
        <span class="cuerpo">
          <span class="nombre">${esc(tituloDe(o))}</span>
          <span class="dato">${esc(dato)}</span>
          ${!prop && prioridadDe(o) === 'urgente' ? etiquetaPrioridad(o) : ''}
        </span>
      </label>
      <a class="ver" href="${prop ? '#propuesta/' : '#idea/'}${esc(o.id)}">Leer cómo es${icono('flecha')}</a>
    </li>`;
  };

  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo bajo">
      <h1>¿Qué grabamos?</h1>
      <p>Tildá los videos que querés para este mes. Después nos avisás por WhatsApp y ponemos día.</p>
    </header>
    ${opciones.length ? `<ul class="opciones">${opciones.map(opcion).join('')}</ul>` : `
    <div class="vacio">
      <h2>${elegidas.length ? 'No queda ninguno por elegir' : 'Todavía no hay videos para elegir'}</h2>
      <p>Cuando te desarrollemos una idea, aparece acá para que la tildes.</p>
      <a class="boton principal" href="#ideas">Anotar una idea</a>
    </div>`}
    ${elegidas.length ? `
    <section class="grupo destacado">
      <h2>Ya elegiste <b>${elegidas.length}</b></h2>
      <ul class="lista">${elegidas.map(i => `
        <li><a class="item" href="#idea/${esc(i.id)}">
          <span class="cuerpo"><span class="nombre">${esc(tituloDe(i))}</span></span>${icono('flecha')}
        </a></li>`).join('')}</ul>
      <div class="acciones">
        <a class="boton segundo ancho" href="#pedido">${icono('whatsapp')}Avisarle a Rocco por WhatsApp</a>
      </div>
    </section>` : ''}
    <div class="pedido" hidden>
      <span data-cuantos></span>
      <button type="button" class="boton principal" id="pedir"></button>
    </div>
  </div>`;
  pintarBarra('elegir');

  const barra = $vista.querySelector('.pedido');
  const actualizar = () => {
    const n = carrito.leer().length;
    barra.hidden = !n;
    $vista.querySelector('.pantalla').classList.toggle('con-pedido', !!n);
    barra.querySelector('[data-cuantos]').innerHTML = `<b>${n}</b>${n === 1 ? 'tildado' : 'tildados'}`;
    barra.querySelector('button').textContent = n === 1 ? 'Quiero grabar este' : 'Quiero grabar estos';
  };
  actualizar();

  const lista = $vista.querySelector('.opciones');
  if (lista) lista.addEventListener('change', e => {
    carrito.poner(e.target.value, e.target.checked);
    actualizar();
  });

  document.getElementById('pedir').onclick = async e => {
    const ids = carrito.leer();
    const cuerpo = {
      ideas: opciones.filter(o => !esPropuesta(o) && ids.includes(o.id)).map(o => o.id),
      propuestas: opciones.filter(o => esPropuesta(o) && ids.includes(o.id)).map(o => o.id)
    };
    if (!await accionar('pedido', cuerpo, e.currentTarget)) return;
    carrito.guardar([]);
    ir('#pedido');
  };
}

function pantallaPedido() {
  if (!paraGrabar().length) return ir('#elegir');
  $vista.innerHTML = `
  <div class="pantalla">
    ${volver('#elegir', 'Elegir')}
    <div class="detalle">
      <h1>Último paso: avisale a Rocco</h1>
      <p class="origen">Se te abre WhatsApp con este mensaje ya escrito. Lo mandás y ponemos día para grabar.</p>
      <div class="mensaje-previo">${esc(mensajeWhatsApp())}</div>
      <div class="acciones">
        <a class="boton principal ancho" href="${esc(linkWhatsApp())}" target="_blank" rel="noopener">${icono('whatsapp')}Mandar por WhatsApp</a>
        <a class="texto-boton" href="#mis-ideas">Ver mis ideas</a>
      </div>
    </div>
  </div>`;
  pintarBarra('elegir');
}

/* ---------------- pantalla: Mis ideas ---------------- */
function pantallaMisIdeas() {
  const v2 = completa();
  const grupos = ORDEN_GRUPOS.map(estado => {
    const ideas = datos.ideas.filter(i => i.estado === estado).sort(porPrioridad);
    if (!ideas.length) return '';
    const clase = ['terminada', 'lista', 'elegida'].includes(estado) ? ' destacado' : ['armando', 'grabada'].includes(estado) ? ' espera' : '';
    return `<section class="grupo${clase}">
      <h2>${ESTADOS[estado].grupo} <b>${ideas.length}</b></h2>
      <ul class="lista">${ideas.map(i => {
        const ultimo = ultimoComentario(hilosDe(i));
        const marcas = !v2 || estado === 'publicada' ? '' :
          etiquetaPrioridad(i) + (ultimo && ultimo.autor === 'equipo' ? '<span class="etiqueta comento">Te escribimos</span>' : '');
        return `
        <li><a class="item" href="#idea/${esc(i.id)}">
          <span class="cuerpo">
            <span class="nombre">${esc(tituloDe(i))}</span>
            <span class="dato">${i.origen === 'propuesta' ? 'La elegiste el' : 'La anotaste el'} ${fecha(i.creada)}</span>
            ${marcas ? `<span class="etiquetas">${marcas}</span>` : ''}
          </span>${icono('flecha')}
        </a></li>`;
      }).join('')}</ul>
    </section>`;
  }).join('');

  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo bajo">
      <h1>Mis ideas</h1>
      <p>${v2 ? 'Tocá una para ver en qué está, editarla o dejarnos un comentario.' : 'Acá ves en qué está cada una.'}</p>
    </header>
    ${grupos || `<div class="vacio">
      <h2>Todavía no hay ninguna</h2>
      <p>La primera puede ser algo que te pregunten siempre en el mostrador.</p>
      <a class="boton principal" href="#ideas">Anotar una idea</a>
    </div>`}
  </div>`;
  pintarBarra('mis');
}

/* ---------------- el desarrollo de un video (propuesta o idea) ---------------- */
function htmlReceta(r) {
  return `<article class="receta">
    <h2>Así arranca</h2>
    <p class="frase">${esc(r.arranque)}</p>
    <hr class="corte">
    <h2>Cómo lo pensamos</h2>
    <ol class="pasos">${(r.pasos || []).map(p => `<li><span>${esc(p)}</span></li>`).join('')}</ol>
    ${r.dura ? `<hr class="corte"><p class="dura">${icono('reloj')}Dura unos ${esc(r.dura)}</p>` : ''}
    ${r.posteo ? `<hr class="corte"><h2>Para escribir cuando lo publiques</h2><p class="posteo">${esc(r.posteo)}</p>` : ''}
  </article>`;
}

const volver = (ruta, texto) => `<div class="arriba"><a class="volver" href="${ruta}">${icono('atras')}${texto}</a></div>`;

function pantallaPropuesta(id) {
  const p = datos.propuestas.find(x => x.id === id && x.visible);
  if (!p) return ir('#ideas');
  const v2 = completa();
  const yaElegida = datos.ideas.find(i => i.propuesta === p.id);
  if (v2 && yaElegida) return ir('#idea/' + yaElegida.id);
  const atras = v2 ? '#elegir' : '#ideas';

  $vista.innerHTML = `
  <div class="pantalla">
    ${volver(atras, v2 ? 'Elegir' : 'Ideas')}
    <div class="detalle">
      <h1>${esc(p.titulo)}</h1>
      ${p.tema ? `<p class="origen">${esc(p.tema)}</p>` : ''}
      ${htmlReceta(p)}
      <div class="acciones" id="acciones">
        ${v2 && carrito.leer().includes(p.id)
          ? '<a class="boton principal ancho" href="#elegir">Ya lo tildaste. Ir a elegir</a>'
          : '<button class="boton principal ancho" id="quiero">Lo quiero grabar</button>'}
        <button class="texto-boton" id="no">No es para mí</button>
      </div>
      ${v2 ? seccionComentarios([p.id]) : ''}
    </div>
  </div>`;
  pintarBarra(v2 ? 'elegir' : 'ideas');

  const quiero = document.getElementById('quiero');
  if (quiero) quiero.onclick = async () => {
    if (v2) {
      carrito.poner(p.id, true);
      ir('#elegir');
      return;
    }
    if (!await accionar('elegir', { id: nuevoId('i'), propuesta: p.id }, quiero)) return;
    ir('#mis-ideas');
    setTimeout(() => avisar('Buenísimo, lo sumamos a tus ideas.'), 60);
  };
  document.getElementById('no').onclick = () => {
    sucio = true;
    document.getElementById('acciones').innerHTML = `
      <div class="confirmar">
        <p>¿Seguro? Este video se va de tu lista.</p>
        <button type="button" class="boton principal ancho" id="no-sacar">No, dejarlo</button>
        <button type="button" class="texto-boton" id="si-sacar">Sí, no es para mí</button>
      </div>`;
    document.getElementById('no-sacar').onclick = pintar;
    document.getElementById('si-sacar').onclick = async e => {
      if (!await accionar('descartar', { id: p.id }, e.currentTarget)) return;
      carrito.poner(p.id, false);
      ir(atras);
      setTimeout(() => avisar('Lo sacamos de la lista.', {
        texto: 'Deshacer',
        hacer: async () => { if (await accionar('restaurar', { id: p.id })) pintar(); }
      }), 60);
    };
  };
}

/* ---------------- pantalla: una idea ---------------- */
const EN_QUE_ESTA = {
  nueva:     ['Ya nos llegó', 'La leemos y te la devolvemos desarrollada, con cómo pensamos el video.'],
  armando:   ['Te la estamos desarrollando', 'Cuando esté, vas a ver acá cómo pensamos el video.'],
  lista:     ['Lista para que la mires', 'Si cambiarías algo, escribinos en los comentarios. Si te cierra, sumala a los videos que grabamos.'],
  elegida:   ['La elegiste para grabar', 'Ponemos día por WhatsApp y la grabamos.'],
  grabada:   ['Te la estamos editando', 'Cuando esté lista, te la pasamos para que la publiques.'],
  terminada: ['¡Ya está lista!', 'Te pasamos el video. Cuando lo subas a Instagram, tocá “Ya la publiqué”.'],
  publicada: ['Ya está publicada', '']
};

function pantallaIdea(id) {
  const i = datos.ideas.find(x => x.id === id);
  if (!i) return ir('#mis-ideas');
  const v2 = completa();
  const puedeEditar = v2 && i.origen === 'marilina';
  if (editando === i.id && puedeEditar) return pantallaEditar(i);

  const paso = ESTADOS[i.estado].paso;
  const camino = CAMINO.map((nombre, n) => {
    const clase = n < paso ? 'hecho' : n === paso ? 'ahora' : '';
    return `<li class="${clase}" ${clase === 'ahora' ? 'aria-current="step"' : ''}>${nombre}</li>`;
  }).join('');

  const [ahora, detalle] = EN_QUE_ESTA[i.estado];
  const conReceta = i.receta && !['nueva', 'armando'].includes(i.estado);
  const titulo = tituloDe(i);

  const laGrabeYo = '<button class="texto-boton" data-pasar="grabada">Esta la grabé yo con el celu</button>';
  let accion = '';
  if (i.estado === 'lista') {
    accion = (!v2 ? '' : carrito.leer().includes(i.id)
      ? '<a class="boton principal ancho" href="#elegir">Ya lo tildaste. Ir a elegir</a>'
      : '<button class="boton principal ancho" id="sumar">Lo quiero grabar</button>') + laGrabeYo;
  } else if (i.estado === 'elegida') {
    accion = `<a class="boton principal ancho" href="#pedido">${icono('whatsapp')}Avisarle a Rocco por WhatsApp</a>
      <button class="texto-boton" data-pasar="lista">Mejor no la grabamos este mes</button>` + laGrabeYo;
  } else if (i.estado === 'terminada') {
    accion = '<button class="boton principal ancho" data-pasar="publicada">Ya la publiqué</button>';
  }

  $vista.innerHTML = `
  <div class="pantalla">
    ${volver('#mis-ideas', 'Mis ideas')}
    <div class="detalle">
      <h1 class="${titulo.length > 70 ? 'larga' : ''}">${esc(titulo)}</h1>
      ${i.origen === 'marilina' && titulo !== i.texto ? `<div class="lo-tuyo"><b>Lo que nos escribiste</b>${esc(i.texto)}</div>` : ''}
      ${i.link ? `<p class="origen"><a href="${esc(i.link)}" target="_blank" rel="noopener">Ver el video que nos pasaste</a></p>` : ''}
      ${puedeEditar ? `<div class="tu-idea">
        <button type="button" class="boton segundo ancho" id="editar">${icono('lapiz')}Editar esta idea</button>
        <p>¿Te equivocaste o querés cambiarle algo? La podés editar cuando quieras.</p>
      </div>` : ''}
      <ol class="camino">${camino}</ol>
      <div class="pendiente"><b>${ahora}</b>${detalle}</div>
      ${conReceta ? htmlReceta(i.receta) : ''}
      ${accion ? `<div class="acciones">${accion}</div>` : ''}
      ${v2 ? seccionComentarios(hilosDe(i)) : ''}
      ${v2 && i.estado !== 'publicada' ? selectorPrioridad(prioridadDe(i), '¿Qué tan urgente es?') : ''}
      <div class="acciones" id="acciones">
        <button class="texto-boton" id="borrar">Borrar esta idea</button>
      </div>
    </div>
  </div>`;
  pintarBarra('mis');
  if (v2) escucharPrioridad(i);

  const editar = document.getElementById('editar');
  if (editar) editar.onclick = () => { editando = i.id; pintar(); window.scrollTo(0, 0); };

  const sumar = document.getElementById('sumar');
  if (sumar) sumar.onclick = () => { carrito.poner(i.id, true); ir('#elegir'); };

  $vista.querySelectorAll('[data-pasar]').forEach(b => b.onclick = async () => {
    const estado = b.dataset.pasar, antes = i.estado;
    if (!await accionar('estado', { id: i.id, estado }, b)) return;
    pintar();
    avisar({
      grabada: '¡Buenísimo! Mandanos el video y te lo editamos.',
      publicada: '¡Genial! Quedó como publicada.',
      lista: 'Listo, la sacamos de este mes.'
    }[estado], {
      texto: 'Deshacer',
      hacer: async () => { if (await accionar('estado', { id: i.id, estado: antes })) pintar(); }
    });
  });

  document.getElementById('borrar').onclick = () =>
    pedirBorrado(document.getElementById('acciones'), '¿Seguro que la querés borrar?', async b => {
      if (await accionar('borrar_idea', { id: i.id }, b)) ir('#mis-ideas');
    });
}

function pantallaEditar(i) {
  $vista.innerHTML = `
  <div class="pantalla">
    <div class="arriba"><a class="volver" href="#idea/${esc(i.id)}" id="cancelar-arriba">${icono('atras')}Volver</a></div>
    <div class="detalle">
      <h1>Editá tu idea</h1>
      <form class="editar" id="form-editar" novalidate>
        <textarea class="campo" id="editar-texto" aria-label="Tu idea" placeholder="Contanos la idea">${esc(i.texto === SOLO_LINK ? '' : i.texto)}</textarea>
        <input class="campo" id="editar-link" type="url" inputmode="url" placeholder="Link de un video parecido, si tenés" aria-label="Link de un video parecido" value="${esc(i.link)}">
        <p class="error" id="editar-error" role="alert" hidden></p>
        <div class="fila">
          <button type="button" class="boton segundo" id="dictar" hidden>${icono('micro')}<span>Hablar</span></button>
          <button type="submit" class="boton principal" id="guardar-edicion">Guardar cambios</button>
        </div>
        <button type="button" class="texto-boton" id="cancelar">Cancelar, dejarla como estaba</button>
      </form>
    </div>
  </div>`;
  pintarBarra('mis');
  sucio = true; // que el refresco automático no pise lo que está cambiando

  const texto = document.getElementById('editar-texto');
  const link = document.getElementById('editar-link');
  const error = document.getElementById('editar-error');
  const pararDictado = prepararDictado(document.getElementById('dictar'), texto, error, () => {});
  const salir = e => { e.preventDefault(); editando = null; pintar(); };
  document.getElementById('cancelar').onclick = salir;
  document.getElementById('cancelar-arriba').onclick = salir;

  document.getElementById('form-editar').addEventListener('submit', async e => {
    e.preventDefault();
    pararDictado();
    const t = texto.value.trim();
    const url = urlSegura(link.value);
    error.hidden = true;
    if (url === null) {
      error.textContent = 'Ese link no parece completo. Copialo de nuevo desde Instagram, o borralo.';
      error.hidden = false; link.focus(); return;
    }
    if (!t && !url) {
      error.textContent = 'La idea no puede quedar vacía. Si no la querés más, la podés borrar.';
      error.hidden = false; texto.focus(); return;
    }
    if (!await accionar('editar_idea', { id: i.id, texto: t, link: url }, document.getElementById('guardar-edicion'))) return;
    editando = null;
    pintar();
    window.scrollTo(0, 0);
    avisar('Listo, guardamos los cambios.');
  });
}

/* ---------------- pantalla: Mi Instagram ---------------- */
function pantallaInstagram() {
  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo"><h1>Mi Instagram</h1></header>
    <div class="perfil">
      <img src="perfil.jpg" alt="Logo de Farmacia Dardati Online">
      <h2>Farmacia Dardati</h2>
      <p class="usuario">@farmaciadardati</p>
      <div class="numeros">
        <div><b>9.101</b><span>seguidores</span></div>
        <div><b>1.019</b><span>seguidos</span></div>
      </div>
      <p class="bio">Expertos en dermocosmética y cuidado de la piel. Rafaela y envíos a todo el país.</p>
      <p class="fuente">Datos públicos al 23 de septiembre de 2026.</p>
      <a class="boton segundo ancho" href="https://www.instagram.com/farmaciadardati/" target="_blank" rel="noopener">Abrir Instagram</a>
    </div>
    <section class="seccion">
      <h2>Muy pronto</h2>
      <p class="bajada">Cuando conectemos tu cuenta, acá vas a ver:</p>
      <ul class="despues">
        <li>${icono('ojo')}Cuánta gente vio cada video</li>
        <li>${icono('mensaje')}Cuáles te trajeron más consultas</li>
        <li>${icono('chispa')}Qué video nos conviene hacer después</li>
      </ul>
    </section>
  </div>`;
  pintarBarra('instagram');
}

/* ---------------- panel del equipo ---------------- */
const leerPasos = v => v.split('\n').map(s => s.trim()).filter(Boolean);

function mostrarError(texto) {
  const e = document.getElementById('ficha-error');
  e.textContent = texto; e.hidden = false;
}

/* Deja el número como lo quiere WhatsApp. null = no parece un número completo. */
function numeroWhatsApp(v) {
  let d = v.replace(/\D/g, '').replace(/^00/, '');
  if (!d) return '';
  if (d.startsWith('54')) d = d.slice(2).replace(/^9/, '');
  else if (v.trim().startsWith('+')) return d.length >= 10 && d.length <= 15 ? d : null;
  d = d.replace(/^0/, '');
  return d.length === 10 ? '549' + d : null;
}

function fichaIdea(i) {
  const r = i.receta || {};
  const v2 = completa();
  const laVe = !['nueva', 'armando'].includes(i.estado);
  const estados = v2 ? ['lista', 'elegida', 'grabada', 'terminada', 'publicada'] : ['lista', 'grabada', 'publicada'];
  return `<div class="ficha">
    <h2>${i.origen === 'propuesta' ? 'Idea nuestra' : 'Lo que anotó Marilina'}</h2>
    ${i.origen === 'marilina' ? `<p class="dicho">${esc(i.texto)}</p>` : ''}
    ${i.link ? `<p class="referencia">Video de referencia: <a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.link)}</a></p>` : ''}
    ${i.editada ? `<p class="aviso-ve no">La editó el ${fecha(i.editada)}. Fijate que lo que le preparaste siga coincidiendo.</p>` : ''}
    ${v2 ? selectorPrioridad(prioridadDe(i), 'Prioridad') : ''}
    <p class="aviso-ve ${laVe ? 'si' : 'no'}">${laVe
      ? 'Esto ya lo está viendo. Cambiá lo que quieras y tocá Guardar cambios: le aparece en el momento.'
      : 'Lo que escribas acá no lo ve hasta que se lo mandes.'}</p>
    <form id="form-receta" novalidate>
      ${laVe ? `<label>En qué está
        <select class="campo" name="estado">
          ${estados.map(e => `<option value="${e}" ${e === i.estado ? 'selected' : ''}>${ESTADOS[e].equipo}</option>`).join('')}
        </select>
      </label>` : ''}
      <label>Título del video <small>Opcional y corto. Es lo que ve en la lista y lo que sale en el WhatsApp.</small>
        <input class="campo" name="titulo" value="${esc(r.titulo || i.titulo || '')}" placeholder="Remedios y calor">
      </label>
      <label>Así arranca <small>La primera frase del video, tal cual la diría Marilina.</small>
        <textarea class="campo" name="arranque">${esc(r.arranque)}</textarea>
      </label>
      <label>Cómo lo pensamos <small>Un paso por renglón. Tres alcanzan.</small>
        <textarea class="campo alto" name="pasos">${esc((r.pasos || []).join('\n'))}</textarea>
      </label>
      <label>Cuánto dura <small>Opcional. Si lo dejás vacío, no se muestra.</small>
        <input class="campo" name="dura" value="${esc(r.dura)}" placeholder="30 segundos">
      </label>
      <label>Texto para cuando lo publique <small>Opcional</small>
        <textarea class="campo" name="posteo">${esc(r.posteo)}</textarea>
      </label>
      <p class="error" id="ficha-error" role="alert" hidden></p>
      <div class="botones">
        ${laVe
          ? `<button class="boton principal" value="guardar">Guardar cambios</button>
             <button class="boton segundo" value="sacar">Sacársela</button>`
          : `<button class="boton principal" value="mandar">Mandársela a Marilina</button>
             <button class="boton segundo" value="guardar">Guardar sin mostrársela</button>`}
      </div>
    </form>
    ${v2 ? seccionComentarios(hilosDe(i)) : ''}
    <div class="acciones" id="acciones"><button type="button" class="texto-boton peligro" id="borrar-idea">Borrar esta idea</button></div>
  </div>`;
}

function fichaPropuesta(p) {
  const nueva = !p;
  p = p || { titulo: '', tema: TEMAS[0], arranque: '', pasos: [], dura: '', visible: false };
  const temas = TEMAS.includes(p.tema) || !p.tema ? TEMAS : [p.tema, ...TEMAS];
  return `<div class="ficha">
    <h2>${nueva ? 'Nueva idea nuestra' : 'Editar idea nuestra'}</h2>
    <p class="aviso-ve ${p.visible ? 'si' : 'no'}">${p.visible
      ? 'Esta ya la está viendo. Cambiá lo que quieras y tocá Guardar cambios: le aparece en el momento.'
      : 'Esta la ven solo ustedes hasta que se la manden.'}</p>
    <form id="form-propuesta" novalidate>
      <label>Título <input class="campo" name="titulo" value="${esc(p.titulo)}" placeholder="Cómo guardar los remedios en verano"></label>
      <label>Tema
        <select class="campo" name="tema">
          ${temas.map(t => `<option ${t === p.tema ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
      </label>
      <label>Así arranca <small>La primera frase del video.</small>
        <textarea class="campo" name="arranque">${esc(p.arranque)}</textarea>
      </label>
      <label>Cómo lo pensamos <small>Un paso por renglón. Tres alcanzan.</small>
        <textarea class="campo alto" name="pasos">${esc((p.pasos || []).join('\n'))}</textarea>
      </label>
      <label>Cuánto dura <small>Opcional. Si lo dejás vacío, no se muestra.</small>
        <input class="campo" name="dura" value="${esc(p.dura)}" placeholder="30 segundos">
      </label>
      <p class="error" id="ficha-error" role="alert" hidden></p>
      <div class="botones">
        ${p.visible
          ? `<button class="boton principal" value="guardar">Guardar cambios</button>
             <button class="boton segundo" value="sacar">Sacársela</button>`
          : `<button class="boton principal" value="mandar">Mandársela a Marilina</button>
             <button class="boton segundo" value="guardar">Guardar sin mostrársela</button>`}
      </div>
    </form>
    ${completa() && !nueva && p.visible ? seccionComentarios([p.id]) : ''}
    ${nueva ? '' : `<div class="acciones" id="acciones"><button type="button" class="texto-boton peligro" id="borrar-propuesta">Borrar esta idea</button></div>`}
  </div>`;
}

function fichaAjustes() {
  return `<div class="ficha">
    <h2>WhatsApp para los pedidos</h2>
    <p class="explica">Cuando Marilina elija qué videos grabar, la página le abre WhatsApp con el mensaje ya escrito para este número.</p>
    <form id="form-ajustes" novalidate>
      <label>Tu número <small>Código de área y número, sin el 0 ni el 15. Por ejemplo: 3492 123456</small>
        <input class="campo" name="numero" type="tel" inputmode="tel" value="${esc(datos.whatsapp ? '+' + datos.whatsapp : '')}">
      </label>
      <p class="error" id="ficha-error" role="alert" hidden></p>
      <div class="botones">
        <button class="boton principal">Guardar número</button>
        ${datos.whatsapp ? `<a class="boton segundo" href="https://wa.me/${esc(datos.whatsapp)}" target="_blank" rel="noopener">Probar</a>` : ''}
      </div>
    </form>
  </div>`;
}

const ETAPAS = [
  { titulo: 'Eligió para grabar', estados: ['elegida'] },
  { titulo: 'Para desarrollar', estados: ['nueva', 'armando'], vacio: 'No hay nada nuevo para desarrollar.' },
  { titulo: 'Mandadas, falta que elija', estados: ['lista'], propuestas: true },
  { titulo: 'Grabadas, falta editar', estados: ['grabada'] },
  { titulo: 'Editadas, falta que publique', estados: ['terminada'] },
  { titulo: 'Publicadas', estados: ['publicada'] }
];

function pantallaEquipo(seleccion) {
  $barra.hidden = true;
  if (datos.rol !== 'equipo') { equipo = ''; caja.borrar(K_EQUIPO); return pantallaClave(); }

  const v2 = completa();
  const idea = datos.ideas.find(i => i.id === seleccion) || null;
  const propuesta = datos.propuestas.find(p => p.id === seleccion) || null;
  const actual = id => (id === seleccion ? 'aria-current="true"' : '');
  const et = (texto, clase = '') => `<span class="etiqueta ${clase}">${esc(texto)}</span>`;
  const comento = ids => {
    const u = ultimoComentario(ids);
    return u && u.autor === 'marilina' ? et('Te comentó', 'comento') : '';
  };
  const fila = (x, etiquetas) => `
    <li><a class="item" href="#equipo/${esc(x.id)}" ${actual(x.id)}>
      <span class="cuerpo">
        <span class="nombre">${esc(tituloDe(x))}</span>
        <span class="etiquetas">${etiquetas}</span>
      </span>${icono('flecha')}
    </a></li>`;
  const claseEstado = e => ['lista', 'elegida', 'terminada'].includes(e) ? 'lista-estado' : e;
  const filaIdea = i => fila(i, et(ESTADOS[i.estado].equipo, claseEstado(i.estado))
    + (v2 && i.estado !== 'publicada' ? etiquetaPrioridad(i) : '') + comento(hilosDe(i)));
  const filaPropuesta = p => fila(p, et('Idea nuestra', 'lista-estado') + comento([p.id]));
  const grupo = (titulo, filas) => `<h3 class="sub">${titulo} <b>${filas.length}</b></h3><ul class="lista">${filas.join('')}</ul>`;

  const etapas = ETAPAS.map(e => {
    const filas = datos.ideas.filter(i => e.estados.includes(i.estado)).sort(porPrioridad).map(filaIdea)
      .concat(e.propuestas ? propuestasLibres().map(filaPropuesta) : []);
    if (!filas.length) return e.vacio ? `<h3 class="sub">${e.titulo}</h3><p class="nada">${e.vacio}</p>` : '';
    return grupo(e.titulo, filas);
  }).join('');

  const guardadas = datos.propuestas.filter(p => !p.visible);
  const rechazadas = datos.propuestas.filter(p =>
    p.visible && datos.descartadas.includes(p.id) && !datos.ideas.some(i => i.propuesta === p.id));

  $vista.innerHTML = `
  <div class="equipo">
    <header>
      <h1>Panel del equipo</h1>
      <div class="arriba-botones">
        <a class="boton segundo" href="#ideas">Ver como Marilina</a>
        <button class="boton segundo" id="salir">Salir</button>
      </div>
    </header>
    ${v2 && !datos.whatsapp ? '<p class="nota">Falta cargar el WhatsApp donde querés recibir los pedidos de Marilina. <a href="#equipo/ajustes">Cargarlo ahora</a></p>' : ''}
    <div class="columnas">
      <div>
        ${etapas}
        <h3 class="sub">Nuestras, sin mostrar</h3>
        ${guardadas.length
          ? `<ul class="lista">${guardadas.map(p => fila(p, et('Solo la ven ustedes', 'armando'))).join('')}</ul>`
          : `<p class="nada">No hay ninguna guardada.</p>`}
        ${rechazadas.length ? grupo('Dijo que no', rechazadas.map(p => fila(p, et('No le cerró') + comento([p.id])))) : ''}
        <div class="acciones">
          <a class="boton segundo ancho" href="#equipo/nueva">Nueva idea nuestra</a>
          ${v2 ? '<a class="texto-boton" href="#equipo/ajustes">WhatsApp para los pedidos</a>' : ''}
        </div>
      </div>
      ${seleccion === 'ajustes' && v2 ? fichaAjustes() : idea ? fichaIdea(idea) : fichaPropuesta(propuesta)}
    </div>
  </div>`;

  document.getElementById('salir').onclick = () => {
    equipo = ''; caja.borrar(K_EQUIPO); datos = null; claveDeDatos = null; pintar();
  };

  const preguntarBorrar = (botonId, pregunta, accion, id) => {
    const b = document.getElementById(botonId);
    if (!b) return;
    b.onclick = () => pedirBorrado(document.getElementById('acciones'), pregunta, async si => {
      if (!await accionar(accion, { id }, si)) return;
      ir('#equipo');
      setTimeout(() => avisar('Borrada.'), 60);
    });
  };
  if (idea) preguntarBorrar('borrar-idea', '¿Seguro que la quieren borrar? También le desaparece a Marilina.', 'borrar_idea', idea.id);
  if (propuesta) preguntarBorrar('borrar-propuesta', '¿Seguro que la quieren borrar? No se puede deshacer.', 'borrar_propuesta', propuesta.id);

  if (idea && v2) escucharPrioridad(idea, k => {
    const e = $vista.querySelector('.item[aria-current="true"] .prio');
    if (e) { e.className = 'prio ' + k; e.textContent = PRIORIDADES[k].nombre; }
  });

  const fa = document.getElementById('form-ajustes');
  if (fa) fa.addEventListener('submit', async e => {
    e.preventDefault();
    const numero = numeroWhatsApp(fa.elements.numero.value);
    if (numero === null) return mostrarError('Ese número no parece completo. Poné el código de área y el número, sin el 0 ni el 15.');
    if (!await accionar('ajustar', { whatsapp: numero }, fa.querySelector('button'))) return;
    pintar();
    avisar(numero ? 'Guardado. Tocá “Probar” para ver que abra tu WhatsApp.' : 'Listo, quedó sin número.');
  });

  const fr = document.getElementById('form-receta');
  if (fr) fr.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(fr);
    const receta = {
      titulo: f.get('titulo').trim(), arranque: f.get('arranque').trim(), pasos: leerPasos(f.get('pasos')),
      dura: f.get('dura').trim(), posteo: f.get('posteo').trim()
    };
    const laVe = !['nueva', 'armando'].includes(idea.estado);
    const boton = e.submitter;
    const cual = boton ? boton.value : 'guardar';
    let estado, mensaje;
    if (cual === 'mandar') { estado = 'lista'; mensaje = v2 ? 'Listo. Ya le aparece en “Elegir”.' : 'Listo. Ya la ve.'; }
    else if (cual === 'sacar') { estado = 'armando'; mensaje = 'Listo. Ya no la ve. Lo que escribieron quedó guardado.'; }
    else if (laVe) { estado = f.get('estado'); mensaje = 'Guardado.'; }
    else { estado = 'armando'; mensaje = 'Guardado. Todavía no la ve.'; }
    if (!['nueva', 'armando'].includes(estado) && (!receta.arranque || !receta.pasos.length)) {
      return mostrarError('Para mandársela, escribí cómo arranca y al menos un paso.');
    }
    if (!await accionar('receta', { id: idea.id, estado, receta }, boton)) return;
    pintar();
    avisar(mensaje);
  });

  const fp = document.getElementById('form-propuesta');
  if (fp) {
    let idNueva = null;
    fp.addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(fp);
      const boton = e.submitter;
      const cual = boton ? boton.value : 'guardar';
      const visible = cual === 'mandar' || (cual === 'guardar' && !!propuesta && propuesta.visible);
      const p = {
        titulo: f.get('titulo').trim(), tema: f.get('tema'), arranque: f.get('arranque').trim(),
        pasos: leerPasos(f.get('pasos')), dura: f.get('dura').trim(), visible
      };
      if (!p.titulo) return mostrarError('Ponele un título.');
      if (visible && (!p.arranque || !p.pasos.length)) return mostrarError('Para mandársela, escribí cómo arranca y al menos un paso.');
      idNueva = idNueva || nuevoId('p');
      p.id = propuesta ? propuesta.id : idNueva;
      if (!await accionar(propuesta ? 'editar_propuesta' : 'nueva_propuesta', p, boton)) return;
      ir('#equipo/' + p.id);
      const mensaje = cual === 'mandar' ? (v2 ? 'Listo. Ya le aparece en “Elegir”.' : 'Listo. Ya la ve.')
        : cual === 'sacar' ? 'Listo. Ya no la ve.'
        : visible ? 'Guardado.' : 'Guardada. Todavía no la ve.';
      setTimeout(() => avisar(mensaje), 60);
    });
  }
}

/* ---------------- resumen para los avisos ----------------
   /#avisos=<clave> junta en una sola página lo que espera respuesta, sin ningún botón.
   Es lo que lee Duet para avisarle al equipo. No guarda la clave en el navegador. */
async function pantallaAvisos(clave) {
  $barra.hidden = true;
  const mostrar = html => { $vista.innerHTML = `<div class="avisos">${html}</div>`; };
  mostrar('<p role="status">Cargando…</p>');
  let r;
  try { r = await consultar('leer', {}, clave); }
  catch (e) { return mostrar('<h1>No se pudo revisar</h1><p>La página no respondió o el link ya no sirve.</p>'); }

  const cuando = t => new Intl.DateTimeFormat('es-AR', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false,
    timeZone: 'America/Argentina/Cordoba'
  }).format(new Date(t));
  const nombre = x => { const t = tituloDe(x).replace(/\s+/g, ' ').trim(); return t.length > 90 ? t.slice(0, 88).trimEnd() + '…' : t; };

  const nuevas = r.ideas.filter(i => i.estado === 'nueva').map(i =>
    `<li><b>${PRIORIDADES[prioridadDe(i)].nombre}</b> · ${esc(cuando(i.creada))}<br>${esc(i.texto)}${i.link ? `<br>Video de referencia: ${esc(i.link)}` : ''}</li>`);
  const videos = [...r.ideas, ...r.propuestas.filter(p => p.visible && !r.ideas.some(i => i.propuesta === p.id))];
  const sinContestar = videos.flatMap(x => {
    const ids = esPropuesta(x) ? [x.id] : hilosDe(x);
    const hilo = (r.comentarios || []).filter(c => ids.includes(c.sobre));
    const desde = hilo.map(c => c.autor).lastIndexOf('equipo') + 1;
    return hilo.slice(desde).map(c => `<li><b>${esc(nombre(x))}</b> · ${esc(cuando(c.fecha))}<br>${esc(c.texto)}</li>`);
  });
  const elegidas = r.ideas.filter(i => i.estado === 'elegida').map(i => `<li>${esc(nombre(i))}</li>`);

  const bloque = (titulo, filas) => `<h2>${titulo} (${filas.length})</h2>` + (filas.length ? `<ul>${filas.join('')}</ul>` : '<p>Nada.</p>');
  mostrar(`
    <h1>Novedades de Marilina</h1>
    <p>Revisado el ${esc(cuando(Date.now()))}.</p>
    ${bloque('Ideas nuevas', nuevas)}
    ${bloque('Comentarios de Marilina sin contestar', sinContestar)}
    ${bloque('Videos que eligió para grabar', elegidas)}`);
}

/* ---------------- rutas ---------------- */
let rutaAnterior = null;
function pintar() {
  if (dictado) dictado.abort();
  sucio = false;
  const ruta = location.hash;
  let [seccion, id] = ruta.replace(/^#/, '').split('/');

  if (seccion.startsWith('avisos=')) return void pantallaAvisos(seccion.slice(7));
  if (seccion.startsWith('entrar=')) {
    const t = seccion.slice(7);
    if (t && t !== enlace) { enlace = t; caja.guardar(K_LINK, t); claveDeDatos = null; }
    seccion = 'ideas';
  }
  if (editando && !(seccion === 'idea' && id === editando)) editando = null;
  if (seccion && seccion !== 'ideas') recienMandada = null;

  const clave = claveActual();
  if (!clave) return esPanel() ? pantallaClave() : pantallaSinLink();
  if (clave !== claveDeDatos) return void cargar();

  switch (seccion) {
    case 'mis-ideas': pantallaMisIdeas(); break;
    case 'idea':      pantallaIdea(id); break;
    case 'propuesta': pantallaPropuesta(id); break;
    case 'elegir':    completa() ? pantallaElegir() : pantallaInicio(); break;
    case 'pedido':    completa() ? pantallaPedido() : pantallaInicio(); break;
    case 'instagram': pantallaInstagram(); break;
    case 'equipo':    pantallaEquipo(id); break;
    default:          pantallaInicio();
  }
  montarComentarios();

  if (rutaAnterior !== ruta) {
    window.scrollTo(0, 0);
    // en el celular la ficha queda debajo de la lista: la traemos a la vista
    const ficha = seccion === 'equipo' && id && window.innerWidth < 900 && $vista.querySelector('.ficha');
    if (ficha) ficha.scrollIntoView();
  }
  rutaAnterior = ruta;
}

/* Trae lo nuevo cada tanto, sin pisar lo que alguien esté escribiendo. */
function ocupado() {
  const a = document.activeElement;
  const escribiendo = a && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && !['radio', 'checkbox'].includes(a.type)));
  const comentario = [...$vista.querySelectorAll('.comentar textarea')].some(t => t.value.trim());
  return enVuelo || dictado || sucio || comentario || escribiendo;
}
async function refrescar() {
  if (document.hidden || ocupado() || location.hash.startsWith('#avisos=')) return;
  const clave = claveActual();
  if (!clave || clave !== claveDeDatos) return;
  const antes = JSON.stringify(datos);
  try { await pedir(); } catch (e) { return; }
  if (JSON.stringify(datos) !== antes && !ocupado()) pintar();
}

$vista.addEventListener('input', e => {
  if (esPanel() && !e.target.closest('.comentar') && !['radio', 'checkbox'].includes(e.target.type)) sucio = true;
});
window.addEventListener('hashchange', () => { $aviso.hidden = true; pintar(); });
document.addEventListener('visibilitychange', refrescar);
setInterval(refrescar, 25000);
pintar();
