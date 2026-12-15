import { describe, expect, it } from "vitest";
import { STAFF_PERMISSIONS, can } from "./staffPermissions";

describe("staff permissions", () => {
  it("treats unknown / not-yet-loaded permissions as allowed (backend still enforces)", () => {
    expect(can(null, "REFUND")).toBe(true);
    expect(can({}, "REFUND")).toBe(true);
  });

  it("blocks only permissions explicitly turned off", () => {
    const perms = { REFUND: false, COLLECT_PAYMENT: true };
    expect(can(perms, "REFUND")).toBe(false);
    expect(can(perms, "COLLECT_PAYMENT")).toBe(true);
  });

  it("matches the backend permission keys", () => {
    expect(STAFF_PERMISSIONS.map((p) => p.key)).toEqual([
      "GATE_OPERATE", "COLLECT_PAYMENT", "REFUND", "HANDLE_EXCEPTION", "HANDLE_REQUEST",
    ]);
  });
});
