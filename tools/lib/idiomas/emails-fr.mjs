// Los emails al cliente en francés: es un BORRADOR sin revisar, como fr.mjs. Los originales en castellano están en emails.mjs.
// Lo que corrige el bar en la pestaña Idiomas va en web/data/traducciones.json, por encima. Los avisos al bar van solo en castellano.
const emails = {
  peticion_recibida: {
    asunto: () => 'Nous avons bien reçu votre demande de réservation',
    texto: (bar) => `Bonjour {nombre},

Nous avons bien reçu votre demande pour le {fecha} à {hora}, table pour {comensales}, chez ${bar}.

Ce n’est pas encore une réservation : nous vous préviendrons dès que nous l’aurons examinée.

Merci d’avoir pensé à nous.`,
  },
  lista_espera: {
    asunto: (bar) => `Vous êtes sur la liste d’attente chez ${bar}`,
    texto: (bar) => `Bonjour {nombre},

Vous êtes sur la liste d’attente chez ${bar} pour le {fecha} à {hora}, table pour {comensales}.

Ce service est complet en ce moment : vous n’avez donc pas encore de réservation. Si une place se libère, nous vous préviendrons.

Si cela ne vous intéresse plus, quittez la liste ici : {enlace_cancelar}

Merci d’avoir pensé à nous.`,
  },
  reserva_confirmada: {
    asunto: (bar) => `Votre réservation chez ${bar} est confirmée`,
    texto: (bar) => `Bonjour {nombre},

Votre réservation chez ${bar} est confirmée : {fecha} à {hora}, table pour {comensales}.

Pour ne pas l’oublier, enregistrez-la sur votre téléphone : {enlace_calendario}

Si vous ne pouvez pas venir, annulez ici jusqu’à 24 heures avant : {enlace_cancelar}

S’il reste moins de temps, appelez-nous. À bientôt !`,
  },
  reserva_rechazada: {
    asunto: () => 'Nous ne pouvons pas confirmer votre réservation',
    texto: (bar) => `Bonjour {nombre},

Nous sommes désolés de ne pas pouvoir confirmer votre réservation chez ${bar} pour le {fecha} à {hora}, table pour {comensales}.

Si un autre jour ou une autre heure vous convient, faites une nouvelle demande sur le site ou appelez-nous.

Merci d’avoir pensé à nous.`,
  },
  reserva_cancelada: {
    asunto: () => 'Nous avons annulé votre réservation',
    texto: (bar) => `Bonjour {nombre},

Nous sommes désolés : nous avons dû annuler votre réservation chez ${bar} pour le {fecha} à {hora}, table pour {comensales}.

Si un autre jour ou une autre heure vous convient, faites une nouvelle demande sur le site ou appelez-nous.

Merci d’avoir pensé à nous.`,
  },
  grupo_recibida: {
    asunto: () => 'Nous avons bien reçu votre demande de groupe',
    texto: (bar) => `Bonjour {nombre},

Nous avons bien reçu votre demande pour {comensales} personnes chez ${bar}, le {fecha} ({servicio}).

Ce n’est pas encore une réservation : nous vous répondrons pour vous donner un devis et convenir des détails.

Merci d’avoir pensé à nous.`,
  },
  recordatorio: {
    asunto: (bar) => `À demain chez ${bar}`,
    texto: (bar) => `Bonjour {nombre},

Nous vous rappelons votre réservation chez ${bar} pour le {fecha} à {hora}, table pour {comensales}.

Si vous ne pouvez pas venir, annulez ici jusqu’à 24 heures avant : {enlace_cancelar}

À très bientôt.`,
  },
  cumpleanos: {
    asunto: () => 'Votre anniversaire approche',
    texto: (bar) => `Bonjour {nombre},

C’est votre anniversaire dans quelques jours et nous voulons vous le souhaiter.

Si vous avez envie de le fêter chez ${bar}, réservez votre table sur le site ou appelez-nous.

Nous vous écrivons parce que vous nous l’avez demandé en réservant. Si vous préférez que nous ne le fassions pas, désinscrivez-vous ici : {enlace_baja}`,
  },
};

const firma = ({ bar, contacto }) => `L’équipe de ${bar.nombre}\n${bar.calle} · ${bar.localidad}\n${contacto.telefono}`;

export default { emails, firma };
