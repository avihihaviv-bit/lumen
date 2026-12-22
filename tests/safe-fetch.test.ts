import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { __test } from "@/server/safe-fetch";

describe("safe fetch", () => {
  it("refuses internal addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "100.64.0.1"]) expect(__test.privateAddress(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "142.250.75.14", "2a00:1450:4001::200e"]) expect(__test.privateAddress(ip)).toBe(false);
  });
});
