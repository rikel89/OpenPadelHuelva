import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidad", robots: { index: false } };

// Al publicar el texto definitivo hay que cambiar PRIVACY_VERSION en modules/registrations/consents.ts.
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
      <h1 className="headline text-6xl md:text-7xl">Privacidad</h1>
      <p className="mt-6 rounded-lg bg-accent p-4 font-semibold text-accent-foreground">
        Texto provisional. La organización debe sustituirlo por su política de privacidad antes de abrir
        inscripciones reales.
      </p>
      <h2 className="title mt-10 text-3xl">Qué datos se guardan</h2>
      <p className="mt-3 leading-relaxed">
        De cada jugador se guardan el nombre, los apellidos, el correo, el teléfono y la fecha de nacimiento.
        También las observaciones que se escriban y lo que se ha aceptado al inscribirse.
      </p>
      <p className="mt-3 leading-relaxed">
        Para frenar envíos masivos se guarda durante un día un código calculado a partir de la conexión desde
        la que se envía el formulario. No se guarda la dirección de internet.
      </p>
      <p className="mt-3 leading-relaxed">
        El correo se usa para entrar en la cuenta y para avisar de la inscripción, el cuadro, los partidos y las
        cancelaciones. No se envía publicidad.
      </p>
      <h2 className="title mt-10 text-3xl">Quién los ve</h2>
      <p className="mt-3 leading-relaxed">
        Los datos de contacto y la fecha de nacimiento solo los ven la organización y cada jugador en su cuenta.
        El nombre y los apellidos se publican en los listados de parejas, los cuadros y los horarios. El historial
        deportivo de cada jugador lo puede ver cualquier persona que haya entrado con su cuenta.
      </p>
    </article>
  );
}
