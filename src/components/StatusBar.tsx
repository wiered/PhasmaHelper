import type { Difficulty } from "../domain/types";

const difficultyColors: Record<Difficulty, string> = {
  amateur: "#4ade80",
  intermediate: "#fbbf24",
  professional: "#fb923c",
  nightmare: "#a78bfa",
  insane: "#f87171",
};

const difficultyLabels: Record<Difficulty, string> = {
  amateur: "Amateur",
  intermediate: "Intermediate",
  professional: "Professional",
  nightmare: "Nightmare",
  insane: "Insane",
};

export function StatusBar({
  difficulty,
  possibleCount,
  totalCount,
  catalogFresh,
  version,
}: {
  difficulty: Difficulty;
  possibleCount: number;
  totalCount: number;
  catalogFresh: boolean;
  version: string;
}) {
  return (
    <footer className="status-bar">
      <div className="status-bar-left">
        <span
          className="status-bar-dot"
          style={{ background: difficultyColors[difficulty] }}
        />
        <span>{difficultyLabels[difficulty]}</span>
      </div>
      <div className="status-bar-center">
        {possibleCount}/{totalCount} possible
      </div>
      <div className="status-bar-right">
        <span>Catalog: {catalogFresh ? "fresh" : "stale"}</span>
        <span>v{version}</span>
      </div>
    </footer>
  );
}
