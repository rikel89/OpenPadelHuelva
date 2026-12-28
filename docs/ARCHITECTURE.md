# Arquitectura

Una sola aplicación Next.js (App Router) sobre Supabase. Sin microservicios ni capas adicionales.

```
src/
  app/            Rutas: (publica), acceso, auth/confirm, mi (jugador), admin
  components/     brand (logotipo y pista), ui (shadcn), piezas compartidas
  modules/        Dominio: auth, tournaments, registrations, payments, players, competition, admin
  lib/            Supabase, Stripe, entorno, fechas, dinero
supabase/         Migraciones, datos de demostración, plantilla de correo y pruebas SQL
```

## Principios

1. **Las reglas son funciones puras.** `modules/competition` y `modules/registrations` no importan React, Next ni Supabase.
2. **La base de datos garantiza lo que no puede fallar:** aforo, dos jugadores por pareja, jugador no repetido, solo confirmadas en el sorteo y permisos.
3. **Una regla sin decidir no tiene valor por defecto.** `requireRules` falla e indica cuál falta. `matches` guarda a dónde avanzan ganador y perdedor como dato.
4. **Todo cerrado por defecto.** Cada tabla tiene RLS y cada permiso se concede de forma explícita.

## Modelo de entidades

```mermaid
erDiagram
  players ||--|| player_private : "datos personales"
  players ||--o{ registration_players : juega
  registrations ||--|{ registration_players : "2 integrantes"
  registrations ||--o{ payments : cobra
  registrations ||--o{ registration_consents : acepta
  registrations ||--o{ registration_submissions : "datos enviados"
  tournaments ||--|{ tournament_categories : ofrece
  categories ||--o{ tournament_categories : configura
  tournament_categories ||--o{ registrations : recibe
  tournaments ||--o{ tournament_prizes : premia
  tournaments ||--o{ tournament_sponsors : patrocina
  clubs ||--o{ courts : tiene
  clubs ||--o{ tournaments : acoge
  tournament_categories ||--o{ draws : sortea
  draws ||--|{ draw_entries : incluye
  registrations ||--o{ draw_entries : participa
  draws ||--|{ matches : contiene
  matches ||--o{ match_sets : puntua
  courts ||--o{ matches : aloja
```

Además: `staff_members` (permisos), `stripe_events` (idempotencia del webhook) y `audit_log` (cambios relevantes).

## Decisiones técnicas

- **Identidad del jugador:** el correo, normalizado y único. La cuenta se vincula al perfil solo cuando el correo está verificado. Si alguien inscribe a una persona existente con otros datos, se guardan aparte para revisión, sin sobrescribir ni avisar.
- **Reservas:** ocupan plaza mientras `hold_expires_at` sea futuro. Caducan solas, sin tarea programada. El mínimo es 30 minutos porque es el de una sesión de Stripe Checkout.
- **Alta de una pareja:** `create_pair_registration` hace todo en una transacción y solo la puede llamar el servidor con la clave secreta. Atiende las altas de un torneo de una en una y repetir el mismo envío devuelve la misma reserva.
- **Pago:** `start_stripe_payment` crea el pago antes de llamar a Stripe y su `id` es la clave de idempotencia, así que repetir devuelve la misma página de pago. Esa página caduca dos minutos antes que la plaza.
- **Confirmación del pago:** solo la hace `api/stripe/webhook`, tras comprobar la firma. `apply_stripe_checkout_event` anota el evento y confirma en una misma transacción; un aviso repetido no hace nada. La vuelta del navegador solo cambia el mensaje.
- **Pago fuera de plazo:** confirma si aún hay plaza y ningún jugador se ha inscrito en otro sitio. Si no, el cobro queda registrado y la inscripción se marca `paid_without_place`.
- **Liberar una plaza:** antes se anula su página de pago en Stripe, para que nadie pague una plaza que ya no tiene.
- **Página de la reserva:** se abre con `access_token`, un enlace secreto distinto del `id`, que puede ser público.
- **Nombres con datos dudosos:** si los datos enviados no coinciden con el perfil, la pareja ve el nombre que se escribió. Con el del perfil se podría averiguar de quién es un correo.
- **Aforo:** un trigger bloquea la fila de la categoría, de modo que dos altas simultáneas no comparten la última plaza.
- **Cambios de aforo y categorías:** las plazas no bajan de las ocupadas y una categoría con inscripciones no se quita. Lo garantiza la base de datos, y el panel guarda todas las categorías de un torneo en una sola transacción.
- **Estado del torneo:** los cambios posibles están en `modules/tournaments/status.ts`. Un torneo con inscripciones no vuelve a borrador, porque sus jugadores dejarían de verlo.
- **Dirección web del torneo:** sale del nombre y se fija al publicar, para no romper enlaces compartidos.
- **Registro de cambios:** un trigger anota en `audit_log` quién cambió qué en torneos y categorías.
- **Sustituciones:** cierran la fila anterior y crean otra. El histórico no se pierde.
- **Acceso:** enlace por correo que se confirma con un botón. Así un antivirus de correo que visite el enlace no lo gasta.
- **Permisos:** `proxy.ts` solo desvía a quien no ha entrado. `requireAdmin` valida en cada página y RLS lo repite en la base de datos.
- **Escrituras sensibles:** inscripciones, pagos y resultados no se pueden modificar desde la API pública, ni siquiera con cuenta de administración. Pasarán por el servidor.

## Diseño

Azul `#003D91`, marino `#06172E`, lima `#CCFF00`, blanco y gris `#F2F5F9`. Barlow Condensed para titulares e Inter para el resto. La cabecera reproduce la imagen corporativa: pista azul, sombra de la valla y línea lima. La lima se usa sobre fondos oscuros o con texto marino, nunca como texto sobre blanco, porque no se leería.
