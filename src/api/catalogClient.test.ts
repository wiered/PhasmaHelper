import { describe, expect, it, vi } from "vitest";
import bundledCatalog from "../data/bundledCatalog.json";
import { validateCatalog } from "../domain/catalog";
import type { Catalog } from "../domain/types";
import { loadCatalog, type CatalogCache } from "./catalogClient";

const validCatalog = validateCatalog(bundledCatalog);

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const cacheWith = (initial: unknown | null): CatalogCache & { saved: Catalog[] } => {
  const saved: Catalog[] = [];
  return {
    saved,
    async load() {
      return initial;
    },
    async save(catalog) {
      saved.push(catalog);
    },
  };
};

describe("catalog client", () => {
  it("validates, normalizes, sorts, and caches a 200 catalog response", async () => {
    const unsorted = {
      ...validCatalog,
      evidences: [...validCatalog.evidences].reverse(),
      ghosts: [...validCatalog.ghosts].reverse(),
      cursed_items: [...validCatalog.cursed_items].reverse(),
      prestige_levels: [...validCatalog.prestige_levels].reverse(),
    };
    const cache = cacheWith(null);

    const result = await loadCatalog({
      baseUrl: "https://example.test/api",
      fetcher: vi.fn(async () => response(unsorted)),
      cache,
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.source).toBe("server");
      expect(result.stale).toBe(false);
      expect(result.catalog.evidences[0].sort_order).toBe(0);
      expect(result.catalog.prestige_levels[0].level).toBe(1);
    }
    expect(cache.saved).toHaveLength(1);
  });

  it("returns empty state for an uninitialized catalog 404", async () => {
    const result = await loadCatalog({
      fetcher: vi.fn(async () =>
        response({ detail: "Catalog is not initialized" }, 404),
      ),
      cache: cacheWith(validCatalog),
    });

    expect(result).toEqual({
      status: "empty",
      message: "Catalog is not initialized",
    });
  });

  it("uses valid cached catalog on network failure", async () => {
    const result = await loadCatalog({
      fetcher: vi.fn(async () => {
        throw new Error("offline");
      }),
      cache: cacheWith(validCatalog),
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.source).toBe("cache");
      expect(result.stale).toBe(true);
    }
  });

  it("uses bundled catalog on network failure without cache", async () => {
    const result = await loadCatalog({
      fetcher: vi.fn(async () => {
        throw new Error("offline");
      }),
      cache: cacheWith(null),
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.source).toBe("bundled");
      expect(result.catalog.ghosts.length).toBeGreaterThan(0);
    }
  });

  it("validates the bundled catalog with the normal validation path", () => {
    expect(validateCatalog(bundledCatalog).ghosts.length).toBeGreaterThan(0);
  });

  it("rejects invalid server shape and does not overwrite cache", async () => {
    const cache = cacheWith(validCatalog);

    const result = await loadCatalog({
      fetcher: vi.fn(async () => response({ version: 1 })),
      cache,
    });

    expect(cache.saved).toHaveLength(0);
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.source).toBe("cache");
    }
  });

  it("keeps the live catalog when cache saving fails", async () => {
    const cache: CatalogCache = {
      async load() {
        return null;
      },
      async save() {
        throw new Error("disk full");
      },
    };

    const result = await loadCatalog({
      fetcher: vi.fn(async () => response(validCatalog)),
      cache,
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.source).toBe("server");
      expect(result.stale).toBe(false);
    }
  });

  it("does not fall back to bundled catalog for explicit uninitialized 404", async () => {
    const result = await loadCatalog({
      fetcher: vi.fn(async () =>
        response({ detail: "Catalog is not initialized" }, 404),
      ),
      cache: cacheWith(null),
    });

    expect(result.status).toBe("empty");
  });
});
