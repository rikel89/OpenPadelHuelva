"use client";

import { useState } from "react";
import Link from "next/link";
import { placesText } from "@/components/category-places";
import { Field, FieldError } from "@/components/form/field";
import { useFormAction } from "@/components/form/use-form-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ageOn } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PlayerInput } from "@/modules/players/schema";
import { registerPair } from "@/modules/registrations/actions";
import type { PlayerSlot } from "@/modules/registrations/schema";

type Category = { id: string; name: string; priceCents: number; isOpen: boolean; available: number };

const canJoin = (category: Category) => category.isOpen && category.available > 0;

export function PairForm({
  slug,
  idempotencyKey,
  categories,
  selected,
  hasRegulations,
  holdMinutes,
  today,
  me,
}: {
  slug: string;
  idempotencyKey: string;
  categories: Category[];
  selected?: string;
  hasRegulations: boolean;
  holdMinutes: number;
  today: string;
  /** Datos propios de quien ya ha entrado en su cuenta. */
  me?: PlayerInput;
}) {
  const { formProps, errors, message, pending } = useFormAction(registerPair.bind(null, slug));
  const [categoryId, setCategoryId] = useState(selected);
  const category = categories.find((option) => option.id === categoryId && canJoin(option));

  return (
    <form {...formProps} className="grid gap-10 rounded-lg border bg-card p-5 md:p-8">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="priceCents" value={category?.priceCents ?? 0} />

      <section>
        <h2 id="categoria" className="title text-3xl">
          Categoría
        </h2>
        <div
          role="radiogroup"
          aria-labelledby="categoria"
          aria-invalid={errors.categoryId ? true : undefined}
          aria-describedby={errors.categoryId ? "categoryId-error" : undefined}
          tabIndex={-1}
          className="mt-4 grid gap-2 sm:grid-cols-2"
        >
          {categories.map((option) => {
            const enabled = canJoin(option);
            return (
              <label
                key={option.id}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-4 py-3 has-checked:border-blue has-checked:bg-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                  enabled ? "cursor-pointer border-input" : "text-muted-foreground",
                )}
              >
                <input
                  type="radio"
                  name="categoryId"
                  value={option.id}
                  disabled={!enabled}
                  checked={option.id === category?.id}
                  onChange={() => setCategoryId(option.id)}
                  className="size-5 shrink-0 accent-blue outline-none"
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{option.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {enabled && `${formatCents(option.priceCents)}, `}
                    {enabled
                      ? placesText(option.available, option.isOpen).toLowerCase()
                      : placesText(option.available, option.isOpen)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <FieldError id="categoryId-error">{errors.categoryId}</FieldError>
      </section>

      <PlayerFields slot="one" title="Tus datos" errors={errors} today={today} defaults={me} />
      <PlayerFields slot="two" title="Datos de tu pareja" errors={errors} today={today} />

      <Field
        name="notes"
        label="Disponibilidad u observaciones (opcional)"
        hint="Solo las verá la organización."
        error={errors.notes}
      >
        {(field) => <Textarea {...field} maxLength={1000} />}
      </Field>

      <div className="grid gap-5 border-t pt-8">
        <Consent name="acceptTerms" error={errors.acceptTerms}>
          He leído y acepto{" "}
          {hasRegulations && (
            <>
              la{" "}
              <Link href={`/torneos/${slug}#normativa`} target="_blank" className="text-blue underline">
                normativa del torneo
              </Link>{" "}
              y{" "}
            </>
          )}
          la{" "}
          <Link href="/privacidad" target="_blank" className="text-blue underline">
            información de privacidad
          </Link>
          .
        </Consent>
        <Consent name="partnerAgrees" error={errors.partnerAgrees}>
          Mi pareja me ha dado permiso para inscribirla, facilitar sus datos y aceptar lo anterior en su nombre.
        </Consent>

        <div className="mt-2 grid gap-4 sm:flex sm:items-center sm:justify-between sm:gap-8">
          <div>
            <p className="title text-3xl">
              {category ? `${formatCents(category.priceCents)} por pareja` : "Elige una categoría"}
            </p>
            {category?.priceCents !== 0 && (
              <p className="mt-1 text-sm text-muted-foreground">
                Te guardamos la plaza {holdMinutes} minutos para completar el pago.
              </p>
            )}
          </div>
          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
            {pending ? "Reservando…" : category?.priceCents === 0 ? "Inscribir pareja" : "Reservar plaza"}
          </Button>
        </div>
        <p role="alert" className="text-sm font-medium text-destructive empty:hidden">
          {!pending && message}
        </p>
      </div>
    </form>
  );
}

function PlayerFields({
  slot,
  title,
  errors,
  today,
  defaults,
}: {
  slot: PlayerSlot;
  title: string;
  errors: Record<string, string>;
  today: string;
  defaults?: PlayerInput;
}) {
  const [birthDate, setBirthDate] = useState(defaults?.birthDate ?? "");
  const age = birthDate > "1900-01-01" && birthDate <= today ? ageOn(birthDate, today) : null;
  // Los datos de la pareja no son de quien escribe: el navegador no debe rellenarlos con los suyos.
  const autoComplete = (value: string) => (slot === "one" ? value : "off");

  return (
    <fieldset>
      <legend className="title text-3xl">{title}</legend>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <Field name={`${slot}.firstName`} label="Nombre" error={errors[`${slot}.firstName`]}>
          {(field) => (
            <Input
              {...field}
              defaultValue={defaults?.firstName}
              autoComplete={autoComplete("given-name")}
              maxLength={80}
              required
            />
          )}
        </Field>
        <Field name={`${slot}.lastName`} label="Apellidos" error={errors[`${slot}.lastName`]}>
          {(field) => (
            <Input
              {...field}
              defaultValue={defaults?.lastName}
              autoComplete={autoComplete("family-name")}
              maxLength={120}
              required
            />
          )}
        </Field>
        <Field
          name={`${slot}.email`}
          label="Correo electrónico"
          hint={slot === "one" ? "Con él entrarás en tu cuenta." : "El suyo propio: con él entrará en su cuenta."}
          error={errors[`${slot}.email`]}
        >
          {(field) => (
            <Input
              {...field}
              type="email"
              inputMode="email"
              defaultValue={defaults?.email}
              autoComplete={autoComplete("email")}
              required
            />
          )}
        </Field>
        <Field name={`${slot}.phone`} label="Teléfono móvil" error={errors[`${slot}.phone`]}>
          {(field) => (
            <Input
              {...field}
              type="tel"
              defaultValue={defaults?.phone}
              autoComplete={autoComplete("tel")}
              required
            />
          )}
        </Field>
        <Field
          name={`${slot}.birthDate`}
          label="Fecha de nacimiento"
          hint={age === null ? undefined : `${age} ${age === 1 ? "año" : "años"}`}
          error={errors[`${slot}.birthDate`]}
        >
          {(field) => (
            <Input
              {...field}
              type="date"
              max={today}
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
              autoComplete={autoComplete("bday")}
              required
            />
          )}
        </Field>
      </div>
    </fieldset>
  );
}

function Consent({ name, error, children }: { name: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer gap-3 leading-relaxed">
        <input
          type="checkbox"
          name={name}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-error` : undefined}
          className="mt-0.5 size-5 shrink-0 accent-blue"
        />
        <span>{children}</span>
      </label>
      <FieldError id={`${name}-error`}>{error}</FieldError>
    </div>
  );
}
