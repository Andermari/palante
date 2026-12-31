// Los emails al cliente en inglés: es un BORRADOR sin revisar, como en.mjs. Los originales en castellano están en emails.mjs.
// Lo que corrige el bar en la pestaña Idiomas va en web/data/traducciones.json, por encima. Los avisos al bar van solo en castellano.
const emails = {
  peticion_recibida: {
    asunto: () => 'We have received your booking request',
    texto: (bar) => `Hello, {nombre},

We have received your request for a table for {comensales} at ${bar} on {fecha} at {hora}.

It is not a booking yet: we will let you know once we have checked it.

Thank you for thinking of us.`,
  },
  lista_espera: {
    asunto: (bar) => `You are on the waiting list at ${bar}`,
    texto: (bar) => `Hello, {nombre},

You are on the waiting list at ${bar} for {fecha} at {hora}, table for {comensales}.

We are fully booked at that time right now, so you do not have a booking yet. If a table becomes free, we will let you know.

If you are no longer interested, leave the list here: {enlace_cancelar}

Thank you for thinking of us.`,
  },
  reserva_confirmada: {
    asunto: (bar) => `Your booking at ${bar} is confirmed`,
    texto: (bar) => `Hello, {nombre},

Your booking at ${bar} is confirmed: {fecha} at {hora}, table for {comensales}.

So that you don’t forget, save it on your phone: {enlace_calendario}

If you cannot come, cancel here up to 24 hours before: {enlace_cancelar}

If there is less time than that, call us. We look forward to seeing you.`,
  },
  reserva_rechazada: {
    asunto: () => 'We cannot confirm your booking',
    texto: (bar) => `Hello, {nombre},

We are sorry that we cannot confirm your booking at ${bar} for {fecha} at {hora}, table for {comensales}.

If another day or another time suits you, make a new request on the website or call us.

Thank you for thinking of us.`,
  },
  reserva_cancelada: {
    asunto: () => 'We have cancelled your booking',
    texto: (bar) => `Hello, {nombre},

We are sorry to tell you that we have had to cancel your booking at ${bar} for {fecha} at {hora}, table for {comensales}.

If another day or another time suits you, make a new request on the website or call us.

Thank you for thinking of us.`,
  },
  grupo_recibida: {
    asunto: () => 'We have received your group request',
    texto: (bar) => `Hello, {nombre},

We have received your request for {comensales} people at ${bar}, on {fecha} ({servicio}).

It is not a booking yet: we will reply with a quote and to agree the details.

Thank you for thinking of us.`,
  },
  recordatorio: {
    asunto: (bar) => `See you tomorrow at ${bar}`,
    texto: (bar) => `Hello, {nombre},

This is a reminder of your booking at ${bar} for {fecha} at {hora}, table for {comensales}.

If you cannot come, cancel here up to 24 hours before: {enlace_cancelar}

We look forward to seeing you.`,
  },
  cumpleanos: {
    asunto: () => 'Your birthday is coming up',
    texto: (bar) => `Hello, {nombre},

It will be your birthday in a few days and we would like to wish you a happy one.

If you feel like celebrating it at ${bar}, book your table on the website or call us.

We are writing to you because you asked us to when you booked. If you would rather we didn’t, unsubscribe here: {enlace_baja}`,
  },
};

const firma = ({ bar, contacto }) => `The team at ${bar.nombre}\n${bar.calle} · ${bar.localidad}\n${contacto.telefono}`;

export default { emails, firma };
