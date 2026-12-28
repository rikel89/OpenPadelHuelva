"use client";

import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Select } from "@/components/ui/select";
import { swapPairs } from "@/modules/competition/actions";

export function SwapForm({ drawId, pairs }: { drawId: string; pairs: { id: string; name: string }[] }) {
  const { formProps, errors, message, pending, saved } = useFormAction(swapPairs.bind(null, drawId));
  return (
    <form {...formProps} className="grid gap-4 border-t p-5 sm:grid-cols-2">
      <p className="text-sm text-muted-foreground sm:col-span-2">
        Las dos parejas se cambian el sitio. El cambio queda anotado, porque ya no es el resultado del sorteo.
      </p>
      {(["one", "two"] as const).map((name) => (
        <Field key={name} name={name} label={name === "one" ? "Pareja" : "Cambiar por"} error={errors[name]}>
          {(field) => (
            <Select {...field} defaultValue="">
              <option value="">Elige una pareja</option>
              {pairs.map((pair) => (
                <option key={pair.id} value={pair.id}>
                  {pair.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ))}
      <div className="sm:col-span-2">
        <FormFooter label="Intercambiar" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
