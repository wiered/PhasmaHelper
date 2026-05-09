import { useCallback, useEffect, useMemo, useState } from "react";
import { loadCatalog, type CatalogLoadState } from "./api/catalogClient";
import { tauriCatalogCache } from "./api/tauriCatalogCache";
import {
  createInitialEvidenceSelection,
  cycleEvidenceState,
  getEnabledEvidences,
  getEvidencesByState,
  getPossibleGhosts,
  shouldResetOnDifficultyChange,
} from "./domain/evidenceSolver";
import { calculatePrestige } from "./domain/prestige";
import type {
  Catalog,
  CatalogCursedItem,
  CatalogEvidence,
  CatalogGhost,
  Difficulty,
  EvidenceSelection,
  EvidenceSlug,
  EvidenceState,
} from "./domain/types";
import "./App.css";

const APP_VERSION = "0.1.0";

const difficulties: Array<{
  id: Difficulty;
  label: string;
  shortLabel: string;
  tone: string;
}> = [
  { id: "amateur", label: "Amateur", shortLabel: "A", tone: "#67c587" },
  { id: "intermediate", label: "Intermediate", shortLabel: "I", tone: "#d6c36f" },
  { id: "professional", label: "Professional", shortLabel: "P", tone: "#dc8d5d" },
  { id: "nightmare", label: "Nightmare", shortLabel: "N", tone: "#b36fe0" },
  { id: "insane", label: "Insane", shortLabel: "X", tone: "#e35d64" },
];

const assetModules = import.meta.glob("./assets/**/*.{png,ico}", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const getAssetUrl = (asset?: string) =>
  asset === undefined ? undefined : assetModules[`./assets/${asset}`];

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const getExcerpt = (text: string, maxLength = 210) => {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trimEnd()}...`;
};

const getEvidenceInitials = (title: string) =>
  title
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

type GhostDetailTab = "behavior" | "advantages" | "strategy";

function App() {
  const [catalogState, setCatalogState] = useState<CatalogLoadState>({
    status: "error",
    message: "Catalog has not loaded yet",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>("professional");
  const [selection, setSelection] = useState<EvidenceSelection>({} as EvidenceSelection);
  const [selectedGhost, setSelectedGhost] = useState<CatalogGhost | null>(null);
  const [selectedCursedItem, setSelectedCursedItem] = useState<CatalogCursedItem | null>(null);
  const [isPrestigeOpen, setIsPrestigeOpen] = useState(false);

  const reloadCatalog = useCallback(async () => {
    setIsLoading(true);
    const nextState = await loadCatalog({ cache: tauriCatalogCache });
    setCatalogState(nextState);
    if (nextState.status === "ready") {
      setSelection(createInitialEvidenceSelection(nextState.catalog));
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void reloadCatalog();
  }, [reloadCatalog]);

  const catalog = catalogState.status === "ready" ? catalogState.catalog : null;

  const possibleGhosts = useMemo(
    () => (catalog === null ? [] : getPossibleGhosts(catalog, selection, difficulty)),
    [catalog, difficulty, selection],
  );

  const possibleGhostSlugs = useMemo(
    () => new Set(possibleGhosts.map((ghost) => ghost.slug)),
    [possibleGhosts],
  );

  const enabledEvidences = useMemo(
    () =>
      catalog === null
        ? new Set<EvidenceSlug>()
        : new Set(getEnabledEvidences(catalog, selection, difficulty)),
    [catalog, difficulty, selection],
  );

  const confirmedCount = useMemo(
    () => getEvidencesByState(selection, "confirmed").length,
    [selection],
  );

  const handleDifficultyChange = (nextDifficulty: Difficulty) => {
    setDifficulty(nextDifficulty);
    if (catalog !== null && shouldResetOnDifficultyChange(selection, nextDifficulty)) {
      setSelection(createInitialEvidenceSelection(catalog));
    }
  };

  const handleEvidenceClick = (evidence: EvidenceSlug) => {
    if (!enabledEvidences.has(evidence)) {
      return;
    }
    setSelection((current) => cycleEvidenceState(current, evidence));
  };

  if (isLoading) {
    return (
      <main className="app-shell app-shell--centered">
        <section className="load-panel" aria-live="polite">
          <div className="load-mark" />
          <h1>Loading catalog</h1>
          <p>Preparing evidence lists, ghosts, and offline fallback data.</p>
        </section>
      </main>
    );
  }

  if (catalogState.status === "empty") {
    return (
      <main className="app-shell app-shell--centered">
        <section className="load-panel">
          <p className="eyebrow">Server catalog</p>
          <h1>Catalog is not initialized</h1>
          <p>{catalogState.message}. Evidence, ghosts, cursed items, and tools are disabled.</p>
          <button className="primary-action" type="button" onClick={reloadCatalog}>
            Retry
          </button>
        </section>
      </main>
    );
  }

  if (catalogState.status === "error") {
    return (
      <main className="app-shell app-shell--centered">
        <section className="load-panel">
          <p className="eyebrow">Catalog unavailable</p>
          <h1>Unable to load PhasmaHelper</h1>
          <p>{catalogState.message}</p>
          <button className="primary-action" type="button" onClick={reloadCatalog}>
            Retry
          </button>
        </section>
      </main>
    );
  }

  if (catalog === null) {
    return null;
  }

  return (
    <main className="app-shell">
      <DifficultyRail
        selected={difficulty}
        onChange={handleDifficultyChange}
      />
      <section className="workspace">
        <header className="app-header">
          <div>
            <p className="eyebrow">PhasmaHelper</p>
            <h1>Evidence Board</h1>
          </div>
          <CatalogBadge state={catalogState} onRetry={reloadCatalog} />
        </header>

        <div className="control-row">
          <EvidencePanel
            evidences={catalog.evidences}
            enabledEvidences={enabledEvidences}
            selection={selection}
            confirmedCount={confirmedCount}
            onEvidenceClick={handleEvidenceClick}
          />
          <SidePanels
            cursedItems={catalog.cursed_items}
            onCursedItemOpen={setSelectedCursedItem}
            onPrestigeOpen={() => setIsPrestigeOpen(true)}
          />
        </div>

        <GhostGrid
          catalog={catalog}
          onGhostOpen={setSelectedGhost}
          possibleGhostSlugs={possibleGhostSlugs}
        />

        <footer className="status-bar">
          <span>{difficulties.find((item) => item.id === difficulty)?.label}</span>
          <span>
            {possibleGhosts.length}/{catalog.ghosts.length} possible
          </span>
          <span>Catalog {formatDateTime(catalog.updated_at)}</span>
          <span>App {APP_VERSION}</span>
        </footer>
      </section>

      {selectedGhost !== null && (
        <GhostDetailsDialog
          catalog={catalog}
          ghost={selectedGhost}
          onClose={() => setSelectedGhost(null)}
        />
      )}
      {selectedCursedItem !== null && (
        <CursedItemDetailsDialog
          item={selectedCursedItem}
          onClose={() => setSelectedCursedItem(null)}
        />
      )}
      {isPrestigeOpen && (
        <PrestigeCalculatorDialog
          catalog={catalog}
          onClose={() => setIsPrestigeOpen(false)}
        />
      )}
    </main>
  );
}

function DifficultyRail({
  selected,
  onChange,
}: {
  selected: Difficulty;
  onChange: (difficulty: Difficulty) => void;
}) {
  return (
    <aside className="difficulty-rail" aria-label="Difficulty">
      <div className="rail-logo">PH</div>
      <div className="difficulty-stack">
        {difficulties.map((difficulty) => (
          <button
            className="difficulty-button"
            data-active={selected === difficulty.id}
            key={difficulty.id}
            onClick={() => onChange(difficulty.id)}
            style={{ "--difficulty-color": difficulty.tone } as React.CSSProperties}
            title={difficulty.label}
            type="button"
          >
            <span>{difficulty.shortLabel}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function CatalogBadge({
  state,
  onRetry,
}: {
  state: Extract<CatalogLoadState, { status: "ready" }>;
  onRetry: () => void;
}) {
  const label =
    state.source === "server"
      ? "Live catalog"
      : state.source === "cache"
        ? "Cached catalog"
        : "Bundled catalog";

  return (
    <div className="catalog-badge" data-source={state.source}>
      <div>
        <strong>{label}</strong>
        <span>{state.stale ? "offline fallback" : "fresh"}</span>
      </div>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function EvidencePanel({
  evidences,
  enabledEvidences,
  selection,
  confirmedCount,
  onEvidenceClick,
}: {
  evidences: CatalogEvidence[];
  enabledEvidences: Set<EvidenceSlug>;
  selection: EvidenceSelection;
  confirmedCount: number;
  onEvidenceClick: (evidence: EvidenceSlug) => void;
}) {
  return (
    <section className="panel evidence-panel" aria-label="Evidence">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Evidence</p>
          <h2>Mark what you know</h2>
        </div>
        <span className="counter">{confirmedCount} confirmed</span>
      </div>
      <div className="evidence-grid">
        {evidences.map((evidence) => {
          const state = selection[evidence.slug] ?? "unknown";
          const isEnabled = enabledEvidences.has(evidence.slug);
          return (
            <button
              className="evidence-button"
              data-state={state}
              disabled={!isEnabled}
              key={evidence.slug}
              onClick={() => onEvidenceClick(evidence.slug)}
              type="button"
            >
              <span className="evidence-icon">{getEvidenceInitials(evidence.title)}</span>
              <span>{evidence.title}</span>
              <EvidenceStateLabel state={state} isEnabled={isEnabled} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function EvidenceStateLabel({
  state,
  isEnabled,
}: {
  state: EvidenceState;
  isEnabled: boolean;
}) {
  if (!isEnabled) {
    return <small>disabled</small>;
  }
  if (state === "confirmed") {
    return <small>confirmed</small>;
  }
  if (state === "excluded") {
    return <small>excluded</small>;
  }
  return <small>unknown</small>;
}

function SidePanels({
  cursedItems,
  onCursedItemOpen,
  onPrestigeOpen,
}: {
  cursedItems: CatalogCursedItem[];
  onCursedItemOpen: (item: CatalogCursedItem) => void;
  onPrestigeOpen: () => void;
}) {
  return (
    <aside className="side-stack">
      <section className="panel cursed-panel" aria-label="Cursed items">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Cursed items</p>
            <h2>Reference</h2>
          </div>
        </div>
        <div className="cursed-list">
          {cursedItems.map((item) => (
            <button
              className="cursed-item"
              key={item.slug}
              onClick={() => onCursedItemOpen(item)}
              type="button"
            >
              {getAssetUrl(item.icon_asset) !== undefined ? (
                <img src={getAssetUrl(item.icon_asset)} alt="" />
              ) : (
                <span>{getEvidenceInitials(item.title)}</span>
              )}
              <span>{item.title}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel tools-panel" aria-label="Tools">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Tools</p>
            <h2>Utilities</h2>
          </div>
        </div>
        <div className="tool-list">
          <button className="tool-button" type="button" disabled>
            <span>Map</span>
            <small>WIP</small>
          </button>
          <button className="tool-button" type="button" onClick={onPrestigeOpen}>
            <span>Prestige Calculator</span>
            <small>Open</small>
          </button>
        </div>
      </section>
    </aside>
  );
}

function GhostGrid({
  catalog,
  onGhostOpen,
  possibleGhostSlugs,
}: {
  catalog: Catalog;
  onGhostOpen: (ghost: CatalogGhost) => void;
  possibleGhostSlugs: Set<string>;
}) {
  const evidenceTitles = useMemo(
    () =>
      new Map(
        catalog.evidences.map((evidence) => [evidence.slug, evidence.title] as const),
      ),
    [catalog.evidences],
  );

  return (
    <section className="ghost-section" aria-label="Ghosts">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Ghosts</p>
          <h2>Possible entities</h2>
        </div>
      </div>
      <div className="ghost-grid">
        {catalog.ghosts.map((ghost) => (
          <GhostCard
            evidenceTitles={evidenceTitles}
            ghost={ghost}
            isPossible={possibleGhostSlugs.has(ghost.slug)}
            key={ghost.slug}
            onOpen={onGhostOpen}
          />
        ))}
      </div>
    </section>
  );
}

function GhostCard({
  evidenceTitles,
  ghost,
  isPossible,
  onOpen,
}: {
  evidenceTitles: Map<EvidenceSlug, string>;
  ghost: CatalogGhost;
  isPossible: boolean;
  onOpen: (ghost: CatalogGhost) => void;
}) {
  return (
    <article
      aria-disabled={!isPossible}
      className="ghost-card"
      data-possible={isPossible}
      onClick={() => {
        if (isPossible) {
          onOpen(ghost);
        }
      }}
      onKeyDown={(event) => {
        if (isPossible && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen(ghost);
        }
      }}
      role="button"
      tabIndex={isPossible ? 0 : -1}
    >
      <div className="ghost-title-strip">
        <h3>{ghost.title}</h3>
        <span>{isPossible ? "possible" : "ruled out"}</span>
      </div>
      <p>{getExcerpt(ghost.behavior)}</p>
      <div className="ghost-evidences">
        {ghost.evidences.map((evidence) => (
          <span key={evidence}>{evidenceTitles.get(evidence) ?? evidence}</span>
        ))}
      </div>
      {!isPossible && <div className="ghost-overlay">Not {ghost.title}</div>}
    </article>
  );
}

function ModalFrame({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        aria-label={title}
        aria-modal="true"
        className="detail-dialog"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close">
          x
        </button>
        {children}
      </section>
    </div>
  );
}

function EvidenceChips({
  evidenceTitles,
  evidences,
}: {
  evidenceTitles: Map<EvidenceSlug, string>;
  evidences: EvidenceSlug[];
}) {
  return (
    <div className="detail-evidences" aria-label="Ghost evidences">
      {evidences.map((evidence) => (
        <span key={evidence}>{evidenceTitles.get(evidence) ?? evidence}</span>
      ))}
    </div>
  );
}

function TextBlock({ children }: { children: string }) {
  return (
    <div className="text-block">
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

function GhostDetailsDialog({
  catalog,
  ghost,
  onClose,
}: {
  catalog: Catalog;
  ghost: CatalogGhost;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<GhostDetailTab>("behavior");
  const [plainMode, setPlainMode] = useState(false);
  const evidenceTitles = useMemo(
    () =>
      new Map(
        catalog.evidences.map((evidence) => [evidence.slug, evidence.title] as const),
      ),
    [catalog.evidences],
  );

  const tabContent = {
    behavior: ghost.behavior,
    advantages: ghost.advantages,
    strategy: ghost.strategy,
  } satisfies Record<GhostDetailTab, string>;

  return (
    <ModalFrame title={`${ghost.title} details`} onClose={onClose}>
      <header className="detail-header">
        <div>
          <p className="eyebrow">Ghost details</p>
          <h2>{ghost.title}</h2>
        </div>
        <label className="plain-toggle">
          <input
            checked={plainMode}
            onChange={(event) => setPlainMode(event.target.checked)}
            type="checkbox"
          />
          Plain view
        </label>
      </header>

      {plainMode ? (
        <div className="plain-detail">
          <EvidenceChips evidenceTitles={evidenceTitles} evidences={ghost.evidences} />
          <h3>Behavior</h3>
          <TextBlock>{ghost.behavior}</TextBlock>
          <h3>Advantages</h3>
          <TextBlock>{ghost.advantages}</TextBlock>
          <h3>Strategy</h3>
          <TextBlock>{ghost.strategy}</TextBlock>
        </div>
      ) : (
        <>
          <div className="detail-tabs" role="tablist" aria-label={`${ghost.title} information`}>
            {(["behavior", "advantages", "strategy"] as const).map((tab) => (
              <button
                aria-selected={activeTab === tab}
                className="detail-tab"
                key={tab}
                onClick={() => setActiveTab(tab)}
                role="tab"
                type="button"
              >
                {tab === "behavior" ? "Behavior" : tab === "advantages" ? "Advantages" : "Strategy"}
              </button>
            ))}
          </div>
          <div className="tab-panel" role="tabpanel">
            <EvidenceChips evidenceTitles={evidenceTitles} evidences={ghost.evidences} />
            <TextBlock>{tabContent[activeTab]}</TextBlock>
          </div>
        </>
      )}
    </ModalFrame>
  );
}

function CursedItemDetailsDialog({
  item,
  onClose,
}: {
  item: CatalogCursedItem;
  onClose: () => void;
}) {
  const imageUrl = getAssetUrl(item.image_asset);

  return (
    <ModalFrame title={`${item.title} details`} onClose={onClose}>
      <div className="cursed-detail-layout">
        <div className="cursed-image-frame">
          {imageUrl !== undefined ? (
            <img src={imageUrl} alt="" />
          ) : (
            <span>{getEvidenceInitials(item.title)}</span>
          )}
        </div>
        <div className="cursed-detail-copy">
          <p className="eyebrow">Cursed item</p>
          <h2>{item.title}</h2>
          <p className="lead-copy">{item.short_description}</p>
          <TextBlock>{item.description}</TextBlock>
          {item.description_additional !== undefined && item.description_additional.trim() !== "" && (
            <div className="additional-copy">
              <TextBlock>{item.description_additional}</TextBlock>
            </div>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}

function PrestigeCalculatorDialog({
  catalog,
  onClose,
}: {
  catalog: Catalog;
  onClose: () => void;
}) {
  const [playerLevel, setPlayerLevel] = useState("1");
  const [averageGain, setAverageGain] = useState("1000");
  const [result, setResult] = useState(() =>
    calculatePrestige(catalog.prestige_levels, 1, 1000),
  );
  const maxLevel =
    catalog.prestige_levels.reduce(
      (highest, entry) => Math.max(highest, entry.level),
      0,
    ) || 100;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResult(
      calculatePrestige(
        catalog.prestige_levels,
        Number(playerLevel),
        Number(averageGain),
      ),
    );
  };

  return (
    <ModalFrame title="Prestige calculator" onClose={onClose}>
      <header className="detail-header">
        <div>
          <p className="eyebrow">Tool</p>
          <h2>Prestige Calculator</h2>
        </div>
      </header>
      <form className="prestige-form" onSubmit={handleSubmit}>
        <label>
          <span>Player level</span>
          <input
            inputMode="numeric"
            max={maxLevel}
            min={1}
            onChange={(event) => setPlayerLevel(event.target.value)}
            type="number"
            value={playerLevel}
          />
        </label>
        <label>
          <span>Average XP gain</span>
          <input
            inputMode="numeric"
            min={0}
            onChange={(event) => setAverageGain(event.target.value)}
            type="number"
            value={averageGain}
          />
        </label>
        <button className="primary-action" type="submit">
          Calculate
        </button>
      </form>
      <p className="prestige-result" aria-live="polite">
        You need {result.xpNeeded} xp to prestige, it's ~{result.games} games
      </p>
    </ModalFrame>
  );
}

export default App;
