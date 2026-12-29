# Decisiones pendientes

La propuesta funcional (versión 1.0, 28/12/2026) aún no tiene la aprobación definitiva de la empresa. Mientras una regla siga aquí, la aplicación la trata como **sin decidir** y no aplica ningún valor supuesto, salvo las dos marcadas como provisionales.

## Decidido por la empresa (28 y 29/12/2026)

| Cuestión | Respuesta | Cómo se aplica |
| --- | --- | --- |
| Varias categorías en un torneo | Hasta dos por jugador, con una sola pareja en cada una | `maxCategoriesPerPlayer: 2` |
| Parejas por categoría | Mínimo 8 y máximo 16. Se ha interpretado por categoría, no por torneo | `minPairs: 8` y `capacity` |
| Pago | El mismo día del torneo | La inscripción se confirma al enviarla y el cobro se anota en el panel |
| Consolación | «Todos campeones o consolación». Se ha interpretado que baja quien pierde su primer partido | `consolationEnabled: true` |
| Abandono o incomparecencia y consolación | Quien abandona queda eliminado. Se ha interpretado que la incomparecencia se trata igual | `retiredGoesToConsolation: false` |
| Abandono o incomparecencia en el historial | Cuentan. Se ha interpretado como derrota de esa pareja y victoria de la rival | `modules/players/history.ts` |
| Punto de oro | No se juega | `goldenPoint: false` |
| Sedes | Una por torneo, por ahora | `tournaments.club_id` |
| Cabezas de serie | No hay: todas las parejas entran por igual | `seedingEnabled: false` |
| Cuadros | Públicos | `draws_public` |
| Premios | Varían | Se configuran por torneo, categoría y cuadro |

## Decidido por la empresa (29/12/2026)

| Cuestión | Respuesta | Cómo se aplica |
| --- | --- | --- |
| Nombre | Open Pádel Huelva | En la web, el panel, los correos y los PDF. `project_id` de `supabase/config.jsonc` no cambia: identifica las bases de datos locales ya creadas |
| Nombre de los jugadores | Con apellidos | `publicDisplayName`: en listados, cuadros, horarios, PDF y correos |
| Listados de parejas | Públicos | `pairs_public`, verdadero salvo que un torneo lo cierre. Están en `/torneos/<torneo>/parejas` |
| Historial de cada jugador | Visible «si estás registrado». Se ha interpretado como cualquiera que haya entrado con su cuenta | `/jugadores/<id>` y la función `player_entries` |
| Correo compartido | Dos familiares no pueden usar el mismo | El correo identifica a cada jugador |

Las reglas comunes a todos los torneos están en `COMPANY_RULES`, en `src/modules/competition/rules.ts`. Un torneo o una categoría pueden cambiarlas.

## Provisional, por confirmar con la empresa (29/12/2026)

La empresa no ha respondido a estas dos cuestiones. Se aplica un valor para no frenar el desarrollo. Se cambia para todos los torneos en `PROVISIONAL_RULES`, junto a `COMPANY_RULES`, y para uno solo en el panel, en Cuadros, «Reglas de juego de este torneo».

| Cuestión | Valor provisional | Regla |
| --- | --- | --- |
| ¿Quien pasa sin rival (BYE) y pierde su primer partido va a consolación? | Sí. Con 8 o 16 parejas no influye. Un cuadro ya sorteado no cambia | `byeLoserGoesToConsolation` |
| ¿A qué formato se juega? | Dos sets a 6 juegos y súper tie-break a 10 si hay empate. Al cambiarlo, vale también para los cuadros ya sorteados | `scoring` |

## Reglas de competición

| Cuestión | Dónde se configura | Qué bloquea |
| --- | --- | --- |
| ¿Cuánto se reserva la pista para cada partido? | `matchMinutes`, en Horarios | Asignar horas: hay que elegirlo en cada torneo |
| ¿Qué descanso mínimo hay entre dos partidos de un jugador? | `restMinutes`, en Horarios | Nada: hasta decidirlo no se avisa del descanso |
| ¿Se admiten sustituciones? ¿También tras el sorteo? | `substitutions` | Gestión de parejas |

El cuadro real aportado tiene 8 parejas: quienes pierden en cuartos juegan las semifinales de consolación. Ese ejemplo no aclara qué ocurre con los BYE.

## Inscripciones y pagos

| Cuestión | Dónde se configura | Qué bloquea |
| --- | --- | --- |
| ¿Hay edad mínima, y a qué fecha se mide? ¿Qué autorización necesita un menor? | `minAge`, medida el día de la inscripción | Alta de menores de 18: se rechaza |
| ¿Hasta cuándo puede retirarse una pareja, y qué pasa si no se presenta o no paga? | Sin definir | Nada: la organización cancela desde el panel |
| ¿Cuánto se conservan los datos de quien se inscribe y luego cancela? | Sin definir | Borrado de esos datos |

## Identidad y privacidad

- **Consentimiento del compañero.** Una persona inscribe a las dos. ¿Basta con que acepte por ambos o el segundo jugador debe aceptar la normativa y la privacidad por su cuenta? Conviene consultarlo con quien lleve la protección de datos. Por ahora, quien inscribe declara que tiene permiso y se guarda qué aceptó cada uno por sí mismo (`accepted_in_person`).
- **Textos legales:** privacidad, normativa y condiciones de compra. `/privacidad` muestra un texto provisional que hay que sustituir antes de abrir inscripciones reales.

## Avisos por correo

Decidido por la empresa (29/12/2026):

- **Contacto:** todos los correos llevan los dos teléfonos de la organización. Hay que ponerlos en `CONTACT_PHONES` al publicar la web.
- **Cambio de fechas o de sede:** se avisa por correo a todos los inscritos.
- **Recibo del pago:** por ahora no se envía al anotar un cobro.

## Puesta en marcha

- Cuentas de la empresa en Supabase, Vercel y Resend, y dominio definitivo.
- **Copias de seguridad.** El plan gratuito de Supabase no hace copias automáticas. El Pro hace una al día y guarda siete días. ¿Qué plan se contrata, quién guarda las copias manuales y durante cuánto tiempo?
- **Pago en línea:** aparcado. La integración con Stripe está hecha en la rama `claude/project-thread-mzwm0i`, por si se retoma.
- Fotografía de la portada: es una imagen ilustrativa generada, no una foto de la empresa.
- Logotipo en formato vectorial original. El actual se ha trazado a partir de una imagen.
- Visibilidad del repositorio: ahora es público.
