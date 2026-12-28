import { describe, expect, it } from "vitest";
import { clientKey, clientNetwork } from "./client-key";

describe("clientNetwork", () => {
  it("usa la primera dirección IPv4", () => {
    expect(clientNetwork("203.0.113.7, 10.0.0.1")).toBe("203.0.113.7");
    expect(clientNetwork("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("agrupa las direcciones IPv6 de una misma conexión", () => {
    const home = clientNetwork("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
    expect(home).toBe("2001:db8:1:2::/64");
    expect(clientNetwork("2001:0DB8:1:2::1")).toBe(home);
    expect(clientNetwork("2001:db8:1:3::1")).not.toBe(home);
    expect(clientNetwork("::1")).toBe("0:0:0:0::/64");
  });

  it("sin una dirección válida, todas comparten el mismo límite", () => {
    for (const value of [null, "", "no-es-una-ip"]) expect(clientNetwork(value)).toBe("desconocida");
  });
});

it("el código depende de la clave y no contiene la dirección", () => {
  const key = clientKey("203.0.113.7", "a");
  expect(key).toMatch(/^[0-9a-f]{64}$/);
  expect(clientKey("203.0.113.7", "a")).toBe(key);
  expect(clientKey("203.0.113.7", "b")).not.toBe(key);
});
