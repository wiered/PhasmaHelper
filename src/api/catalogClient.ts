import bundledCatalog from "../data/bundledCatalog.json";
import { CatalogValidationError, validateCatalog } from "../domain/catalog";
import type { Catalog, CatalogSource } from "../domain/types";

export type CatalogCache = {
  load(): Promise<unknown | null>;
  save(catalog: Catalog): Promise<void>;
};

export type CatalogLoadState =
  | {
      status: "ready";
      catalog: Catalog;
      source: CatalogSource;
      stale: boolean;
    }
  | {
      status: "empty";
      message: string;
    }
  | {
      status: "error";
      message: string;
    };

export type CatalogClientOptions = {
  baseUrl?: string;
  fetcher?: typeof fetch;
  cache?: CatalogCache;
};

const defaultBaseUrl = (import.meta.env.VITE_CATALOG_API_URL ?? "").trim();

const joinUrl = (baseUrl: string, path: string) => {
  if (baseUrl.length === 0) {
    return path;
  }
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
};

const isUninitializedCatalogResponse = async (response: Response) => {
  if (response.status !== 404) {
    return false;
  }

  try {
    const body = (await response.clone().json()) as { detail?: unknown };
    return body.detail === "Catalog is not initialized";
  } catch {
    return false;
  }
};

const loadCachedCatalog = async (cache?: CatalogCache) => {
  if (cache === undefined) {
    return null;
  }

  const cached = await cache.load();
  return cached === null ? null : validateCatalog(cached);
};

const loadBundledCatalog = () => validateCatalog(bundledCatalog);

const saveCatalogToCache = async (cache: CatalogCache | undefined, catalog: Catalog) => {
  if (cache === undefined) {
    return;
  }

  try {
    await cache.save(catalog);
  } catch {
    // A cache write failure should not hide a valid live catalog response.
  }
};

const loadFallbackCatalog = async (
  cache: CatalogCache | undefined,
): Promise<CatalogLoadState> => {
  try {
    const cached = await loadCachedCatalog(cache);
    if (cached !== null) {
      return { status: "ready", catalog: cached, source: "cache", stale: true };
    }
  } catch {
    // Invalid cache is ignored so the immutable bundled catalog can be tried.
  }

  try {
    return {
      status: "ready",
      catalog: loadBundledCatalog(),
      source: "bundled",
      stale: true,
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Unable to load any catalog source",
    };
  }
};

export const loadCatalog = async (
  options: CatalogClientOptions = {},
): Promise<CatalogLoadState> => {
  const fetcher = options.fetcher ?? fetch;
  const baseUrl = options.baseUrl ?? defaultBaseUrl;

  try {
    const response = await fetcher(joinUrl(baseUrl, "/catalog"));

    if (await isUninitializedCatalogResponse(response)) {
      return {
        status: "empty",
        message: "Catalog is not initialized",
      };
    }

    if (!response.ok) {
      throw new Error(`Catalog request failed with status ${response.status}`);
    }

    const catalog = validateCatalog(await response.json());
    await saveCatalogToCache(options.cache, catalog);
    return { status: "ready", catalog, source: "server", stale: false };
  } catch (error) {
    if (error instanceof CatalogValidationError) {
      return loadFallbackCatalog(options.cache);
    }
    return loadFallbackCatalog(options.cache);
  }
};
