# Decisiones pendientes

La propuesta funcional (versión 1.0, 28/12/2026) aún no tiene la aprobación definitiva de la empresa. Mientras una regla siga aquí, la aplicación la trata como **sin decidir** y no aplica ningún valor supuesto, salvo las dos marcadas como provisionales.

## Decidido por la empresa (28/12/2026)

| Cuestión | Respuesta | Cómo se aplica |
| --- | --- | --- |
| Varias categorías en un torneo | Hasta dos por jugador, con una sola pareja en cada una | `maxCategoriesPerPlayer: 2` |
| Parejas por categoría | Mínimo 8 y máximo 16. Se ha interpretado por categoría, no por torneo | `minPairs: 8` y `capacity` |
| Pago | El mismo día del torneo | La inscripción se confirma al enviarla y el cobro se anota en el panel |
| Consolación | «Todos campeones o consolación». Se ha interpretado que baja quien pierde su primer partido | `consolationEnabled: true` |
| Cabezas de serie | No hay: todas las parejas entran por igual | `seedingEnabled: false` |
| Cuadros | Públicos | `draws_public` |
| Premios | Varían | Se configuran por torneo, categoría y cuadro |

## Decidido por la empresa (29/12/2026)

| Cuestión | Respuesta | Cómo se aplica |
| --- | --- | --- |
| Nombre | Open Pádel Huelva | En la web, el panel, los correos y los PDF. `project_id` de `supabase/config.jsonc` no cambia: identifica las bases de datos locales ya creadas |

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
| ¿Se juega con punto de oro? | `scoring.goldenPoint` | Nada: no cambia los marcadores posibles |
| ¿Cuánto se reserva la pista para cada partido? | `matchMinutes`, en Horarios | Asignar horas: hay que elegirlo en cada torneo |
| ¿Qué descanso mínimo hay entre dos partidos de un jugador? | `restMinutes`, en Horarios | Nada: hasta decidirlo no se avisa del descanso |
| ¿Puede jugarse un torneo en varias sedes? | Una sede por torneo | Nada: se usan las pistas de la sede del torneo |
| ¿Quien abandona o no se presenta en su primer partido sigue en consolación? | Se elige al anotar cada resultado | Nada |
| ¿Cómo cuentan un abandono y una incomparecencia en el historial? | `countsInRecord`, en `modules/players/history.ts` | Nada: hasta decidirlo se muestran, pero no suman victorias ni derrotas |
| ¿Se admiten sustituciones? ¿También tras el sorteo? | `substitutions` | Gestión de parejas |

El cuadro real aportado tiene 8 parejas: quienes pierden en cuartos juegan las semifinales de consolación. Ese ejemplo no aclara qué ocurre con los BYE.

## Inscripciones y pagos

| Cuestión | Dónde se configura | Qué bloquea |
| --- | --- | --- |
| ¿Hay edad mínima, y a qué fecha se mide? ¿Qué autorización necesita un menor? | `minAge`, medida el día de la inscripción | Alta de menores de 18: se rechaza |
| ¿Hasta cuándo puede retirarse una pareja, y qué pasa si no se presenta o no paga? | Sin definir | Nada: la organización cancela desde el panel |
| ¿Cuánto se conservan los datos de quien se inscribe y luego cancela? | Sin definir | Borrado de esos datos |

## Identidad y privacidad

- **Correo compartido.** El correo identifica a cada jugador y da acceso a sus datos, así que dos personas no pueden usar el mismo. ¿Es aceptable para familias?
- **Consentimiento del compañero.** Una persona inscribe a las dos. ¿Basta con que acepte por ambos o el segundo jugador debe aceptar la normativa y la privacidad por su cuenta? Conviene consultarlo con quien lleve la protección de datos. Por ahora, quien inscribe declara que tiene permiso y se guarda qué aceptó cada uno por sí mismo (`accepted_in_person`).
- **Textos legales:** privacidad, normativa y condiciones de compra. `/privacidad` muestra un texto provisional que hay que sustituir antes de abrir inscripciones reales.
- **Nombre público.** Ahora se muestra "Jesús R."; el cuadro real usa apellidos, como "Apellido - Apellido".

## Avisos por correo

- **Dirección de contacto.** Los correos dicen «avisa a la organización» sin indicar cómo. ¿A qué correo o teléfono?
- **Recibo del pago.** Al anotar un cobro en el panel no se envía ningún correo. ¿Hace falta?
- **Cambio de fechas o de sede.** Si cambian con parejas ya inscritas, no se avisa. ¿Debe hacerse?

## Visibilidad

- ¿Los listados de parejas son públicos? `pairs_public`
- Hasta decidirlo, los listados solo los ven los inscritos confirmados y la organización.
- ¿El historial de un jugador es público? Hasta decidirlo, solo lo ven esa persona y la organización.

## Puesta en marcha

- Cuentas de la empresa en Supabase, Vercel y Resend, y dominio definitivo.
- **Copias de seguridad.** El plan gratuito de Supabase no hace copias automáticas. El Pro hace una al día y guarda siete días. ¿Qué plan se contrata, quién guarda las copias manuales y durante cuánto tiempo?
- **Pago en línea:** aparcado. La integración con Stripe está hecha en la rama `claude/project-thread-mzwm0i`, por si se retoma.
- Fotografía de la portada: es una imagen ilustrativa generada, no una foto de la empresa.
- Logotipo en formato vectorial original. El actual se ha trazado a partir de una imagen.
- Visibilidad del repositorio: ahora es público.
