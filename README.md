# Open Pádel Tour

Plataforma de gestión de torneos de pádel de Open Pádel Huelva: web pública, inscripción por parejas, área del jugador y administración.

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

La web queda en http://127.0.0.1:3000. El acceso es por enlace: escribe uno de estos correos y abre el mensaje en http://127.0.0.1:54324.

| Cuenta | Permisos |
| --- | --- |
| `admin@openpadel.test` | Administración |
| `jugador@openpadel.test` | Jugador con pareja y partido |

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm test` | Pruebas de reglas, sin base de datos |
| `npm run test:db` | Pruebas de integridad y permisos contra Supabase local |
| `npm run lint` / `npm run typecheck` | Análisis estático y tipos |
| `npm run db:reset` | Recrea la base local con los datos de demostración |
| `npm run db:demo` | Añade los datos para enseñar la aplicación (ver abajo) |
| `npx supabase migration up` | Aplica las migraciones nuevas sin borrar los datos locales |
| `npm run db:types` | Regenera los tipos tras una migración |

## Datos para una demostración

`npm run db:demo` añade a la base local tres torneos ficticios, sin borrar lo que ya haya: el Open de Invierno a medias, el Open Costa de la Luz con la inscripción abierta y el Torneo de Otoño terminado. El primero termina hoy; para otro día, `npm run db:demo -- 2026-12-30`.

Al repetirlo, esos tres torneos vuelven al punto de partida y se pierde lo que se haya hecho en ellos. La 2ª masculina del Open de Invierno queda sin sortear, para hacerlo en directo, y `jugador@openpadel.test` tiene una final pendiente.

## Avisos por correo

En local llegan todos al buzón de pruebas, http://127.0.0.1:54324, y no sale ninguno real. En `/admin/avisos` se ve qué se ha enviado y se reintenta lo que haya fallado.

Se envían al guardar cada cambio. Para que los fallidos se reintenten solos, define `CRON_SECRET` y programa una tarea cada pocos minutos, por ejemplo con Supabase Cron, que llame a `GET /api/avisos` con la cabecera `Authorization: Bearer <CRON_SECRET>`.

El plan gratuito de Resend admite 100 correos al día, y publicar los cuadros de un torneo completo puede superar esa cifra: son dos correos por pareja.

## Conectar un proyecto real de Supabase

1. `npx supabase link` y `npx supabase db push`. Los datos de demostración no se suben.
2. En Authentication, URL Configuration: pon la URL de la web y añade `https://tu-dominio/**` a las redirecciones.
3. En Authentication, Email Templates: copia `supabase/templates/acceso.html` en **Magic Link** y en **Confirm signup**.
4. Configura un servidor SMTP propio (Resend). El de Supabase solo sirve para pruebas.
5. Define en Vercel las variables de `.env.example`.
   Para los avisos a los jugadores: `RESEND_API_KEY` (basta con permiso de envío), `EMAIL_FROM` y, si quieres recibir las respuestas, `EMAIL_REPLY_TO`.
6. Entra una vez con el correo de la primera persona administradora y ejecuta en el editor SQL:

```sql
insert into public.staff_members (user_id)
select id from auth.users where email = 'correo@de-la-empresa.es';
```
