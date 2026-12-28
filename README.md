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
| `npx supabase migration up` | Aplica las migraciones nuevas sin borrar los datos locales |
| `npm run db:types` | Regenera los tipos tras una migración |

## Probar el pago con Stripe

Con claves de prueba no se mueve dinero real. Necesitas una cuenta de Stripe y su [herramienta de terminal](https://docs.stripe.com/cli/install), versión 1.51 o posterior.

1. Copia la clave secreta de prueba (`sk_test_...`) en `STRIPE_SECRET_KEY`, dentro de `.env.local`.
2. Ejecuta `stripe login` una vez. Después, con la web en marcha, deja abierto en otra terminal:

   ```bash
   stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed --forward-to http://127.0.0.1:3000/api/stripe/webhook
   ```

3. Copia el `whsec_...` que muestra en `STRIPE_WEBHOOK_SECRET` y reinicia la web.
4. Paga con la tarjeta 4242 4242 4242 4242, una fecha futura y cualquier CVC.

En producción, crea en Stripe un destino de avisos (webhook) hacia `https://tu-dominio/api/stripe/webhook` con esos mismos cuatro eventos y usa su propia clave.

## Conectar un proyecto real de Supabase

1. `npx supabase link` y `npx supabase db push`. Los datos de demostración no se suben.
2. En Authentication, URL Configuration: pon la URL de la web y añade `https://tu-dominio/**` a las redirecciones.
3. En Authentication, Email Templates: copia `supabase/templates/acceso.html` en **Magic Link** y en **Confirm signup**.
4. Configura un servidor SMTP propio (Resend). El de Supabase solo sirve para pruebas.
5. Define en Vercel las variables de `.env.example`.
6. Entra una vez con el correo de la primera persona administradora y ejecuta en el editor SQL:

```sql
insert into public.staff_members (user_id)
select id from auth.users where email = 'correo@de-la-empresa.es';
```
