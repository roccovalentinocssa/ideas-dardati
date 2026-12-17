/* Ideas para videos · Farmacia Dardati
   Sin dependencias. Los datos viven en Supabase (dirección y llave pública en config.js).
   Qué puede ver y hacer cada persona lo decide la base de datos según su clave
   (ver supabase.sql): con la de Marilina nunca salen los borradores del equipo. */

const K_LINK = 'dardati-link';
const K_EQUIPO = 'dardati-equipo';
const K_BORRADOR = 'dardati-ideas-borrador';

const caja = {
  leer(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  borrar(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

let enlace = caja.leer(K_LINK);
let equipo = caja.leer(K_EQUIPO);

let datos = null;        // lo último que devolvió el servidor
let claveDeDatos = null; // con qué clave se pidió
let turno = 0;
let enVuelo = 0;
let sucio = false;       // hay algo escrito sin guardar en la pantalla

const esPanel = () => location.hash.startsWith('#equipo');
const claveActual = () => (esPanel() ? equipo : (enlace || equipo));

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
  const r = await res.json();
  if (mio === turno) { datos = r; claveDeDatos = clave; }
  return r;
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
    try { return { texto: '', link: '', ...JSON.parse(caja.leer(K_BORRADOR) || '{}') }; }
    catch (e) { return { texto: '', link: '' }; }
  },
  guardar(v) { caja.guardar(K_BORRADOR, JSON.stringify(v)); }
};

const ESTADOS = {
  nueva:     { grupo: 'Nos llegaron',           equipo: 'Nueva',             paso: 0 },
  armando:   { grupo: 'Te las estamos armando', equipo: 'Armándola',         paso: 1 },
  lista:     { grupo: 'Listas para grabar',     equipo: 'Lista para grabar', paso: 2 },
  grabada:   { grupo: 'Ya grabadas',            equipo: 'Grabada',           paso: 3 },
  publicada: { grupo: 'Publicadas',             equipo: 'Publicada',         paso: 4 }
};
const ORDEN_GRUPOS = ['lista', 'armando', 'nueva', 'grabada', 'publicada'];
const CAMINO = ['La recibimos', 'La armamos', 'La grabás', 'Se publica'];
const TEMAS = ['Verano', 'Humor', 'Para que comenten', 'La farmacia por dentro', 'Producto', 'Mito o verdad'];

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
  chispa:   '<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 17v4"/><path d="M17 19h4"/>'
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
function pintarBarra(activa, saltar) {
  const listas = datos.ideas.filter(i => i.estado === 'lista').length;
  const tab = (ruta, clave, ic, texto, extra = '') =>
    `<a href="${ruta}" ${activa === clave ? 'aria-current="page"' : ''}>${icono(ic)}<span>${texto}</span>${extra}</a>`;
  $barra.innerHTML =
    tab('#ideas', 'ideas', 'foco', 'Ideas') +
    tab('#mis-ideas', 'mis', 'listado', 'Mis ideas',
      listas ? `<b class="globito${saltar ? ' salta' : ''}" aria-label="${listas} listas para grabar">${listas}</b>` : '') +
    tab('#instagram', 'instagram', 'persona', 'Mi Instagram');
  $barra.hidden = false;
}

/* ---------------- pantalla: Ideas ---------------- */
function pantallaInicio() {
  const b = borrador.leer();
  const disponibles = datos.propuestas.filter(p =>
    p.visible && !datos.descartadas.includes(p.id) && !datos.ideas.some(i => i.propuesta === p.id));

  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo">
      <div class="marca"><img src="perfil.jpg" alt=""><span>Farmacia Dardati</span></div>
      <h1>Hola, Marilina</h1>
      <p>Contanos qué querés grabar y nosotros te lo convertimos en un video.</p>
      ${FIRMA}
    </header>

    <form class="anotar" id="form-idea" novalidate>
      <label class="titulo" for="idea-texto">¿Qué se te ocurrió?</label>
      <textarea class="campo" id="idea-texto" placeholder="Por ejemplo: algo que te preguntaron hoy en el mostrador.">${esc(b.texto)}</textarea>
      <div class="link-campo" id="caja-link" ${b.link ? '' : 'hidden'}>
        <input class="campo" id="idea-link" type="url" inputmode="url" placeholder="Pegá acá el link del video" aria-label="Link del video que viste" value="${esc(b.link)}">
      </div>
      <button type="button" class="agregar-link" id="ver-link" ${b.link ? 'hidden' : ''}>${icono('link')}Vi un video parecido</button>
      <p class="error" id="idea-error" role="alert" hidden></p>
      <div class="fila">
        <button type="button" class="boton segundo" id="dictar" hidden>${icono('micro')}<span>Hablar</span></button>
        <button type="submit" class="boton principal" id="mandar">Mandar idea</button>
      </div>
    </form>

    <section class="seccion">
      <h2>Ideas para grabar</h2>
      <p class="bajada">Te las pensamos nosotros. Tocá una y te mostramos cómo se hace.</p>
      ${disponibles.length ? `<ul class="lista">${disponibles.map(p => `
        <li><a class="item" href="#propuesta/${esc(p.id)}">
          <span class="cuerpo">
            <span class="nombre">${esc(p.titulo)}</span>
            <span class="dato">${esc([p.tema, p.dura].filter(Boolean).join(' · '))}</span>
          </span>${icono('flecha')}
        </a></li>`).join('')}</ul>`
      : `<div class="vacio" style="margin:16px 0 0"><h2>Por ahora no hay ninguna</h2><p style="margin-bottom:0">Cuando te preparemos ideas, aparecen acá.</p></div>`}
    </section>
  </div>`;
  pintarBarra('ideas');

  const texto = document.getElementById('idea-texto');
  const link = document.getElementById('idea-link');
  const error = document.getElementById('idea-error');
  const recordar = () => borrador.guardar({ texto: texto.value, link: link.value });
  texto.addEventListener('input', () => { recordar(); error.hidden = true; });
  link.addEventListener('input', () => { recordar(); error.hidden = true; });

  document.getElementById('ver-link').onclick = e => {
    e.currentTarget.hidden = true;
    document.getElementById('caja-link').hidden = false;
    link.focus();
  };

  const pararDictado = prepararDictado(document.getElementById('dictar'), texto, error, recordar);
  let idPendiente = null; // si falla y reintenta, no se duplica

  document.getElementById('form-idea').addEventListener('submit', async e => {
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
    const ok = await accionar('crear_idea', { id: idPendiente, texto: t, link: url }, document.getElementById('mandar'));
    if (!ok) return;
    borrador.guardar({ texto: '', link: '' });
    pintar();
    avisar('Listo, ya nos llegó tu idea.', { texto: 'Verla', hacer: () => ir('#mis-ideas') });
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
        error.textContent = 'No pudimos usar el micrófono. Dale permiso en el navegador, o escribila.';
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

/* ---------------- pantalla: Mis ideas ---------------- */
function pantallaMisIdeas() {
  const grupos = ORDEN_GRUPOS.map(estado => {
    const ideas = datos.ideas.filter(i => i.estado === estado);
    if (!ideas.length) return '';
    const clase = estado === 'lista' ? ' destacado' : estado === 'armando' ? ' espera' : '';
    return `<section class="grupo${clase}">
      <h2>${ESTADOS[estado].grupo} <b>${ideas.length}</b></h2>
      <ul class="lista">${ideas.map(i => `
        <li><a class="item" href="#idea/${esc(i.id)}">
          <span class="cuerpo">
            <span class="nombre">${esc(i.titulo || i.texto)}</span>
            <span class="dato">${i.origen === 'propuesta' ? 'La elegiste el' : 'La anotaste el'} ${fecha(i.creada)}</span>
          </span>${icono('flecha')}
        </a></li>`).join('')}</ul>
    </section>`;
  }).join('');

  $vista.innerHTML = `
  <div class="pantalla">
    <header class="techo bajo">
      <h1>Mis ideas</h1>
      <p>Acá ves en qué está cada una.</p>
    </header>
    ${grupos || `<div class="vacio">
      <h2>Todavía no hay ninguna</h2>
      <p>La primera puede ser algo que te pregunten siempre en el mostrador.</p>
      <a class="boton principal" href="#ideas">Anotar una idea</a>
    </div>`}
  </div>`;
  pintarBarra('mis');
}

/* ---------------- la receta (propuesta o idea) ---------------- */
function htmlReceta(r) {
  return `<article class="receta">
    <h2>Arrancá diciendo</h2>
    <p class="frase">${esc(r.arranque)}</p>
    <hr class="corte">
    <h2>Cómo se graba</h2>
    <ol class="pasos">${(r.pasos || []).map(p => `<li><span>${esc(p)}</span></li>`).join('')}</ol>
    ${r.dura ? `<hr class="corte"><p class="dura">${icono('reloj')}Dura unos ${esc(r.dura)}</p>` : ''}
    ${r.posteo ? `<hr class="corte"><h2>Para escribir cuando lo subas</h2><p class="posteo">${esc(r.posteo)}</p>` : ''}
  </article>`;
}

const volver = (ruta, texto) => `<div class="arriba"><a class="volver" href="${ruta}">${icono('atras')}${texto}</a></div>`;

function pantallaPropuesta(id) {
  const p = datos.propuestas.find(x => x.id === id && x.visible);
  if (!p) return ir('#ideas');
  $vista.innerHTML = `
  <div class="pantalla">
    ${volver('#ideas', 'Ideas')}
    <div class="detalle">
      <h1>${esc(p.titulo)}</h1>
      ${p.tema ? `<p class="origen">${esc(p.tema)}</p>` : ''}
      ${htmlReceta(p)}
      <div class="acciones">
        <button class="boton principal ancho" id="quiero">La quiero grabar</button>
        <button class="texto-boton" id="no">No es para mí</button>
      </div>
    </div>
  </div>`;
  pintarBarra('ideas');

  document.getElementById('quiero').onclick = async e => {
    const ok = await accionar('elegir', { id: nuevoId('i'), propuesta: p.id }, e.currentTarget);
    if (!ok) return;
    ir('#mis-ideas');
    setTimeout(() => { pintarBarra('mis', true); avisar('Te la guardamos en “Listas para grabar”.'); }, 60);
  };
  document.getElementById('no').onclick = async e => {
    const ok = await accionar('descartar', { id: p.id }, e.currentTarget);
    if (!ok) return;
    ir('#ideas');
    setTimeout(() => avisar('La sacamos de la lista.', {
      texto: 'Deshacer',
      hacer: async () => { if (await accionar('restaurar', { id: p.id })) pintar(); }
    }), 60);
  };
}

function pantallaIdea(id) {
  const i = datos.ideas.find(x => x.id === id);
  if (!i) return ir('#mis-ideas');
  const paso = ESTADOS[i.estado].paso;
  const camino = CAMINO.map((nombre, n) => {
    let clase = '';
    if (n < Math.max(paso, 1)) clase = 'hecho';
    else if (n === Math.max(paso, 1)) clase = 'ahora';
    return `<li class="${clase}" ${clase === 'ahora' ? 'aria-current="step"' : ''}>${nombre}</li>`;
  }).join('');

  let cuerpo;
  if (i.receta && i.estado !== 'nueva' && i.estado !== 'armando') cuerpo = htmlReceta(i.receta);
  else if (i.estado === 'armando') cuerpo = `<div class="pendiente"><b>Te la estamos armando</b>Cuando esté lista, vas a ver acá qué decir y cómo grabarla.</div>`;
  else cuerpo = `<div class="pendiente"><b>Ya nos llegó</b>La leemos y te la devolvemos con qué decir y cómo grabarla.</div>`;

  let accion = '';
  if (i.estado === 'lista') accion = `<button class="boton principal ancho" data-pasar="grabada">Ya la grabé</button>`;
  else if (i.estado === 'grabada') accion = `<button class="texto-boton" data-pasar="lista">Todavía no la grabé</button>`;

  $vista.innerHTML = `
  <div class="pantalla">
    ${volver('#mis-ideas', 'Mis ideas')}
    <div class="detalle">
      <h1 class="${(i.titulo || i.texto).length > 70 ? 'larga' : ''}">${esc(i.titulo || i.texto)}</h1>
      ${i.link ? `<p class="origen"><a href="${esc(i.link)}" target="_blank" rel="noopener">Ver el video que nos pasaste</a></p>` : ''}
      <ol class="camino">${camino}</ol>
      ${cuerpo}
      <div class="acciones" id="acciones">
        ${accion}
        <button class="texto-boton" id="borrar">Borrar esta idea</button>
      </div>
    </div>
  </div>`;
  pintarBarra('mis');

  document.querySelectorAll('[data-pasar]').forEach(b => b.onclick = async () => {
    const estado = b.dataset.pasar;
    if (!await accionar('estado', { id: i.id, estado }, b)) return;
    pintar();
    if (estado === 'grabada') avisar('¡Buenísimo! Mandanos el video y lo editamos.');
  });
  document.getElementById('borrar').onclick = () => {
    sucio = true; // que el refresco automático no cierre la pregunta
    document.getElementById('acciones').innerHTML = `
      <div class="confirmar">
        <p>¿Seguro que la querés borrar?</p>
        <div class="fila">
          <button class="boton segundo" id="no-borrar">No, dejarla</button>
          <button class="boton borrar" id="si-borrar">Sí, borrar</button>
        </div>
      </div>`;
    document.getElementById('no-borrar').onclick = pintar;
    document.getElementById('si-borrar').onclick = async e => {
      if (await accionar('borrar_idea', { id: i.id }, e.currentTarget)) ir('#mis-ideas');
    };
  };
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
        <li>${icono('chispa')}Qué te conviene grabar después</li>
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

function fichaIdea(i) {
  const r = i.receta || { arranque: '', pasos: [], dura: '', posteo: '' };
  const laVe = !['nueva', 'armando'].includes(i.estado);
  return `<div class="ficha">
    <h2>${i.origen === 'propuesta' ? 'Eligió esta idea nuestra' : 'Lo que anotó Marilina'}</h2>
    <p class="dicho">${esc(i.texto)}</p>
    ${i.link ? `<p>Video de referencia: <a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.link)}</a></p>` : ''}
    <p class="aviso-ve ${laVe ? 'si' : 'no'}">${laVe
      ? 'Esto ya lo está viendo. Lo que cambies le aparece.'
      : 'Lo que escribas acá no lo ve hasta que se lo mandes.'}</p>
    <form id="form-receta" novalidate>
      ${laVe ? `<label>En qué está
        <select class="campo" name="estado">
          ${['lista', 'grabada', 'publicada'].map(e => `<option value="${e}" ${e === i.estado ? 'selected' : ''}>${ESTADOS[e].equipo}</option>`).join('')}
        </select>
      </label>` : ''}
      <label>Arrancá diciendo <small>La primera frase del video, tal cual la diría Marilina.</small>
        <textarea class="campo" name="arranque">${esc(r.arranque)}</textarea>
      </label>
      <label>Cómo se graba <small>Un paso por renglón. Tres alcanzan.</small>
        <textarea class="campo alto" name="pasos">${esc((r.pasos || []).join('\n'))}</textarea>
      </label>
      <label>Cuánto dura <small>Por ejemplo: 30 segundos</small>
        <input class="campo" name="dura" value="${esc(r.dura)}">
      </label>
      <label>Texto para cuando suba el video <small>Opcional</small>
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
  </div>`;
}

function fichaPropuesta(p) {
  const nueva = !p;
  p = p || { titulo: '', tema: TEMAS[0], arranque: '', pasos: [], dura: '', visible: false };
  const temas = TEMAS.includes(p.tema) || !p.tema ? TEMAS : [p.tema, ...TEMAS];
  return `<div class="ficha">
    <h2>${nueva ? 'Nueva idea nuestra' : 'Idea nuestra'}</h2>
    <p class="aviso-ve ${p.visible ? 'si' : 'no'}">${p.visible
      ? 'Esta ya la está viendo. Lo que cambies le aparece.'
      : 'Esta la ven solo ustedes hasta que se la manden.'}</p>
    <form id="form-propuesta" novalidate>
      <label>Título <input class="campo" name="titulo" value="${esc(p.titulo)}" placeholder="Cómo guardar los remedios en verano"></label>
      <label>Tema
        <select class="campo" name="tema">
          ${temas.map(t => `<option ${t === p.tema ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select>
      </label>
      <label>Arrancá diciendo <small>La primera frase del video.</small>
        <textarea class="campo" name="arranque">${esc(p.arranque)}</textarea>
      </label>
      <label>Cómo se graba <small>Un paso por renglón. Tres alcanzan.</small>
        <textarea class="campo alto" name="pasos">${esc((p.pasos || []).join('\n'))}</textarea>
      </label>
      <label>Cuánto dura <input class="campo" name="dura" value="${esc(p.dura)}" placeholder="30 segundos"></label>
      <p class="error" id="ficha-error" role="alert" hidden></p>
      <div class="botones">
        ${p.visible
          ? `<button class="boton principal" value="guardar">Guardar cambios</button>
             <button class="boton segundo" value="sacar">Sacársela</button>`
          : `<button class="boton principal" value="mandar">Mandársela a Marilina</button>
             <button class="boton segundo" value="guardar">Guardar sin mostrársela</button>`}
      </div>
    </form>
    ${nueva ? '' : `<div class="acciones" id="acciones"><button class="texto-boton peligro" id="borrar-propuesta">Borrar esta idea</button></div>`}
  </div>`;
}

function pantallaEquipo(seleccion) {
  $barra.hidden = true;
  if (datos.rol !== 'equipo') { equipo = ''; caja.borrar(K_EQUIPO); return pantallaClave(); }

  const idea = datos.ideas.find(i => i.id === seleccion) || null;
  const propuesta = datos.propuestas.find(p => p.id === seleccion) || null;
  const orden = ['nueva', 'armando', 'lista', 'grabada', 'publicada'];
  const ideas = [...datos.ideas].sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado));
  const guardadas = datos.propuestas.filter(p => !p.visible);
  const mandadas = datos.propuestas.filter(p => p.visible);
  const claseEstado = e => e === 'lista' ? 'lista-estado' : e;
  const actual = id => (id === seleccion ? 'aria-current="true"' : '');
  const fila = (id, nombre, etiqueta, clase) => `
    <li><a class="item" href="#equipo/${esc(id)}" ${actual(id)}>
      <span class="cuerpo">
        <span class="nombre">${esc(nombre)}</span>
        <span class="etiqueta ${clase}">${esc(etiqueta)}</span>
      </span>${icono('flecha')}
    </a></li>`;

  $vista.innerHTML = `
  <div class="equipo">
    <header>
      <h1>Panel del equipo</h1>
      <div class="arriba-botones">
        <a class="boton segundo" href="#ideas">Ver como Marilina</a>
        <button class="boton segundo" id="salir">Salir</button>
      </div>
    </header>
    <div class="columnas">
      <div>
        <h3 class="sub">Lo que cargó Marilina</h3>
        ${ideas.length
          ? `<ul class="lista">${ideas.map(i => fila(i.id, i.titulo || i.texto, ESTADOS[i.estado].equipo, claseEstado(i.estado))).join('')}</ul>`
          : `<p class="nada">Todavía no anotó ninguna.</p>`}
        <h3 class="sub">Nuestras, sin mostrar</h3>
        ${guardadas.length
          ? `<ul class="lista">${guardadas.map(p => fila(p.id, p.titulo, 'Solo la ven ustedes', 'armando')).join('')}</ul>`
          : `<p class="nada">No hay ninguna guardada.</p>`}
        <h3 class="sub">Nuestras, ya mandadas</h3>
        ${mandadas.length
          ? `<ul class="lista">${mandadas.map(p => {
              const no = datos.descartadas.includes(p.id);
              const eligio = datos.ideas.some(i => i.propuesta === p.id);
              return fila(p.id, p.titulo, no ? 'Dijo que no es para Marilina' : eligio ? 'La eligió' : 'La está viendo', no ? '' : 'lista-estado');
            }).join('')}</ul>`
          : `<p class="nada">Todavía no le mandaron ninguna.</p>`}
        <div class="acciones"><a class="boton segundo ancho" href="#equipo/nueva">Nueva idea nuestra</a></div>
      </div>
      ${idea ? fichaIdea(idea) : fichaPropuesta(propuesta)}
    </div>
  </div>`;

  document.getElementById('salir').onclick = () => {
    equipo = ''; caja.borrar(K_EQUIPO); datos = null; claveDeDatos = null; pintar();
  };

  const fr = document.getElementById('form-receta');
  if (fr) fr.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(fr);
    const receta = {
      arranque: f.get('arranque').trim(), pasos: leerPasos(f.get('pasos')),
      dura: f.get('dura').trim(), posteo: f.get('posteo').trim()
    };
    const laVe = !['nueva', 'armando'].includes(idea.estado);
    const boton = e.submitter;
    const cual = boton ? boton.value : 'guardar';
    let estado, mensaje;
    if (cual === 'mandar') { estado = 'lista'; mensaje = 'Listo. Ya le aparece en “Listas para grabar”.'; }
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
      const mensaje = cual === 'mandar' ? 'Listo. Ya le aparece en “Ideas para grabar”.'
        : cual === 'sacar' ? 'Listo. Ya no la ve.'
        : visible ? 'Guardado.' : 'Guardada. Todavía no la ve.';
      setTimeout(() => avisar(mensaje), 60);
    });
  }

  const borrar = document.getElementById('borrar-propuesta');
  if (borrar) borrar.onclick = () => {
    sucio = true;
    document.getElementById('acciones').innerHTML = `
      <div class="confirmar">
        <p>¿Seguro que la quieren borrar? No se puede deshacer.</p>
        <div class="fila">
          <button class="boton segundo" id="no-borrar">No, dejarla</button>
          <button class="boton borrar" id="si-borrar">Sí, borrar</button>
        </div>
      </div>`;
    document.getElementById('no-borrar').onclick = pintar;
    document.getElementById('si-borrar').onclick = async e => {
      if (!await accionar('borrar_propuesta', { id: propuesta.id }, e.currentTarget)) return;
      ir('#equipo');
      setTimeout(() => avisar('Borrada.'), 60);
    };
  };
}

/* ---------------- rutas ---------------- */
let rutaAnterior = null;
function pintar() {
  if (dictado) dictado.abort();
  sucio = false;
  let [seccion, id] = location.hash.replace(/^#/, '').split('/');

  if (seccion.startsWith('entrar=')) {
    const t = seccion.slice(7);
    if (t && t !== enlace) { enlace = t; caja.guardar(K_LINK, t); claveDeDatos = null; }
    seccion = 'ideas';
  }

  const clave = claveActual();
  if (!clave) return esPanel() ? pantallaClave() : pantallaSinLink();
  if (clave !== claveDeDatos) return void cargar();

  switch (seccion) {
    case 'mis-ideas': pantallaMisIdeas(); break;
    case 'idea':      pantallaIdea(id); break;
    case 'propuesta': pantallaPropuesta(id); break;
    case 'instagram': pantallaInstagram(); break;
    case 'equipo':    pantallaEquipo(id); break;
    default:          pantallaInicio();
  }
  if (rutaAnterior !== location.hash) window.scrollTo(0, 0);
  rutaAnterior = location.hash;
}

/* Trae lo nuevo cada tanto, sin pisar lo que alguien esté escribiendo. */
function ocupado() {
  const a = document.activeElement;
  return enVuelo || dictado || sucio || (a && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName));
}
async function refrescar() {
  if (document.hidden || ocupado()) return;
  const clave = claveActual();
  if (!clave || clave !== claveDeDatos) return;
  const antes = JSON.stringify(datos);
  try { await pedir(); } catch (e) { return; }
  if (JSON.stringify(datos) !== antes && !ocupado()) pintar();
}

$vista.addEventListener('input', () => { if (esPanel()) sucio = true; });
window.addEventListener('hashchange', () => { $aviso.hidden = true; pintar(); });
document.addEventListener('visibilitychange', refrescar);
setInterval(refrescar, 25000);
pintar();
