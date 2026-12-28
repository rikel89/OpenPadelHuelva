# Decisiones pendientes

La propuesta funcional (versión 1.0, 28/12/2026) aún no tiene la aprobación definitiva de la empresa. Mientras una regla siga aquí, la aplicación la trata como **sin decidir** y no aplica ningún valor supuesto.

## Reglas de competición

| Cuestión | Dónde se configura | Qué bloquea |
| --- | --- | --- |
| ¿Todos los torneos tienen consolación? | `consolationEnabled` | Crear el cuadro |
| ¿Quién accede: quien pierde en primera ronda o quien pierde su primer partido? | `consolationEntry` | Crear el cuadro |
| ¿Quien pasa sin rival (BYE) y pierde después va a consolación? | `byeLoserGoesToConsolation` | Cuadros que no sean de 4, 8, 16… parejas |
| ¿Cabezas de serie o sorteo totalmente aleatorio? ¿Con qué criterio? | `seedingEnabled` | Sorteo |
| Formato: sets, juegos, punto de oro, último set | `scoring` | Validar resultados |
| ¿Cómo puntúan un abandono y una incomparecencia? | Sin definir | Resultados e historial |
| ¿Se admiten sustituciones? ¿También tras el sorteo? | `substitutions` | Gestión de parejas |

El cuadro real aportado tiene 8 parejas: quienes pierden en cuartos juegan las semifinales de consolación. Ese ejemplo no aclara qué ocurre con los BYE.

## Inscripciones y pagos

| Cuestión | Dónde se configura | Qué bloquea |
| --- | --- | --- |
| ¿Se puede jugar en varias categorías del mismo torneo? | `allowMultipleCategories` | Alta de quien ya está en otra categoría: se rechaza |
| Mínimo de parejas para que se juegue una categoría | `minPairs` | Cierre de inscripciones |
| Máximo de parejas | `capacity`, por torneo y categoría | Nada |
| ¿Hay edad mínima, y a qué fecha se mide? ¿Qué autorización necesita un menor? | `minAge`, medida el día de la inscripción | Alta de menores de 18: se rechaza |
| Política de cancelaciones y devoluciones | Sin definir | Devoluciones |
| ¿Qué hacer si el pago llega con la reserva caducada y ya no hay plaza? | Sin definir | Nada: se anota como «Pagada sin plaza» y lo resuelve la organización a mano |
| ¿Cuánto se conservan los datos de quien reservó y no pagó? | Sin definir | Borrado de esos datos |
| Duración de la reserva mientras se paga | `hold_minutes`, 35 por ahora. Al abrir el pago puede alargarse una vez, hasta 34 minutos más, por el mínimo de Stripe | Nada |

## Identidad y privacidad

- **Correo compartido.** El correo identifica a cada jugador y da acceso a sus datos, así que dos personas no pueden usar el mismo. ¿Es aceptable para familias?
- **Consentimiento del compañero.** Una persona inscribe a las dos. ¿Basta con que acepte por ambos o el segundo jugador debe aceptar la normativa y la privacidad por su cuenta? Conviene consultarlo con quien lleve la protección de datos. Por ahora, quien inscribe declara que tiene permiso y se guarda qué aceptó cada uno por sí mismo (`accepted_in_person`).
- **Textos legales:** privacidad, normativa y condiciones de compra. `/privacidad` muestra un texto provisional que hay que sustituir antes de abrir inscripciones reales.
- **Nombre público.** Ahora se muestra "Jesús R."; el cuadro real usa apellidos, como "Apellido - Apellido".

## Visibilidad

- ¿Los listados de parejas son públicos? `pairs_public`
- ¿Los cuadros y resultados son públicos? `draws_public`
- Hasta decidirlo, solo los ven los inscritos confirmados y la organización.
- ¿Los premios varían por categoría y cuadro? El modelo ya admite ambas opciones.

## Puesta en marcha

- Cuentas de la empresa en Supabase, Vercel, Stripe y Resend, y dominio definitivo.
- **Bizum en Stripe** requiere aprobación previa. Exige que la web muestre el número de registro de la empresa, según la [documentación de Stripe](https://docs.stripe.com/payments/bizum) consultada el 28/12/2026.
- Nombre definitivo del producto.
- Logotipo en formato vectorial original. El actual se ha trazado a partir de una imagen.
- Visibilidad del repositorio: ahora es público.
