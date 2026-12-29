import { describe, expect, it } from "vitest";
import { playerInputSchema, publicDisplayName } from "./schema";

const valid = {
  firstName: " Jesús ",
  lastName: "Romero Díaz",
  email: " Jesus@Example.com ",
  phone: "600 00 00 01",
  birthDate: "1990-02-28",
};

describe("datos del jugador", () => {
  it("normaliza correo, teléfono y espacios", () => {
    expect(playerInputSchema.parse(valid)).toEqual({
      firstName: "Jesús",
      lastName: "Romero Díaz",
      email: "jesus@example.com",
      phone: "+34600000001",
      birthDate: "1990-02-28",
    });
  });

  it("respeta los prefijos extranjeros", () => {
    expect(playerInputSchema.parse({ ...valid, phone: "00351 912 345 678" }).phone).toBe("+351912345678");
  });

  it.each([
    ["birthDate", "1990-02-30"],
    ["birthDate", "2999-01-01"],
    ["birthDate", ""],
    ["phone", "123"],
    ["email", "sin-arroba"],
    ["firstName", "  "],
  ])("rechaza %s = '%s'", (field, value) => {
    expect(playerInputSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
  });

  it("el nombre público lleva los apellidos, sin espacios de más", () => {
    expect(publicDisplayName("Jesús", "Romero Díaz")).toBe("Jesús Romero Díaz");
    expect(publicDisplayName(" Ana  María ", " Ávila ")).toBe("Ana María Ávila");
  });
});
