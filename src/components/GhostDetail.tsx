import { useState } from "react";
import type { CatalogGhost, EvidenceSlug } from "../domain/types";

type GhostDetailTab = "behavior" | "advantages" | "strategy";

const tabs: ReadonlyArray<{ id: GhostDetailTab; label: string }> = [
  { id: "behavior", label: "Behavior" },
  { id: "advantages", label: "Advantages" },
  { id: "strategy", label: "Strategy" },
];

function TextBlock({ children }: { children: string }) {
  return (
    <div className="ghost-detail-text">
      {children
        .split(/\n+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
    </div>
  );
}

export function GhostDetail({
  ghost,
  evidenceTitles,
}: {
  ghost: CatalogGhost;
  evidenceTitles: Map<EvidenceSlug, string>;
}) {
  const [activeTab, setActiveTab] = useState<GhostDetailTab>("behavior");

  const tabContent: Record<GhostDetailTab, string> = {
    behavior: ghost.behavior,
    advantages: ghost.advantages,
    strategy: ghost.strategy,
  };

  return (
    <>
      <h2 className="ghost-detail-name">{ghost.title}</h2>
      <div className="ghost-detail-evidences">
        {ghost.evidences.map((evidence) => (
          <span key={evidence}>{evidenceTitles.get(evidence) ?? evidence}</span>
        ))}
      </div>
      <div className="ghost-detail-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="ghost-detail-tab"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <TextBlock>{tabContent[activeTab]}</TextBlock>
      </div>
    </>
  );
}
