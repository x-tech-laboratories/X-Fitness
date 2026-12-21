import { describe, expect, it, vi } from "vitest";

import { conformance_findings, read_only_findings } from "@x-tech-laboratories/x-app/app/conformance";

import { app } from "../src/shared/store.ts";

describe("the Application Standard", () => {
  it("finds nothing in the app's description", () => {
    expect(conformance_findings(app)).toEqual([]);
  });

  it("changes nothing in a call named as a read", async () => {
    // Keep external catalogue lookups offline so read-only checks never hit the network.
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    try {
      expect(await read_only_findings(app)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
