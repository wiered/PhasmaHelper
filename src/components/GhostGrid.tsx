import { useMemo, useState } from "react";
import type { Catalog, CatalogGhost } from "../domain/types";
import type { CatalogLoadState } from "../api/catalogClient";
import { GhostCard } from "./GhostCard";

export function GhostGrid({
  catalog,
  catalogState,
  possibleGhostSlugs,
  selectedGhostSlug,
  hideImpossibleGhosts,
  onGhostSelect,
  onRetry,
}: {
  catalog: Catalog;
  catalogState: Extract<CatalogLoadState, { status: "ready" }>;
  possibleGhostSlugs: Set<string>;
  selectedGhostSlug: string | null;
  hideImpossibleGhosts: boolean;
  onGhostSelect: (ghost: CatalogGhost) => void;
  onRetry: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const evidenceTitles = useMemo(
    () => new Map(catalog.evidences.map((e) => [e.slug, e.title] as const)),
    [catalog.evidences],
  );

  const filteredGhosts = useMemo(() => {
    const ghosts = hideImpossibleGhosts
      ? catalog.ghosts.filter((g) => possibleGhostSlugs.has(g.slug))
      : catalog.ghosts;
    if (searchQuery.trim() === "") return ghosts;
    const q = searchQuery.toLowerCase();
    return ghosts.filter((g) => g.title.toLowerCase().includes(q));
  }, [catalog.ghosts, hideImpossibleGhosts, possibleGhostSlugs, searchQuery]);

  const sourceLabel =
    catalogState.source === "server"
      ? "Live"
      : catalogState.source === "cache"
        ? "Cached"
        : "Bundled";

  return (
    <section className="main-workspace">
      <div className="toolbar">
        <input
          className="toolbar-search"
          type="text"
          placeholder="Filter ghosts..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <span className="toolbar-count">
          <strong>{possibleGhostSlugs.size}</strong>/{catalog.ghosts.length} possible
        </span>
        <div className="catalog-pill" data-source={catalogState.source}>
          <span className="catalog-pill-dot" />
          <span>{sourceLabel}{catalogState.stale ? " (stale)" : ""}</span>
          <button type="button" onClick={onRetry}>
            retry
          </button>
        </div>
      </div>
      <div className="ghost-grid">
        {filteredGhosts.map((ghost) => (
          <GhostCard
            key={ghost.slug}
            ghost={ghost}
            evidenceTitles={evidenceTitles}
            isPossible={possibleGhostSlugs.has(ghost.slug)}
            isSelected={selectedGhostSlug === ghost.slug}
            onSelect={onGhostSelect}
          />
        ))}
      </div>
    </section>
  );
}
