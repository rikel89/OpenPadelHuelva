"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UPLOAD_TYPES } from "@/modules/images/limits";
import { shrinkToFit } from "@/modules/images/shrink";

/**
 * Selector de imagen con vista previa. `children` es lo que se ve mientras no se elige otra.
 * `onBusy` avisa mientras se reduce una imagen grande, para no enviarla a medias.
 */
export function ImageField({
  id,
  name,
  label,
  hint,
  error,
  frameClassName,
  onBusy,
  children,
}: {
  id: string;
  name: string;
  label: string;
  hint: string;
  error?: string;
  frameClassName?: string;
  onBusy: (busy: boolean) => void;
  children?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function choose(field: HTMLInputElement) {
    const file = field.files?.[0];
    setProblem(undefined);
    setPreview(null);
    if (!file) return;
    onBusy(true);
    try {
      if (!UPLOAD_TYPES.includes(file.type)) throw new Error("Formato no admitido");
      const ready = await shrinkToFit(file);
      if (ready !== file) {
        const transfer = new DataTransfer();
        transfer.items.add(ready);
        field.files = transfer.files;
      }
      setPreview(URL.createObjectURL(ready));
    } catch {
      field.value = "";
      setProblem("No se ha podido usar ese archivo. Elige una imagen JPG, PNG o WebP más ligera.");
    } finally {
      onBusy(false);
    }
  }

  return (
    <Field name={id} label={label} hint={hint} error={problem ?? error}>
      {(field) => (
        <div className="flex flex-wrap items-center gap-5">
          <div
            className={cn(
              "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white text-center text-sm text-muted-foreground",
              frameClassName,
            )}
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- archivo local, aún sin subir
              <img src={preview} alt="Imagen elegida, sin guardar" className="size-full object-contain" />
            ) : (
              (children ?? "Sin imagen")
            )}
          </div>
          <input
            {...field}
            ref={input}
            name={name}
            type="file"
            accept={UPLOAD_TYPES.join()}
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => choose(event.currentTarget)}
          />
          <Button type="button" variant="outline" onClick={() => input.current?.click()}>
            <ImageUp aria-hidden />
            {preview || children ? "Elegir otra imagen" : "Elegir imagen"}
          </Button>
        </div>
      )}
    </Field>
  );
}
