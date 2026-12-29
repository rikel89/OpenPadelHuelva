# Open Pádel Huelva

Plataforma de gestión de torneos de pádel: web pública, inscripción por parejas, área del jugador y administración.

- [Arquitectura y modelo de datos](docs/ARCHITECTURE.md)
- [Decisiones pendientes](PENDING_DECISIONS.md)
- [Plan de desarrollo](ROADMAP.md)

## Puesta en marcha

Necesitas Node 22 o posterior y Docker.

```bash
npm install
npm run db:start            # Supabase local con migraciones y datos ficticios
cp .env.example .env.local  # completa las claves publicable y secreta: npx supabase status
npm run dev
```

La web queda en http://127.0.0.1:3000. Se entra con correo y contraseña. La de estas dos cuentas es `padel-local-2026`, y solo existen en la base local:

| Cuenta | Permisos |
| --- | --- |
| `admin@openpadel.test` | Administración |
| `jugador@openpadel.test` | Jugador con pareja y partido |

En una base local creada antes de este cambio, esas cuentas no tienen contraseña: pulsa «Crear contraseña» y abre el mensaje en http://127.0.0.1:54324.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm test` | Pruebas de reglas, sin base de datos |
| `npm run test:db` | Pruebas de integridad y permisos contra Supabase local |
| `npm run test:e2e` | Recorridos completos en navegador, con accesibilidad (ver abajo) |
| `npm run lint` / `npm run typecheck` | Análisis estático y tipos |
| `npm run db:reset` | Recrea la base local con los datos de demostración |
| `npm run db:demo` | Añade los datos para enseñar la aplicación (ver abajo) |
| `npx supabase migration up` | Aplica las migraciones nuevas sin borrar los datos locales |
| `npm run db:backup` / `npm run db:restore` | Copia de seguridad y recuperación (ver abajo) |
| `npm run perf:load` / `npm run perf:measure` | Mide la aplicación con muchos datos (ver abajo) |
| `npm run db:types` | Regenera los tipos tras una migración |

## Datos para una demostración

`npm run db:demo` añade a la base local tres torneos ficticios, sin borrar lo que ya haya: el Open de Invierno a medias, el Open Costa de la Luz con la inscripción abierta y el Torneo de Otoño terminado. El primero termina hoy; para otro día, `npm run db:demo -- 2026-12-30`.

Al repetirlo, esos tres torneos vuelven al punto de partida y se pierde lo que se haya hecho en ellos. La 2ª masculina del Open de Invierno queda sin sortear, para hacerlo en directo, y `jugador@openpadel.test` tiene una final pendiente.

## Recorridos en navegador

`npm run test:e2e` prueba la aplicación como la usarían un jugador y la organización, en ordenador y en móvil, y revisa en cada pantalla la accesibilidad (WCAG 2.2 AA). Necesita la base local con `npm run db:demo`. La primera vez hay que instalar el navegador con `npx playwright install chromium`.

Crea torneos, clubes y jugadores ficticios que se quedan en la base local. No lo uses en una base preparada para una demostración; para limpiarla, `npm run db:reset`. Se niega a funcionar con una base que no sea local.

## Avisos por correo

En local llegan todos al buzón de pruebas, http://127.0.0.1:54324, y no sale ninguno real. En `/admin/avisos` se ve qué se ha enviado y se reintenta lo que haya fallado.

Todos llevan los teléfonos de la organización, que se indican en `CONTACT_PHONES` separados por comas. No se escriben en el código porque el repositorio es público.

Se envían al guardar cada cambio. Para que los fallidos se reintenten solos, define `CRON_SECRET` y programa una tarea cada pocos minutos, por ejemplo con Supabase Cron, que llame a `GET /api/avisos` con la cabecera `Authorization: Bearer <CRON_SECRET>`.

El plan gratuito de Resend admite 100 correos al día, y publicar los cuadros de un torneo completo puede superar esa cifra: son dos correos por pareja.

## Copias de seguridad

`npm run db:backup` guarda todos los datos de la base local en un archivo de `copias/`, con los carteles y las cuentas de acceso. Con `-- --remote` copia el proyecto conectado con `npx supabase link`. Necesita Docker.

**El archivo lleva datos personales sin cifrar.** Git lo ignora: no lo subas al repositorio, que es público, y guárdalo en un sitio privado fuera del ordenador. Haz una copia antes de cada torneo, al terminarlo y antes de aplicar migraciones al proyecto real.

Para recuperarla hace falta una base con las tablas creadas y sin datos. Si ya tiene algo, el programa se detiene sin tocar nada.

- **En local.** `npx supabase db reset --no-seed` **borra la base local**. Después, `npm run db:restore -- copias/archivo.sql.gz`.
- **En Supabase.** Crea un proyecto nuevo, conéctalo y ejecuta `npx supabase db push`. Pon su cadena de conexión (Connect, Session pooler) en la variable `RESTORE_DATABASE_URL` y ejecuta el mismo comando. Después cambia las variables de la web para que use ese proyecto y repite los pasos 2 a 4 del apartado siguiente. Este camino está sin ensayar: hazlo una vez antes de abrir inscripciones reales.

Las sesiones abiertas no se copian: tras recuperar, cada persona vuelve a entrar con su contraseña.

## Medir el rendimiento

`npm run db:demo` y `npm run perf:load -- --llenar` llenan la base local con 61 torneos y unos 3.000 jugadores ficticios. Con la aplicación compilada y en marcha (`npm run build` y `npm start`), `npm run perf:measure` mide las páginas. Para quitar esos datos hay que recrear la base con `npm run db:reset`, que borra todo lo local.

## Web de pruebas

https://open-padel-huelva.vercel.app se actualiza sola con cada cambio en `main`. Usa el proyecto de Supabase `open-padel-huelva-ue`, en París. Las migraciones nuevas no se aplican solas: hay que ejecutarlas en ese proyecto antes de subir el código que las necesita.

`TEST_SITE=1` muestra en todas las páginas que es de pruebas y pide a los buscadores que no la incluyan. Al abrir inscripciones reales, quita esa variable en Vercel y vuelve a desplegar.

## Conectar un proyecto real de Supabase

1. `npx supabase link` y `npx supabase db push`. Los datos de demostración no se suben.
2. En Authentication, URL Configuration: pon la URL de la web y añade `https://tu-dominio/**` a las redirecciones.
3. Configura un servidor SMTP propio (Resend). El de Supabase solo sirve para pruebas: escribe únicamente a los miembros de la organización de Supabase y envía muy pocos correos por hora.
4. En Authentication, Email Templates: copia `supabase/templates/acceso.html` en **Magic Link** y en **Confirm signup**. Es el correo para crear o recuperar la contraseña. El plan gratuito no lo permite sin SMTP propio. Hasta entonces se usa el correo de Supabase, y el enlace solo vale en el navegador desde el que se pidió.
5. En Authentication, Sign In / Providers, Email: pon 8 como longitud mínima de la contraseña y exige letras y números.
6. Define en Vercel las variables de `.env.example`.
   Para los avisos a los jugadores: `RESEND_API_KEY` (basta con permiso de envío), `EMAIL_FROM`, `CONTACT_PHONES` y, si quieres recibir las respuestas, `EMAIL_REPLY_TO`.
7. Crea la cuenta de la primera persona administradora en Authentication, Users, **Add user**, con su contraseña y **Auto Confirm User** marcado. Después ejecuta en el editor SQL:

```sql
insert into public.staff_members (user_id)
select id from auth.users where email = 'correo@de-la-empresa.es';
```

Para añadir a otra persona, primero crea su contraseña, desde ahí o desde «Crear contraseña» en la web, y después recibe el permiso. No hay registro de administradores.

**No ejecutes `supabase/seed.sql` en un proyecto real:** crea una cuenta de administración con una contraseña que es pública.
