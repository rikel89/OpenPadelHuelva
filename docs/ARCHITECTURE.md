# Arquitectura

Una sola aplicación Next.js (App Router) sobre Supabase. Sin microservicios ni capas adicionales.

```
src/
  app/            Rutas: (portada), (publica), acceso, auth/confirm, mi (jugador), admin
  components/     landing (portada), brand (logotipo y pista), ui (shadcn), piezas compartidas
  modules/        Dominio: auth, tournaments, registrations, players, competition, exports, images, limits, notifications, admin
  lib/            Supabase, entorno, fechas, dinero
assets/fonts/     Tipografías de los PDF, recortadas a los caracteres latinos (licencia OFL)
supabase/         Migraciones, datos de demostración, plantilla de correo y pruebas SQL
e2e/              Recorridos completos en navegador y accesibilidad (Playwright)
```

## Principios

1. **Las reglas son funciones puras.** `modules/competition` y `modules/registrations` no importan React, Next ni Supabase.
2. **La base de datos garantiza lo que no puede fallar:** aforo, dos jugadores por pareja, jugador no repetido, solo confirmadas en el sorteo y permisos.
3. **Una regla sin decidir no tiene valor por defecto.** `requireRules` falla e indica cuál falta. Las pocas excepciones están en `PROVISIONAL_RULES` y el panel las marca como provisionales. `matches` guarda a dónde avanzan ganador y perdedor como dato.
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
  sponsors ||--o{ tournament_sponsors : aparece
  images |o--o| tournaments : cartel
  images |o--o| sponsors : logotipo
  clubs ||--o{ courts : tiene
  clubs ||--o{ tournaments : acoge
  tournament_categories ||--o{ draws : sortea
  draws ||--|{ draw_entries : incluye
  registrations ||--o{ draw_entries : participa
  draws ||--|{ matches : contiene
  matches ||--o{ match_sets : puntua
  courts ||--o{ matches : aloja
  players ||--o{ email_messages : recibe
```

Además: `staff_members` (permisos), `stripe_events` (sin uso, para el pago en línea) y `audit_log` (cambios relevantes).

## Decisiones técnicas

- **Identidad del jugador:** el correo, normalizado y único. La cuenta se vincula al perfil solo cuando el correo está verificado. Si alguien inscribe a una persona existente con otros datos, se guardan aparte para revisión, sin sobrescribir ni avisar.
- **Cobro:** la inscripción se confirma al enviarla y se paga el día del torneo. `record_registration_payment`, `undo_registration_payment` y `cancel_registration` comprueban que quien llama es administrador y lo anotan en `audit_log`. Una inscripción cobrada o sorteada no se cancela. `pending_payment` y `hold_expires_at` no se usan: quedan para un posible pago en línea.
- **Alta de una pareja:** `create_pair_registration` hace todo en una transacción y solo la puede llamar el servidor con la clave secreta. Atiende las altas de un torneo de una en una y repetir el mismo envío devuelve la misma inscripción.
- **Límite de envíos:** `allow_request` cuenta en la base de datos los envíos de cada conexión: 8 inscripciones por hora y 20 al día; 60 entradas con contraseña por hora y 300 al día; 20 enlaces para crear la contraseña por hora y 100 al día. La administración no tiene límite al inscribir. Frena a quien usa una conexión, no a quien reparta el ataque entre muchas. Los valores están en `modules/limits/allow-request.ts`.
- **Página de la inscripción:** se abre con `access_token`, un enlace secreto distinto del `id`, que puede ser público.
- **Nombres con datos dudosos:** si los datos enviados no coinciden con el perfil, la pareja ve el nombre que se escribió. Con el del perfil se podría averiguar de quién es un correo. Por lo mismo, hasta revisarla, esa inscripción no enlaza con el jugador ni sale en su historial para los demás.
- **Aforo:** un trigger bloquea la fila de la categoría, de modo que dos altas simultáneas no comparten la última plaza.
- **Cambios de aforo y categorías:** las plazas no bajan de las ocupadas y una categoría con inscripciones no se quita. Lo garantiza la base de datos, y el panel guarda todas las categorías de un torneo en una sola transacción.
- **Estado del torneo:** los cambios posibles están en `modules/tournaments/status.ts`. Un torneo con inscripciones no vuelve a borrador, porque sus jugadores dejarían de verlo.
- **Dirección web del torneo:** sale del nombre y se fija al publicar, para no romper enlaces compartidos.
- **Duplicar un torneo:** `duplicate_tournament` crea un borrador con la configuración del original en una transacción. No copia el cartel, que lleva las fechas, ni nada de las inscripciones o la competición.
- **Corrección de jugadores:** `update_player` cambia la ficha y el nombre público. Si cambia el correo, el acceso pasa a la cuenta que lo tenga verificado. El registro anota qué campos cambiaron, sin sus valores. Los datos dudosos de una inscripción se resuelven en la ficha: se deja como está o toma los enviados.
- **Registro de cambios:** un trigger anota en `audit_log` quién cambió qué en torneos y categorías.
- **Carteles y logotipos:** se guardan en la tabla `images`, no en Supabase Storage, para que funcionen también en una base local sin ese servicio. El servidor los reduce, los pasa a WebP y les quita los metadatos. `/imagenes/<id>.webp` los sirve con caché permanente, porque cada versión tiene su propio id; al sustituir una imagen, un trigger borra la anterior. Conocer el id basta para verla, aunque el torneo sea un borrador.
- **Sustituciones:** cierran la fila anterior y crean otra. El histórico no se pierde.
- **Acceso:** correo y contraseña con Supabase Auth, en `/acceso`, para la organización y los jugadores. Al entrar, cada persona va a su página o a la que había pedido. No hace falta cuenta para inscribirse.
- **Crear y recuperar la contraseña:** es el mismo camino, `/acceso/enlace`. Llega un enlace al correo y después se elige la contraseña en `/acceso/contrasena`. La ficha de un jugador se vincula por el correo, y muchas veces la crea su compañero: por eso nadie elige contraseña sin demostrar antes que el correo es suyo. La respuesta es la misma exista o no la cuenta. El enlace se confirma con un botón, para que un antivirus de correo que lo visite no lo gaste.
- **Permisos:** `proxy.ts` solo desvía a quien no ha entrado. `requireAdmin` valida en cada página y RLS lo repite en la base de datos.
- **Políticas de lectura:** las de las tablas que crecen comparan con una lista calculada una vez por consulta (`id in (select private.visible_draw_ids())`), no con una función por fila. Con cinco años de torneos, la diferencia era de medio segundo o más por página.
- **Copias de seguridad:** `supabase/copias` guarda los datos, no las tablas, que salen de las migraciones. Al recuperar, los triggers están desactivados para no repetir avisos.
- **Escrituras sensibles:** inscripciones, pagos y resultados no se pueden modificar desde la API pública, ni siquiera con cuenta de administración. Pasan por funciones que validan los permisos.

## Motor de competición

En `modules/competition`, sin dependencias de React, Next ni Supabase:

- `draw.ts` sortea a partir de una semilla guardada y construye los partidos, con el destino de cada ganador y perdedor. Los BYE se reparten por el cuadro.
- `bracket.ts` calcula el estado de todos los partidos a partir de los resultados. Una corrección vuelve a calcular el cuadro e indica qué resultados dejan de valer.
- `score.ts` comprueba el marcador según el formato del torneo.

- `schedule.ts` detecta los conflictos de horario. Impiden guardar los que no pueden ocurrir: dos partidos en una pista, un jugador en dos sitios o una ronda antes de que acabe la anterior. Solo avisan los demás: poco descanso, jugadores que coincidirían según los resultados, pistas retiradas y horas fuera del torneo.

`save_match_schedule` guarda horas y pistas en una transacción, y `tournaments.schedule_version` impide que dos personas se pisen. Entre torneos distintos que comparten sede, la pista se comprueba justo antes de guardar, pero sin bloqueo. Al repetir un sorteo, el cuadro nuevo hereda las horas si tiene la misma forma. Los conflictos que aparecen después, por un resultado o un cambio de sorteo, se ven en Horarios.

El servidor guarda lo calculado con `save_draft_draw`, `publish_draw` y `save_match_result`, cada una en una transacción. Al sortear y al publicar, la base de datos comprueba que están justo las parejas confirmadas. `draws.version` impide que dos personas se pisen al anotar. Publicar cierra la categoría, y un cuadro con partidos jugados no se vuelve a sortear.

## Resultados en directo

Al guardar un resultado, un horario o publicar un cuadro, un trigger de `20261229060000_live_updates.sql` avisa con Supabase Realtime en el canal `torneo:<id>`. `components/live-updates.tsx` escucha en los cuadros, los horarios, la página del torneo y el área del jugador, y vuelve a pedir la página al servidor.

- **El aviso no lleva datos.** Cada página los pide con los permisos de quien la mira, así que un cuadro privado sigue siéndolo.
- **Nadie puede falsificarlo.** El canal es privado: se puede escuchar sin cuenta, pero solo la base de datos envía.
- **Nada se pierde.** Al volver a la pestaña o recuperar la conexión, Supabase repite los avisos desde que se abrió la página. El letrero «En directo» solo sale con la conexión abierta.
- **Un fallo del directo no impide guardar** el resultado: la página se ve igual y basta con recargarla.
- **Límite:** cada pestaña visible es una conexión. El plan de Supabase fija cuántas puede haber a la vez.

## Exportaciones e historial

- **Cuadros en PDF:** `/torneos/[slug]/cuadros/pdf` los dibuja en el servidor con pdfkit y los mismos permisos que la web, así que solo llevan los nombres públicos. `bracket-layout.ts` calcula la posición de cada partido y `bracket-pdf.ts` la dibuja. Los sitios por decidir quedan en blanco para poder escribirlos a mano. Si los apellidos no caben junto al marcador, este pasa debajo.
- **Listados en Excel:** solo administración. El de inscritos lleva datos de contacto; el de cobros, no.
- **Historial:** `modules/players/history.ts` lo calcula a partir de los resultados cada vez que se consulta. No se guarda, así que una corrección en el cuadro también lo corrige. Lo ve cualquiera que haya entrado con su cuenta, en `/jugadores/<id>`. `player_entries` y `pair_players` dan solo nombres y torneos, así que las tablas de personas siguen cerradas. Si hay una sustitución, `registration_players.played_match_ids` guarda qué partidos había jugado quien sale, y cada partido cuenta solo para quienes lo jugaron.

## Avisos por correo

- **Cola en la base de datos.** Los triggers de `20261229020000_player_emails.sql` escriben cada aviso en `email_messages` dentro de la transacción del cambio. Da igual desde dónde se haga: si se guarda, hay aviso.
- **Sin repeticiones.** Cada aviso de partido guarda la hora y la pista que comunica. Al cambiar un partido se comparan con lo último que se dijo a cada jugador, y solo se avisa de la diferencia. Los de una hora ya pasada no se envían, ni los de cuadros en borrador.
- **Envío.** `modules/notifications/dispatch.ts` vacía la cola después de responder a quien hizo el cambio. Un fallo pasajero se reintenta hasta seis veces, cada vez más tarde, en el siguiente envío. El identificador del aviso evita que Resend lo mande dos veces.
- **Local.** Si Supabase está en el propio ordenador, `transport.ts` usa siempre su buzón de pruebas, aunque haya clave de Resend.
- **Privacidad.** La confirmación dice al compañero quién lo ha inscrito y qué datos ha dado, y enlaza a `/privacidad`. El contenido solo lleva los nombres públicos, y la dirección se lee al enviar. Los nombres se limpian para que nadie cuele un enlace al inscribir a otra persona.

## Diseño

Azul `#003D91`, marino `#06172E`, lima `#CCFF00`, blanco y gris `#F2F5F9`. Barlow Condensed para titulares e Inter para el resto. La cabecera reproduce la imagen corporativa: pista azul, sombra de la valla y línea lima. La lima se usa sobre fondos oscuros o con texto marino, nunca como texto sobre blanco, porque no se leería.

La portada (`/`) sigue un diseño propio entregado por la empresa, con su cabecera y su pie. Sus estilos están en `components/landing/landing.module.css` y no afectan al resto. El torneo que destaca, sus plazas y sus precios salen de los mismos servicios que la ficha. Sin torneos publicados anuncia la próxima convocatoria sin fechas ni precios. Con la inscripción cerrada, cada categoría lleva a su cuadro en vez de mostrar plazas y precio. Los torneos finalizados siguen en `/torneos`, en «Torneos anteriores», hasta que se archivan. El cuadro y el teléfono son demostraciones con datos ficticios.
