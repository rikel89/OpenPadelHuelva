# Plan de desarrollo

## Fase 1. Base

- [x] Proyecto Next.js con TypeScript estricto, Tailwind y componentes shadcn/ui
- [x] Modelo de datos y migraciones versionadas
- [x] Integridad en base de datos: aforo, parejas, jugador no repetido, sorteo solo con confirmadas
- [x] RLS en todas las tablas y separación de datos personales
- [x] Acceso con correo y contraseña, recuperación por correo y permisos de administración en servidor
- [x] Sistema de diseño y logotipo oficial
- [x] Manifiesto e iconos para instalar la aplicación
- [x] Portada pública con el diseño entregado por la empresa
- [x] Pantallas de lectura: inicio, torneos, área del jugador y panel
- [x] Datos de demostración, pruebas e integración continua

## Fase 2. Torneos, inscripciones y pagos

- [x] Crear, editar, publicar, finalizar, cancelar y archivar torneos
- [x] Categorías configurables, precios, plazas, plazo de inscripción y normativa por torneo
- [x] Registro de cambios de torneos y categorías
- [x] Duplicar torneos
- [x] Premios por categoría y cuadro
- [x] Patrocinadores y carteles
- [x] Formulario de inscripción de la pareja
- [x] Función transaccional de alta: confirma al momento, reutiliza perfiles y no revela si existen
- [x] Página de la inscripción, con el estado del pago
- [x] Cobro el día del torneo, anotado en el panel, y cancelación de inscripciones, con registro de cambios
- Aparcado: pago en línea con Stripe, en la rama `claude/project-thread-mzwm0i`
- [x] Ficha de jugador con sus datos y su historial
- [x] Corrección de datos de jugadores y revisión de discrepancias
- [x] Sustitución de un jugador desde el panel, también con el cuadro publicado
- [x] Área del jugador: parejas inscritas, cartel, premios y normativa
- [x] Límite de envíos por conexión en acceso e inscripción.

## Fase 3. Competición

- [x] Motor: sorteo reproducible, BYE, absoluto y consolación
- [x] Borrador, ajuste manual y publicación
- [x] Cuadro con cuartos en el centro, absoluto a la derecha y consolación a la izquierda
- [x] Pistas de cada sede, y horarios con detección de conflictos de pista, de jugador y entre rondas
- [x] Planificación por día en el panel, horarios en la web y en el área del jugador
- [x] Resultados por sets, abandono e incomparecencia
- [x] Avance automático y corrección controlada de los partidos afectados
- [x] Actualización en directo con Supabase Realtime: cuadros, horarios, página del torneo y área del jugador

## Fase 4. Cierre de la primera versión

- [x] Correos: confirmación, cuadro, siguiente partido, cambios de hora, pista, fechas o sede y cancelaciones, con su registro en el panel
- [ ] Envío real de los correos: cuenta de Resend, dominio y tarea de reintentos
- [x] Cuadros en PDF, uno o todos los del torneo, y compartirlos por WhatsApp
- [x] Inscritos e información económica en Excel
- [x] Historial deportivo del jugador y de cada una de sus parejas, en su área, en el panel y en su ficha, para quien haya entrado con su cuenta
- [x] Listado público de parejas de cada torneo
- [x] Rendimiento medido con cinco años de torneos, y lecturas lentas corregidas
- [x] Copia de seguridad y recuperación, ensayadas en local
- [x] Pruebas de extremo a extremo y revisión automática de accesibilidad
- [ ] Copias automáticas del proyecto real, supervisión y despliegue

## Versiones futuras

Ranking avanzado, planificación automática, notificaciones push o por WhatsApp, estadísticas avanzadas y clasificación anual.
