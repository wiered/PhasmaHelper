import { invoke } from "@tauri-apps/api/core";
import type { Catalog } from "../domain/types";
import type { CatalogCache } from "./catalogClient";

export const tauriCatalogCache: CatalogCache = {
  async load() {
    return invoke<unknown | null>("load_catalog_cache");
  },
  async save(catalog: Catalog) {
    await invoke("save_catalog_cache", { catalog });
  },
};
