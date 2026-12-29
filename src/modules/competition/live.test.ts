import { expect, it } from "vitest";
import { liveUpdates } from "./live";

it("escucha una sola vez cada torneo que se puede estar jugando", () => {
  const { tournamentIds } = liveUpdates([
    { id: "b", status: "in_progress" },
    { id: "a", status: "published" },
    { id: "b", status: "in_progress" },
    { id: "c", status: "finished" },
    { id: "d", status: "cancelled" },
    { id: "e", status: "archived" },
    { id: "f", status: "draft" },
  ]);
  expect(tournamentIds).toEqual(["a", "b"]);
});
