import type { EvidenceSlug, EvidenceState } from "../domain/types";

const getEvidenceInitials = (title: string) =>
  title
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

export function EvidenceTile({
  title,
  slug,
  state,
  isEnabled,
  onClick,
}: {
  title: string;
  slug: EvidenceSlug;
  state: EvidenceState;
  isEnabled: boolean;
  onClick: (slug: EvidenceSlug) => void;
}) {
  return (
    <button
      className="evidence-tile"
      data-state={state}
      disabled={!isEnabled}
      onClick={() => onClick(slug)}
      title={title}
      type="button"
    >
      <span className="evidence-tile-initials">{getEvidenceInitials(title)}</span>
      <span className="evidence-tile-label">{title}</span>
    </button>
  );
}
