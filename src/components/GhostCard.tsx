import type { CatalogGhost, EvidenceSlug } from "../domain/types";

const getExcerpt = (text: string, maxLength = 120) => {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength).trimEnd()}...`;
};

export function GhostCard({
  ghost,
  evidenceTitles,
  isPossible,
  isSelected,
  onSelect,
}: {
  ghost: CatalogGhost;
  evidenceTitles: Map<EvidenceSlug, string>;
  isPossible: boolean;
  isSelected: boolean;
  onSelect: (ghost: CatalogGhost) => void;
}) {
  return (
    <article
      className="ghost-card"
      data-possible={isPossible}
      data-selected={isSelected}
      onClick={() => {
        if (isPossible) onSelect(ghost);
      }}
      onKeyDown={(e) => {
        if (isPossible && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect(ghost);
        }
      }}
      role={isPossible ? "button" : undefined}
      tabIndex={isPossible ? 0 : -1}
      aria-disabled={!isPossible}
    >
      <h3 className="ghost-card-name">{ghost.title}</h3>
      <p className="ghost-card-excerpt">{getExcerpt(ghost.behavior)}</p>
      <div className="ghost-card-evidences">
        {ghost.evidences.map((evidence) => (
          <span key={evidence}>{evidenceTitles.get(evidence) ?? evidence}</span>
        ))}
      </div>
    </article>
  );
}
