import { expect, it } from "vitest";
import { areaOf } from "./area";

const user = (isAdmin: boolean, isPlayer: boolean) => ({ id: "1", email: "a@openpadel.test", isAdmin, isPlayer });

it.each([
  ["sin entrar", null, "/acceso"],
  ["quien solo organiza", user(true, false), "/admin"],
  ["quien organiza y juega", user(true, true), "/mi"],
  ["un jugador", user(false, true), "/mi"],
  ["una cuenta sin inscripciones", user(false, false), "/mi"],
])("%s", (_, person, href) => {
  expect(areaOf(person).href).toBe(href);
});
