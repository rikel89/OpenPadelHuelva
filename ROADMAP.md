# Plan de desarrollo

## Fase 1. Base

- [x] Proyecto Next.js con TypeScript estricto, Tailwind y componentes shadcn/ui
- [x] Modelo de datos y migraciones versionadas
- [x] Integridad en base de datos: aforo, parejas, jugador no repetido, sorteo solo con confirmadas
- [x] RLS en todas las tablas y separación de datos personales
- [x] Acceso por enlace seguro y permisos de administración en servidor
- [x] Sistema de diseño y logotipo oficial
- [x] Manifiesto e iconos para instalar la aplicación
- [x] Pantallas de lectura: inicio, torneos, área del jugador y panel
- [x] Datos de demostración, pruebas e integración continua

## Fase 2. Torneos, inscripciones y pagos

- [x] Crear, editar, publicar, finalizar, cancelar y archivar torneos
- [x] Categorías configurables, precios, plazas, plazo de inscripción y normativa por torneo
- [x] Registro de cambios de torneos y categorías
- [ ] Duplicar torneos
- [ ] Premios, patrocinadores y carteles
- [x] Formulario de inscripción de la pareja
- [x] Función transaccional de alta: cancela antes las reservas caducadas, reutiliza perfiles y no revela si existen
- [x] Página de la reserva, con cuenta atrás y opción de liberar la plaza
- [x] Stripe Checkout con tarjeta
- [ ] Bizum, cuando Stripe lo apruebe: se añade en `modules/payments/checkout.ts`
- [x] Webhook verificado e idempotente, incluido el pago fuera de plazo
- [ ] Cobros manuales y devoluciones, con registro de cambios
- [ ] Ficha de jugador, corrección de datos y revisión de discrepancias
- [ ] Área del jugador: parejas inscritas, cartel, premios y normativa
- [ ] Límite de peticiones en acceso e inscripción. Sin él, un programa podría ocupar plazas con reservas falsas: imprescindible antes de abrir inscripciones reales

## Fase 3. Competición

- [ ] Motor: sorteo reproducible, BYE, cabezas de serie, absoluto y consolación
- [ ] Borrador, ajuste manual y publicación
- [ ] Cuadro con cuartos en el centro, absoluto a la derecha y consolación a la izquierda
- [ ] Pistas y horarios con detección de conflictos de pista y de jugador
- [ ] Resultados por sets, abandono e incomparecencia
- [ ] Avance automático y corrección controlada de los partidos afectados
- [ ] Actualización en directo con Supabase Realtime

## Fase 4. Cierre de la primera versión

- [ ] Correos: confirmación, cuadro, siguiente partido, cambios y cancelaciones
- [ ] Exportar cuadro a PDF, inscritos e información económica
- [ ] Historial deportivo del jugador
- [ ] Pruebas de extremo a extremo, accesibilidad y rendimiento
- [ ] Copias de seguridad, supervisión y despliegue

## Versiones futuras

Ranking avanzado, planificación automática, notificaciones push o por WhatsApp, estadísticas avanzadas y clasificación anual.
