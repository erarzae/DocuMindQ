import { statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC_PREFIX = "@/";
const EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function withExtension(url) {
  const path = fileURLToPath(url);

  if (isFile(path)) {
    return url;
  }

  for (const extension of EXTENSIONS) {
    const candidate = `${path}${extension}`;
    if (isFile(candidate)) {
      return pathToFileURL(candidate);
    }
  }

  return null;
}

/**
 * Test-only resolver for the tsconfig `@/*` alias and extensionless
 * TypeScript imports. It deliberately ignores CommonJS resolution inside
 * node_modules.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(SRC_PREFIX)) {
      const url = new URL(
        `../src/${specifier.slice(SRC_PREFIX.length)}`,
        import.meta.url,
      );
      const resolved = withExtension(url);
      return nextResolve(resolved?.href ?? url.href, context);
    }

    const parentURL = context.parentURL ?? "";
    if (
      specifier.startsWith(".") &&
      /\.(ts|tsx)$/.test(parentURL)
    ) {
      const url = new URL(specifier, parentURL);
      const resolved = withExtension(url);
      if (resolved) {
        return nextResolve(resolved.href, context);
      }
    }

    return nextResolve(specifier, context);
  },
});
