// El euskera de la web, texto a texto: qué hay que traducir, qué está revisado y cómo se cambia. Solo recibe y devuelve datos.
//
// Lo que escribe el bar (platos, textos, páginas y fotos) lleva su euskera al lado, en su propio fichero (bilingue.mjs). Los textos
// fijos y los emails salen de tools/lib/idiomas/, y lo que el bar corrige o da por revisado va en euskera.json:
//   { textos: { 'fijo:comun.carta': { eu, de, revisado }, 'email:recordatorio.asunto': { ... } } }
import { conEuskera, enEs, huella, situacionDe } from './bilingue.mjs';
import { frase } from './borradores.mjs';
import { emailEnEuskera, firmaEnEuskera, idEmail, textosParaTraducir, validarTraduccion } from './emails.mjs';
import { ErrorDatos } from './errores.mjs';
import { CLAVES, textoFijo, variablesDe } from './idiomas.mjs';
import { DUDAS } from './idiomas/dudas.mjs';
import { exigirCampos, texto, textoLargo } from './validar.mjs';

export const GRUPOS = { fijos: 'Textos fijos', carta: 'Carta', fuera: 'Fuera de carta', nosotros: 'Sobre nosotros', paginas: 'Páginas', fotos: 'Fotos', emails: 'Emails' };

const SECCIONES_FIJAS = {
  fechas: 'Días y meses', comun: 'Menú, pie y botones', portada: 'Portada', carta: 'Página de la carta', alergenos: 'Alérgenos',
  filtro: 'Filtro de alérgenos', mesa: 'Código QR de la mesa', galeria: 'Galería', visor: 'Foto en grande', nosotros: 'Título de Sobre nosotros',
  reservar: 'Reservar', formularios: 'Mensajes de los formularios', grupos: 'Página de Grupos', celebraciones: 'Qué se celebra',
  agenda: 'Página de Agenda', bonos: 'Página de Bonos regalo', enlaces: 'Cancelar y darse de baja',
  enlaces_avisos: 'Cancelar y darse de baja: mensajes', contacto: 'Página de Contacto', aviso_legal: 'Aviso legal', cookies: 'Cookies', privacidad: 'Privacidad', no_encontrada: 'Página no encontrada',
  imprimir: 'Cartas para imprimir', emails: 'Botones y datos de los emails', buscadores: 'Títulos y descripciones para Google',
};

// ---------- Dónde está cada texto que escribe el bar ----------
// Cada función recorre una parte y llama a "v(campo, ficha)" en cada texto; devuelve la parte con lo que haya devuelto "v". Las
// fotos y los formatos se identifican por su castellano: el mismo texto en varios sitios se traduce una vez y vale en todos.
const foto = (v, campo) => v(campo, { id: `foto:${huella(enEs(campo))}`, grupo: 'fotos', seccion: 'Descripciones de las fotos', maximo: 140 });

const RECORRER = {
  carta: (carta, v) => ({
    ...carta,
    categorias: carta.categorias.map((c) => {
      const ficha = { grupo: 'carta', seccion: enEs(c.nombre) };
      return {
        ...c,
        nombre: v(c.nombre, { ...ficha, id: `categoria:${c.id}`, rotulo: 'Nombre de la sección', maximo: 80 }),
        imagen_alt: foto(v, c.imagen_alt),
        platos: c.platos.map((p) => ({
          ...p,
          nombre: v(p.nombre, { ...ficha, id: `plato:${p.id}.nombre`, rotulo: 'Plato', maximo: 80 }),
          descripcion: v(p.descripcion, { ...ficha, id: `plato:${p.id}.descripcion`, rotulo: `Descripción de ${enEs(p.nombre)}`, maximo: 200 }),
          formato: v(p.formato, { ...ficha, id: `formato:${huella(enEs(p.formato))}`, rotulo: 'Formato', maximo: 30 }),
        })),
      };
    }),
  }),
  // Las que siguen en pie. No están en ningún borrador: su euskera vale al guardar, como ellas.
  sugerencias: (sugerencias, v) => sugerencias.map((s) => {
    const ficha = { grupo: 'fuera', seccion: 'Fuera de carta' };
    return {
      ...s,
      nombre: v(s.nombre, { ...ficha, id: `sugerencia:${s.id}.nombre`, rotulo: 'Sugerencia', maximo: 80 }),
      descripcion: v(s.descripcion, { ...ficha, id: `sugerencia:${s.id}.descripcion`, rotulo: `Descripción de ${enEs(s.nombre)}`, maximo: 200 }),
    };
  }),
  galeria: (galeria, v) => {
    const describir = (f) => ({ ...f, descripcion: foto(v, f.descripcion) });
    return { ...galeria, fotos: galeria.fotos.map(describir), solo_secciones: galeria.solo_secciones.map(describir) };
  },
  textos: ({ presentacion, bloques, ...resto }, v) => ({
    ...resto,
    presentacion: v(presentacion, { id: 'nosotros:presentacion', grupo: 'nosotros', seccion: 'Presentación', maximo: 400 }),
    bloques: bloques.map((b, n) => {
      const campo = (nombre, rotulo, maximo) =>
        v(b[nombre], { id: `nosotros:bloque${n + 1}.${nombre}`, grupo: 'nosotros', seccion: `Bloque ${n + 1}`, rotulo, maximo });
      return {
        ...b, imagen_alt: foto(v, b.imagen_alt),
        antetitulo: campo('antetitulo', 'Antetítulo', 60), titulo: campo('titulo', 'Título', 80), texto: campo('texto', 'Texto', 400),
      };
    }),
  }),
  paginas: (paginas, v) => {
    const pagina = (clave, seccion) => (datos, prefijo, campos) => ({
      ...datos,
      ...Object.fromEntries(Object.entries(campos).map(([nombre, [rotulo, maximo, varias]]) =>
        [nombre, v(datos[nombre], { id: `pagina:${clave}.${prefijo}${nombre}`, grupo: 'paginas', seccion, rotulo, maximo, varias })])),
      ...('imagen_alt' in datos && { imagen_alt: foto(v, datos.imagen_alt) }),
    });
    const [grupos, agenda, bonos] = [pagina('grupos', 'Grupos y celebraciones'), pagina('agenda', 'Agenda y noticias'), pagina('bonos', 'Bonos regalo')];
    const cabecera = { titulo: ['Titular', 60], presentacion: ['Presentación', 400] };
    const condiciones = { condiciones: ['Condiciones', 1500, true] };
    const oferta = (que, maximo) => ({ nombre: [`${que}: nombre`, 60], incluye: [`${que}: qué incluye`, maximo, true] });
    return {
      grupos: {
        ...grupos(paginas.grupos, '', { ...cabecera, ...condiciones }),
        menus: paginas.grupos.menus.map((m) => grupos(m, `${m.id}.`, { ...oferta('Menú', 800), nota: ['Menú: nota', 140] })),
      },
      agenda: {
        ...agenda(paginas.agenda, '', cabecera),
        entradas: paginas.agenda.entradas.map((e) => agenda(e, `${e.id}.`, { titulo: ['Entrada: título', 80], texto: ['Entrada: texto', 1000, true] })),
      },
      bonos: {
        ...bonos(paginas.bonos, '', { ...cabecera, como: ['Cómo conseguirlo', 800, true], ...condiciones }),
        bonos: paginas.bonos.bonos.map((b) => bonos(b, `${b.id}.`, oferta('Bono', 400))),
      },
    };
  },
};
const PARTES = Object.keys(RECORRER);

// ---------- La lista ----------
// "partes" es { carta, galeria, textos, paginas, euskera } y, si se quiere, { sugerencias }; "emails", lo que ha cambiado el gerente en los emails en castellano, y
// "ajustes", los publicados. Cada texto: { id, grupo, seccion, rotulo, es, eu, revisado, cambiado, maximo, varias, guardado }.
function listar(partes, { emails, ajustes }) {
  const corregido = partes.euskera.textos;
  const fijos = CLAVES.map((clave) => {
    const id = `fijo:${clave}`;
    const es = textoFijo('es', clave);
    return {
      id, grupo: 'fijos', seccion: SECCIONES_FIJAS[clave.split('.')[0]], maximo: Math.max(80, es.length * 2),
      guardado: corregido[id], ...situacionDe({ es, eu: textoFijo('eu', clave), de: huella(es), ...corregido[id] }),
    };
  });
  const deEmails = textosParaTraducir(emails, ajustes).map(({ clave, campo, es, eu, de, ...ficha }) => {
    const id = idEmail(clave, campo);
    return { id, grupo: 'emails', varias: campo === 'texto', ...ficha, guardado: corregido[id], ...situacionDe({ es, eu, de, ...corregido[id] }) };
  });

  const delBar = new Map();
  for (const parte of PARTES.filter((p) => partes[p])) {
    RECORRER[parte](partes[parte], (campo, ficha) => {
      const situacion = situacionDe(campo);
      const previo = delBar.get(ficha.id);
      if (situacion.es && !previo) delBar.set(ficha.id, { ...ficha, guardado: conEuskera('', campo?.eu ? campo : {}), ...situacion });
      // El mismo texto en otro sitio: basta que en uno falte por revisar.
      else if (previo) Object.assign(previo, { eu: previo.eu || situacion.eu, revisado: previo.revisado && situacion.revisado, cambiado: previo.cambiado || situacion.cambiado });
      return campo;
    });
  }
  const todos = [...fijos, ...delBar.values(), ...deEmails];
  return Object.keys(GRUPOS).flatMap((grupo) => todos.filter((t) => t.grupo === grupo));
}

const paraElPanel = ({ id, grupo, seccion, rotulo = '', es, eu, revisado, cambiado, maximo, varias = false }) => ({
  id, grupo, seccion, rotulo, es, eu, de: huella(es), revisado, cambiado, maximo, varias,
  duda: revisado ? '' : DUDAS[id.startsWith('fijo:') ? id : es] ?? '',
});
export const verTraducciones = (partes, contexto) => listar(partes, contexto).map(paraElPanel);

export const contarPendientes = (partes, contexto) => listar(partes, contexto).filter((t) => !t.revisado).length;

// ---------- Diferencias con lo publicado ----------
// Cada texto en euskera cuenta como un cambio, esté en cuantos sitios esté. Uno que solo ha dejado de coincidir con su castellano no
// cuenta: ese cambio ya lo cuenta el plato, el texto o la foto.
function distintas(antes, ahora, contexto) {
  const previos = new Map(listar(antes, contexto).map((t) => [t.id, t]));
  const igual = (a, b) => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
  return listar(ahora, contexto).filter((t) => {
    const previo = previos.get(t.id);
    return previo ? !igual(previo.guardado, t.guardado) : Boolean(t.eu) && !t.cambiado;
  });
}
export const contarTraducciones = (borradores, publicadas, contexto) => distintas(publicadas, borradores, contexto).length;

// Si una parte sola tiene otro euskera que lo publicado: entonces su borrador hace falta, aunque el castellano sea el mismo.
export function otroEuskera(parte, borrador, publicada) {
  const deParte = (datos) => {
    const textos = [];
    RECORRER[parte](datos, (campo, { id }) => {
      if (campo?.eu) textos.push([id, conEuskera('', campo)]);
      return campo;
    });
    return JSON.stringify(textos);
  };
  return deParte(borrador) !== deParte(publicada);
}

export const resumirEuskera = (borrador, publicado) => {
  const ids = Object.keys({ ...borrador.textos, ...publicado.textos })
    .filter((id) => JSON.stringify(borrador.textos?.[id]) !== JSON.stringify(publicado.textos[id]));
  return [frase('Cambiaría', ids.map((id) => borrador.textos?.[id]?.eu ?? id.replace(/^\w+:/, '')), { uno: 'un texto en euskera', varios: 'textos en euskera' })];
};

// Para comprobar euskera.json, que también se puede editar a mano.
export function validarEuskera({ textos }) {
  if (textos === null || typeof textos !== 'object' || Array.isArray(textos)) throw new Error('web/data/euskera.json no está bien escrito.');
  return { textos };
}

// ---------- Cambiar ----------
function validarEu(ficha, valor) {
  const reglas = { campo: 'eu', etiqueta: 'Euskera', maximo: ficha.maximo };
  if (ficha.grupo === 'emails') {
    const [clave, campo] = ficha.id.replace('email:', '').split('.');
    return texto(valor, { ...reglas, maximo: Infinity }) && validarTraduccion(clave, campo, valor);
  }
  const eu = (ficha.varias ? textoLargo : texto)(valor, reglas);
  if (ficha.grupo !== 'fijos' || !eu) return eu;
  const [suyas, suyasEu] = [variablesDe(ficha.es), variablesDe(eu)];
  if (JSON.stringify(suyas) !== JSON.stringify(suyasEu) || /[{}]/.test(eu.replace(/\{[a-z_]+\}/g, ''))) {
    throw new ErrorDatos(
      suyas.length ? `Tiene que llevar los mismos datos entre llaves que el castellano: ${suyas.map((v) => `{${v}}`).join(', ')}.` : 'Este texto no lleva datos entre llaves.',
      { campo: 'eu' },
    );
  }
  return eu;
}

// Cómo queda guardado. "de" es la huella del castellano que tenía delante quien lo cambia: si ya es otro, no se da nada por bueno.
function nuevoEstado(ficha, cambio) {
  exigirCampos(cambio, ['eu', 'revisado', 'de']);
  if (cambio.revisado !== undefined && typeof cambio.revisado !== 'boolean') throw new ErrorDatos('Revisado: tiene que ser sí o no.');
  if (cambio.de !== huella(ficha.es)) {
    throw new ErrorDatos('El castellano de este texto ha cambiado mientras lo revisabas. Mira cómo ha quedado y vuelve a intentarlo.', { estado: 409 });
  }
  const eu = cambio.eu === undefined ? ficha.eu : validarEu(ficha, cambio.eu);
  const revisado = cambio.revisado ?? ficha.revisado;
  if (cambio.revisado && !eu) throw new ErrorDatos('Escribe el euskera antes de marcarlo como revisado.', { campo: 'eu' });
  // Quitar la marca o dejarlo igual no lo pone al día con un castellano que ha cambiado: sigue diciendo "El castellano ha cambiado".
  const alDia = eu !== ficha.eu || cambio.revisado === true || !ficha.cambiado;
  return { eu, revisado: Boolean(revisado && eu), de: alDia ? huella(ficha.es) : ficha.guardado?.de };
}

// Lo que el diccionario ya dice no hace falta guardarlo.
function enEuskeraJson(textos, ficha, { eu, revisado, de }, { ajustes }) {
  const { [ficha.id]: _, ...resto } = textos;
  const original = originalDe(ficha.id, ajustes);
  const texto = eu || original; // Vaciarlo es volver al borrador original.
  const nuevo = conEuskera('', { eu: texto, revisado: eu ? revisado : undefined, de });
  const { es: __, ...guardado } = nuevo;
  return texto === original && !guardado.revisado ? resto : { ...resto, [ficha.id]: guardado };
}
function originalDe(id, ajustes) {
  if (id.startsWith('fijo:')) return textoFijo('eu', id.slice(5));
  const [clave, campo] = id.slice(6).split('.');
  return clave === 'firma' ? firmaEnEuskera({}, ajustes) : emailEnEuskera({}, clave, ajustes)[campo];
}

// "cambios" es { id: { eu, revisado, de } }; eu y revisado, solo si cambian. Valen todos o ninguno. Devuelve solo las partes que
// cambian: { carta, euskera... }.
export function traducir(partes, contexto, cambios) {
  if (cambios === null || typeof cambios !== 'object' || Array.isArray(cambios) || !Object.keys(cambios).length) {
    throw new ErrorDatos('Los datos enviados no tienen el formato esperado.');
  }
  const fichas = new Map(listar(partes, contexto).map((t) => [t.id, t]));
  const nuevos = new Map(Object.entries(cambios).map(([id, cambio]) => {
    const ficha = fichas.get(id);
    if (!ficha) throw new ErrorDatos('Ese texto ya no está. Recarga el panel.', { estado: 404 });
    return [id, nuevoEstado(ficha, cambio)];
  }));

  const resultado = {};
  for (const parte of PARTES.filter((p) => partes[p])) {
    let tocada = false;
    const nueva = RECORRER[parte](partes[parte], (campo, { id }) => {
      if (!nuevos.has(id)) return campo;
      tocada = true;
      const { eu, revisado, de } = nuevos.get(id);
      return conEuskera(enEs(campo), { eu, revisado, de });
    });
    if (tocada) resultado[parte] = nueva;
  }
  const deEuskera = [...nuevos].filter(([id]) => /^(fijo|email):/.test(id));
  if (deEuskera.length) {
    resultado.euskera = { textos: deEuskera.reduce((textos, [id, estado]) => enEuskeraJson(textos, fichas.get(id), estado, contexto), partes.euskera.textos) };
  }
  return resultado;
}
