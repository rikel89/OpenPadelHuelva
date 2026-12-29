"use client";

import { useEffect, useRef } from "react";

/** Lista de enlaces en una línea. En pantallas estrechas se desplaza para que se vea el elegido. */
export function ScrollNav({ current, ...props }: { current: string } & React.ComponentProps<"nav">) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !link) return;
    const [box, target] = [nav.getBoundingClientRect(), link.getBoundingClientRect()];
    if (target.left >= box.left && target.right <= box.right) return;
    nav.scrollLeft += target.left - box.left - (box.width - target.width) / 2;
  }, [current]);
  return <nav ref={ref} {...props} />;
}
