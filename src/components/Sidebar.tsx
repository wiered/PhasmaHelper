import type {
  CatalogEvidence,
  Difficulty,
  EvidenceSelection,
  EvidenceSlug,
} from "../domain/types";
import { EvidenceTile } from "./EvidenceTile";

const difficulties: Array<{
  id: Difficulty;
  label: string;
  shortLabel: string;
  tone: string;
}> = [
  { id: "amateur", label: "Amateur", shortLabel: "A", tone: "#4ade80" },
  { id: "intermediate", label: "Intermediate", shortLabel: "I", tone: "#fbbf24" },
  { id: "professional", label: "Professional", shortLabel: "P", tone: "#fb923c" },
  { id: "nightmare", label: "Nightmare", shortLabel: "N", tone: "#a78bfa" },
  { id: "insane", label: "Insane", shortLabel: "X", tone: "#f87171" },
];

export type DetailView =
  | { kind: "ghost"; slug: string }
  | { kind: "cursed-items" }
  | { kind: "cursed-item"; slug: string }
  | { kind: "prestige" }
  | { kind: "settings" };

export function Sidebar({
  evidences,
  enabledEvidences,
  selection,
  confirmedCount,
  difficulty,
  activeView,
  isOpen,
  onEvidenceClick,
  onDifficultyChange,
  onViewChange,
  onReset,
}: {
  evidences: CatalogEvidence[];
  enabledEvidences: Set<EvidenceSlug>;
  selection: EvidenceSelection;
  confirmedCount: number;
  difficulty: Difficulty;
  activeView: DetailView | null;
  isOpen: boolean;
  onEvidenceClick: (slug: EvidenceSlug) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onViewChange: (view: DetailView | null) => void;
  onReset: () => void;
}) {
  return (
    <aside className="sidebar" data-open={isOpen}>
      <div className="sidebar-identity">
        <span>PhasmaHelper</span>
      </div>

      <section className="evidence-board">
        <div className="evidence-board-header">
          <h2>Evidence</h2>
          <span className="evidence-count">
            <strong>{confirmedCount}</strong>/3 confirmed
          </span>
        </div>
        <div className="evidence-tile-grid">
          {evidences.map((evidence) => (
            <EvidenceTile
              key={evidence.slug}
              title={evidence.title}
              slug={evidence.slug}
              state={selection[evidence.slug] ?? "unknown"}
              isEnabled={enabledEvidences.has(evidence.slug)}
              onClick={onEvidenceClick}
            />
          ))}
        </div>
      </section>

      <section className="difficulty-selector">
        <h2>Difficulty</h2>
        <div className="difficulty-segments">
          {difficulties.map((d) => (
            <button
              key={d.id}
              className="difficulty-segment"
              data-active={difficulty === d.id}
              onClick={() => onDifficultyChange(d.id)}
              title={d.label}
              type="button"
            >
              {d.shortLabel}
            </button>
          ))}
        </div>
      </section>

      <div className="sidebar-actions">
        <button
          className="sidebar-action-btn"
          data-active={activeView?.kind === "cursed-items" || activeView?.kind === "cursed-item"}
          onClick={() => onViewChange(
            activeView?.kind === "cursed-items" ? null : { kind: "cursed-items" },
          )}
          title="Cursed Items"
          type="button"
        >
          ☠
        </button>
        <button
          className="sidebar-action-btn"
          data-active={activeView?.kind === "prestige"}
          onClick={() => onViewChange(
            activeView?.kind === "prestige" ? null : { kind: "prestige" },
          )}
          title="Prestige Calculator"
          type="button"
        >
          ★
        </button>
        <button
          className="sidebar-action-btn"
          data-active={activeView?.kind === "settings"}
          onClick={() => onViewChange(
            activeView?.kind === "settings" ? null : { kind: "settings" },
          )}
          title="Settings"
          type="button"
        >
          ⚙
        </button>
        <button
          className="sidebar-reset-btn"
          onClick={onReset}
          title="Reset evidence"
          type="button"
        >
          Reset
        </button>
      </div>
    </aside>
  );
}

export { difficulties };
