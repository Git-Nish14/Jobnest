import { describe, expect, it } from "vitest";
import { readProductionCssPaths } from "../mobile-browser/next-production-css";

describe("Next production CSS manifests", () => {
  it("reads the JSON assignment emitted by earlier Next builds", () => {
    const source = 'globalThis.__RSC_MANIFEST = {};\nglobalThis.__RSC_MANIFEST["/(public)/page"] = {"entryCSSFiles":{"[project]/web/app/(public)/page":[{"path":"static/chunks/public.css","inlined":false}]}};';
    expect(readProductionCssPaths(source, "(public)")).toEqual(["static/chunks/public.css"]);
  });

  it("reads Next 16.5 shared tables without executing the manifest or unused calls", () => {
    const source = `(() => {
      throw new Error("must never execute");
      const p0 = "static/chunks/";
      const s = [p0 + "global.css", p0 + "public.css"];
      const l = [unrelatedCall(), [{path: s[0], inlined: false}, {path: s[1], inlined: false}]];
      const m = {entryCSSFiles: {"[project]/web/app/(public)/page": l[1]}};
      (globalThis.__RSC_MANIFEST ??= {})["/(public)/page"] = m;
    })();`;
    expect(readProductionCssPaths(source, "(public)")).toEqual(["static/chunks/global.css", "static/chunks/public.css"]);
  });

  it("rejects executable expressions in CSS entries", () => {
    expect(() => readProductionCssPaths('const m = {entryCSSFiles: {"/app/(public)/page": getFiles()}};', "(public)"))
      .toThrow("Unsupported static CSS data");
  });

  it("fails visibly when the route entry is absent", () => {
    expect(() => readProductionCssPaths('const m = {entryCSSFiles: {}};', "(public)"))
      .toThrow("Missing production CSS entry");
  });

  it.each(["../outside.css", "static/../outside.css", "static/chunks/script.js"])("rejects invalid build asset paths: %s", file => {
    expect(() => readProductionCssPaths(`const m = {entryCSSFiles: {"/app/(public)/page": [{path: ${JSON.stringify(file)}}]}};`, "(public)"))
      .toThrow("Invalid production CSS paths");
  });
});
