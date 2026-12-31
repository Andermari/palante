// Los emails al cliente en euskera: es un BORRADOR sin revisar, como eu.mjs. Los originales en castellano están en emails.mjs.
// Lo que corrige el bar en la pestaña Idiomas va en web/data/traducciones.json, por encima. Los avisos al bar van solo en castellano.
const emails = {
  peticion_recibida: {
    asunto: () => 'Zure erreserba-eskaera jaso dugu',
    texto: (bar) => `Kaixo, {nombre}:

Zure eskaera jaso dugu, ${bar} tabernan mahaia hartzeko:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Oraindik ez da erreserba bat: aztertzen dugunean jakinaraziko dizugu.

Eskerrik asko gurekin gogoratzeagatik.`,
  },
  lista_espera: {
    asunto: (bar) => `Itxaron-zerrendan zaude: ${bar}`,
    texto: (bar) => `Kaixo, {nombre}:

${bar} tabernako itxaron-zerrendan zaude:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Une honetan otordu hori beteta dago; beraz, oraindik ez duzu erreserbarik. Lekua geratzen bada, abisatuko dizugu.

Jada interesatzen ez bazaizu, atera zerrendatik hemen: {enlace_cancelar}

Eskerrik asko gurekin gogoratzeagatik.`,
  },
  reserva_confirmada: {
    asunto: (bar) => `Zure erreserba baieztatuta dago: ${bar}`,
    texto: (bar) => `Kaixo, {nombre}:

${bar} tabernan egindako erreserba baieztatuta dago:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Ahaztu ez dakizun, gorde mugikorrean: {enlace_calendario}

Ezin baduzu etorri, utzi bertan behera hemen, 24 ordu lehenagora arte: {enlace_cancelar}

Gutxiago falta bada, deitu. Zure zain izango gara.`,
  },
  reserva_rechazada: {
    asunto: () => 'Ezin dugu zure erreserba baieztatu',
    texto: (bar) => `Kaixo, {nombre}:

Sentitzen dugu, baina ezin dugu ${bar} tabernan eskatutako erreserba baieztatu:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Beste egun edo ordu bat ondo badatorkizu, egin beste eskaera bat webean, edo deitu.

Eskerrik asko gurekin gogoratzeagatik.`,
  },
  reserva_cancelada: {
    asunto: () => 'Zure erreserba bertan behera utzi dugu',
    texto: (bar) => `Kaixo, {nombre}:

Sentitzen dugu, baina ${bar} tabernan zenuen erreserba bertan behera utzi behar izan dugu:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Beste egun edo ordu bat ondo badatorkizu, egin beste eskaera bat webean, edo deitu.

Eskerrik asko gurekin gogoratzeagatik.`,
  },
  grupo_recibida: {
    asunto: () => 'Zure taldearentzako eskaera jaso dugu',
    texto: (bar) => `Kaixo, {nombre}:

Zure eskaera jaso dugu, ${bar} tabernara taldean etortzeko:

Eguna: {fecha}
Otordua: {servicio}
Lagunak: {comensales}

Oraindik ez da erreserba bat: erantzungo dizugu, aurrekontua emateko eta xehetasunak adosteko.

Eskerrik asko gurekin gogoratzeagatik.`,
  },
  recordatorio: {
    asunto: (bar) => `Bihar zure zain izango gara: ${bar}`,
    texto: (bar) => `Kaixo, {nombre}:

Gogoratu erreserba duzula ${bar} tabernan:

Eguna: {fecha}
Ordua: {hora}
Lagunak: {comensales}

Ezin baduzu etorri, utzi bertan behera hemen, 24 ordu lehenagora arte: {enlace_cancelar}

Zure zain izango gara.`,
  },
  cumpleanos: {
    asunto: () => 'Zure urtebetetzea gertu dago',
    texto: (bar) => `Kaixo, {nombre}:

Egun batzuk barru zure urtebetetzea da, eta zoriondu egin nahi zaitugu.

${bar} tabernan ospatu nahi baduzu, erreserbatu mahaia webean, edo deitu.

Erreserbatzean hala eskatu zenigulako idazten dizugu. Nahiago baduzu ez idaztea, eman baja hemen: {enlace_baja}`,
  },
};

const firma = ({ bar, contacto }) => `${bar.nombre} tabernako taldea\n${bar.calle} · ${bar.localidad}\n${contacto.telefono}`;

export default { emails, firma };
