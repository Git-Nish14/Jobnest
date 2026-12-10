import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import ts from "typescript";

/** Read only static CSS data, including Next 16.5's shared string/array tables. */
export function readProductionCssPaths(source: string, route: string): string[] {
  const ast = ts.createSourceFile("manifest.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const bindings = new Map<string, ts.Expression>();
  let cssEntries: ts.ObjectLiteralExpression | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      bindings.set(node.name.text, node.initializer);
    }
    if (ts.isPropertyAssignment(node) && node.name.getText(ast).replaceAll('"', "") === "entryCSSFiles"
      && ts.isObjectLiteralExpression(node.initializer)) cssEntries = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(ast);

  const resolving = new Set<string>();
  function read(node: ts.Expression): unknown {
    if (ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return ts.isNumericLiteral(node) ? Number(node.text) : node.text;
    if (ts.isIdentifier(node)) {
      const value = bindings.get(node.text);
      if (value && !resolving.has(node.text)) {
        resolving.add(node.text);
        try { return read(value); } finally { resolving.delete(node.text); }
      }
    }
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const table = bindings.get(node.expression.text);
      const index = read(node.argumentExpression);
      // Resolve only the requested table entry; other entries may contain calls.
      if (table && ts.isArrayLiteralExpression(table) && typeof index === "number" && table.elements[index]) {
        return read(table.elements[index] as ts.Expression);
      }
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = read(node.left), right = read(node.right);
      if (typeof left === "string" && typeof right === "string") return left + right;
    }
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(element => read(element as ts.Expression));
    if (ts.isObjectLiteralExpression(node)) {
      const file = node.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText(ast).replaceAll('"', "") === "path");
      if (file && ts.isPropertyAssignment(file)) return read(file.initializer);
    }
    throw new Error("Unsupported static CSS data in Next client manifest");
  }

  const entry = cssEntries?.properties.find(property => ts.isPropertyAssignment(property)
    && ts.isStringLiteral(property.name) && property.name.text.endsWith(`/app/${route}/page`));
  if (!entry || !ts.isPropertyAssignment(entry)) throw new Error(`Missing production CSS entry for ${route}`);
  const files = read(entry.initializer);
  if (!Array.isArray(files) || !files.length || !files.every(file => typeof file === "string" && /^static\/[^\\]*\.css$/.test(file) && !file.split("/").includes(".."))) {
    throw new Error(`Invalid production CSS paths for ${route}`);
  }
  return files;
}

/** Serve Next's emitted CSS verbatim: do not run it through Vite or PostCSS. */
export function nextProductionCss(webRoot: string): Plugin {
  const buildRoot = path.join(webRoot, ".next");
  const routes = ["(dashboard)/applications", "(dashboard)/applications/[id]/edit", "(public)"];
  const files = new Map<string, string>();

  for (const route of routes) {
    const filename = path.join(buildRoot, "server/app", route, "page_client-reference-manifest.js");
    let source: string;
    try { source = readFileSync(filename, "utf8"); }
    catch { throw new Error("Production CSS tests require a current Next build. Run npm run build first."); }
    for (const file of readProductionCssPaths(source, route)) {
      if (!files.has(file)) files.set(file, readFileSync(path.join(buildRoot, file), "utf8"));
    }
  }

  const compiledCss = [...files.values()].join("\n");
  const prefix = "/__next-production-css/";
  const virtualPrefix = "\0next-production-style:";

  return {
    name: "next-production-css-fixture",
    enforce: "pre",
    resolveId(source, importer) {
      if (!source.endsWith(".css")) return;
      const filename = source.startsWith(".") && importer ? path.resolve(path.dirname(importer), source) : source;
      return `${virtualPrefix}${encodeURIComponent(filename)}.js`;
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) return;
      const source = decodeURIComponent(id.slice(virtualPrefix.length, -3));
      if (!source.endsWith(".module.css")) return "export default {};";
      const stem = path.basename(source, ".css").replaceAll(".", "-");
      const escapedStem = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const selector = new RegExp(`\\.(${escapedStem}__[A-Za-z0-9_-]+?__([A-Za-z][A-Za-z0-9_-]*))`, "g");
      const tokens: Record<string, string> = {};
      for (const match of compiledCss.matchAll(selector)) tokens[match[2]] = match[1];
      // Newer Turbopack builds emit hash_local instead of filename__hash__local.
      // Identify a namespace by its complete set of local classes; never guess
      // from a shared name such as "card" or regenerate the production CSS.
      if (!Object.keys(tokens).length) {
        const localCss = readFileSync(source, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/:global\([^)]*\)/g, "");
        const locals = new Set([...localCss.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((match) => match[1]));
        const candidates = new Map<string, Record<string, string>>();
        for (const local of locals) {
          const scoped = new RegExp(`\\.([\\w-]+)_${local}(?![\\w-])`, "g");
          for (const match of compiledCss.matchAll(scoped)) {
            const candidate = candidates.get(match[1]) ?? {};
            candidate[local] = `${match[1]}_${local}`;
            candidates.set(match[1], candidate);
          }
        }
        const matches = [...candidates.values()].filter((candidate) => Object.keys(candidate).length === locals.size);
        if (matches.length === 1) Object.assign(tokens, matches[0]);
      }
      if (!Object.keys(tokens).length) throw new Error(`No compiled CSS module tokens found for ${source}; rebuild Next.`);
      return `export default ${JSON.stringify(tokens)};`;
    },
    transformIndexHtml() {
      return [
        { tag: "meta", attrs: { name: "mobile-fixture-css", content: "next-production-build" } },
        ...[...files.keys()].map((file) => ({ tag: "link", attrs: { rel: "stylesheet", href: `${prefix}${file}`, "data-next-build-css": "true" } })),
      ];
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = request.url?.split("?")[0];
        if (!pathname?.startsWith(prefix)) return next();
        const relative = pathname.slice(prefix.length);
        const css = files.get(relative);
        if (css !== undefined) {
          response.setHeader("Content-Type", "text/css; charset=utf-8");
          response.end(css);
          return;
        }
        // Next font URLs are relative to the emitted CSS chunks.
        if (/^static\/media\/[A-Za-z0-9_.-]+\.(woff2?|ttf)$/.test(relative)) {
          try {
            response.setHeader("Content-Type", relative.endsWith("woff2") ? "font/woff2" : "application/octet-stream");
            response.end(readFileSync(path.join(buildRoot, relative)));
            return;
          } catch { /* A missing asset must fail visibly, not fall back to source CSS. */ }
        }
        response.statusCode = 404;
        response.end("Unknown Next build asset");
      });
    },
  };
}
