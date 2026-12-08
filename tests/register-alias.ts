import Module from "node:module";
import path from "node:path";

type ResolveFilename = (
  request: string,
  parent: unknown,
  isMain: boolean,
  options: unknown
) => string;

const mod = Module as unknown as { _resolveFilename: ResolveFilename };
const originalResolve = mod._resolveFilename;
const srcRoot = path.resolve(__dirname, "..", "src");

mod._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const mapped = path.join(srcRoot, request.slice(2));
    return originalResolve.call(this, mapped, parent, isMain, options);
  }
  return originalResolve.call(this, request, parent, isMain, options);
};
