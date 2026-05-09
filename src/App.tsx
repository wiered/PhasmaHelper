import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { loadCatalog, type CatalogLoadState } from "./api/catalogClient";
import { tauriCatalogCache } from "./api/tauriCatalogCache";
import { loadSettings, saveSettings } from "./api/tauriSettings";
import {
  createInitialEvidenceSelection,
  cycleEvidenceState,
  getEnabledEvidences,
  getEvidencesByState,
  getPossibleGhosts,
  shouldResetOnDifficultyChange,
} from "./domain/evidenceSolver";
import { calculatePrestige } from "./domain/prestige";
import { defaultSettings, settingsReducer, type SettingsAction } from "./domain/settings";
import type {
  Catalog,
  CatalogCursedItem,
  CatalogEvidence,
  CatalogGhost,
  Difficulty,
  EvidenceSelection,
  EvidenceSlug,
  EvidenceState,
  Settings,
} from "./domain/types";
import {
  closeCurrentNativeWindow,
  getNativeWindowRoute,
  openCursedItemWindow,
  openGhostWindow,
  openPrestigeWindow,
  openSettingsWindow,
  subscribeNativeWindowRequests,
  type NativeWindowRoute,
} from "./windows/nativeWindows";
import "./App.css";

const APP_NAME = "PhasmaHelper";
const APP_VERSION = "0.1.0";

const getWindowTitle = (route: NativeWindowRoute | null) => {
  if (route === null) {
    return APP_NAME;
  }

  switch (route.kind) {
    case "ghost":
      return `Ghost Details | ${APP_NAME}`;
    case "cursed-item":
      return `Cursed Item | ${APP_NAME}`;
    case "prestige":
      return `Prestige Calculator | ${APP_NAME}`;
    case "settings":
      return `Settings | ${APP_NAME}`;
  }
};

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
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, dispatchSettings] = useReducer(settingsReducer, defaultSettings);
  const [settingsStatus, setSettingsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [nativeRoute, setNativeRoute] = useState<NativeWindowRoute | null>(() =>
    getNativeWindowRoute(),
  );
  const didLoadSettings = useRef(false);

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

  useEffect(() => {
    let isActive = true;

    const loadPersistedSettings = async () => {
      const nextSettings = await loadSettings();
      if (!isActive) {
        return;
      }
      dispatchSettings({ type: "replace", settings: nextSettings });
      didLoadSettings.current = true;
      setSettingsStatus("ready");
    };

    void loadPersistedSettings();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!didLoadSettings.current) {
      return;
    }

    const savePersistedSettings = async () => {
      try {
        await saveSettings(settings);
        setSettingsStatus("ready");
      } catch {
        setSettingsStatus("error");
      }
    };

    void savePersistedSettings();
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const applyTheme = () => {
      const resolvedTheme =
        settings.appearance === "system"
          ? media.matches
            ? "light"
            : "dark"
          : settings.appearance;
      root.dataset.theme = resolvedTheme;
    };

    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [settings.appearance]);

  useEffect(() => {
    if (nativeRoute === null) {
      return;
    }

    document.documentElement.dataset.window = "native-child";
    document.documentElement.style.setProperty(
      "--native-window-opacity",
      String(nativeRoute.opacity),
    );

    return () => {
      delete document.documentElement.dataset.window;
      document.documentElement.style.removeProperty("--native-window-opacity");
    };
  }, [nativeRoute]);

  useEffect(() => {
    document.title = getWindowTitle(nativeRoute);
  }, [nativeRoute]);

  useEffect(() => {
    if (nativeRoute === null) {
      return;
    }

    let unlisten: (() => void) | undefined;
    void subscribeNativeWindowRequests((route) => setNativeRoute(route)).then(
      (nextUnlisten) => {
        unlisten = nextUnlisten;
      },
    );

    return () => {
      unlisten?.();
    };
  }, [nativeRoute]);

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

  const handleGhostOpen = async (ghost: CatalogGhost) => {
    if (await openGhostWindow(ghost, settings)) {
      return;
    }
    setSelectedGhost(ghost);
  };

  const handleCursedItemOpen = async (item: CatalogCursedItem) => {
    if (await openCursedItemWindow(item, settings)) {
      return;
    }
    setSelectedCursedItem(item);
  };

  const handlePrestigeOpen = async () => {
    if (await openPrestigeWindow()) {
      return;
    }
    setIsPrestigeOpen(true);
  };

  const handleSettingsOpen = async () => {
    if (await openSettingsWindow(settings)) {
      return;
    }
    setIsSettingsOpen(true);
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
          <h1>Unable to load {APP_NAME}</h1>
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

  if (nativeRoute !== null) {
    return (
      <NativeWindowPage
        catalog={catalog}
        route={nativeRoute}
        settings={settings}
        settingsStatus={settingsStatus}
        onSettingsChange={dispatchSettings}
      />
    );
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
            <p className="eyebrow">{APP_NAME}</p>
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
            onCursedItemOpen={(item) => void handleCursedItemOpen(item)}
            onPrestigeOpen={() => void handlePrestigeOpen()}
            onSettingsOpen={() => void handleSettingsOpen()}
          />
        </div>

        <GhostGrid
          catalog={catalog}
          onGhostOpen={(ghost) => void handleGhostOpen(ghost)}
          possibleGhostSlugs={possibleGhostSlugs}
        />

        <footer className="status-bar">
          <span>{difficulties.find((item) => item.id === difficulty)?.label}</span>
          <span>
            {possibleGhosts.length}/{catalog.ghosts.length} possible
          </span>
          <span>Catalog {formatDateTime(catalog.updated_at)}</span>
          <span>{APP_NAME} {APP_VERSION}</span>
        </footer>
      </section>

      {selectedGhost !== null && (
        <GhostDetailsDialog
          catalog={catalog}
          ghost={selectedGhost}
          onPlainTextChange={(value) => dispatchSettings({ type: "setPlainText", value })}
          plainText={settings.plain_text}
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
      {isSettingsOpen && (
        <SettingsDialog
          settings={settings}
          status={settingsStatus}
          onChange={dispatchSettings}
          onClose={() => setIsSettingsOpen(false)}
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

function NativeWindowPage({
  catalog,
  route,
  settings,
  settingsStatus,
  onSettingsChange,
}: {
  catalog: Catalog;
  route: NativeWindowRoute;
  settings: Settings;
  settingsStatus: "loading" | "ready" | "error";
  onSettingsChange: React.Dispatch<SettingsAction>;
}) {
  if (route.kind === "ghost") {
    const ghost = catalog.ghosts.find((item) => item.slug === route.slug);
    if (ghost === undefined) {
      return <NativeNotFound title="Ghost not found" value={route.slug} />;
    }

    return (
      <main className="native-window-page">
        <GhostDetailsDialog
          catalog={catalog}
          ghost={ghost}
          native
          onPlainTextChange={(value) => onSettingsChange({ type: "setPlainText", value })}
          plainText={settings.plain_text}
          onClose={() => void closeCurrentNativeWindow()}
        />
      </main>
    );
  }

  if (route.kind === "cursed-item") {
    const item = catalog.cursed_items.find((entry) => entry.slug === route.slug);
    if (item === undefined) {
      return <NativeNotFound title="Cursed item not found" value={route.slug} />;
    }

    return (
      <main className="native-window-page">
        <CursedItemDetailsDialog
          item={item}
          native
          onClose={() => void closeCurrentNativeWindow()}
        />
      </main>
    );
  }

  if (route.kind === "prestige") {
    return (
      <main className="native-window-page">
        <PrestigeCalculatorDialog
          catalog={catalog}
          native
          onClose={() => void closeCurrentNativeWindow()}
        />
      </main>
    );
  }

  return (
    <main className="native-window-page">
      <SettingsDialog
        settings={settings}
        status={settingsStatus}
        native
        onChange={onSettingsChange}
        onClose={() => void closeCurrentNativeWindow()}
      />
    </main>
  );
}

function NativeNotFound({ title, value }: { title: string; value: string }) {
  return (
    <main className="app-shell app-shell--centered native-window-page">
      <section className="load-panel">
        <p className="eyebrow">Native window</p>
        <h1>{title}</h1>
        <p>No catalog entry exists for "{value}".</p>
        <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()}>
          Close
        </button>
      </section>
    </main>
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
  onSettingsOpen,
}: {
  cursedItems: CatalogCursedItem[];
  onCursedItemOpen: (item: CatalogCursedItem) => void;
  onPrestigeOpen: () => void;
  onSettingsOpen: () => void;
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
          <button className="tool-button" type="button" onClick={onSettingsOpen}>
            <span>Settings</span>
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
  native = false,
  onClose,
  title,
}: {
  children: React.ReactNode;
  native?: boolean;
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

  const dialog = (
    <section
      aria-label={title}
      aria-modal={!native}
      className={native ? "detail-dialog detail-dialog--native" : "detail-dialog"}
      onMouseDown={(event) => event.stopPropagation()}
      role="dialog"
    >
      <button className="dialog-close" type="button" onClick={onClose} aria-label="Close">
        x
      </button>
      {children}
    </section>
  );

  if (native) {
    return dialog;
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      {dialog}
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
  native = false,
  onPlainTextChange,
  plainText,
  onClose,
}: {
  catalog: Catalog;
  ghost: CatalogGhost;
  native?: boolean;
  onPlainTextChange: (value: boolean) => void;
  plainText: boolean;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<GhostDetailTab>("behavior");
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
    <ModalFrame title={`${ghost.title} details`} native={native} onClose={onClose}>
      <header className="detail-header">
        <div>
          <p className="eyebrow">Ghost details</p>
          <h2>{ghost.title}</h2>
        </div>
        <label className="plain-toggle">
          <input
            checked={plainText}
            onChange={(event) => onPlainTextChange(event.target.checked)}
            type="checkbox"
          />
          Plain view
        </label>
      </header>

      {plainText ? (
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
  native = false,
  onClose,
}: {
  item: CatalogCursedItem;
  native?: boolean;
  onClose: () => void;
}) {
  const imageUrl = getAssetUrl(item.image_asset);

  return (
    <ModalFrame title={`${item.title} details`} native={native} onClose={onClose}>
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
  native = false,
  onClose,
}: {
  catalog: Catalog;
  native?: boolean;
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
    <ModalFrame title="Prestige calculator" native={native} onClose={onClose}>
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

function SettingsDialog({
  settings,
  status,
  native = false,
  onChange,
  onClose,
}: {
  settings: Settings;
  status: "loading" | "ready" | "error";
  native?: boolean;
  onChange: React.Dispatch<SettingsAction>;
  onClose: () => void;
}) {
  return (
    <ModalFrame title="Settings" native={native} onClose={onClose}>
      <header className="detail-header">
        <div>
          <p className="eyebrow">Preferences</p>
          <h2>Settings</h2>
        </div>
        <span className="settings-save-state" data-status={status}>
          {status === "loading" ? "Loading" : status === "error" ? "Save failed" : "Saved"}
        </span>
      </header>

      <div className="settings-layout">
        <section className="settings-group" aria-label="Ghost details">
          <div>
            <h3>Ghost Details</h3>
            <p>Use the compact single-page detail view by default.</p>
          </div>
          <label className="settings-switch">
            <input
              checked={settings.plain_text}
              onChange={(event) =>
                onChange({ type: "setPlainText", value: event.target.checked })
              }
              type="checkbox"
            />
            <span>Plain view</span>
          </label>
        </section>

        <section className="settings-group" aria-label="Appearance">
          <div>
            <h3>Appearance</h3>
            <p>Theme mode is applied immediately and saved for the next launch.</p>
          </div>
          <div className="segmented-control" role="radiogroup" aria-label="Theme mode">
            {(["system", "dark", "light"] as const).map((appearance) => (
              <label key={appearance}>
                <input
                  checked={settings.appearance === appearance}
                  name="appearance"
                  onChange={() => onChange({ type: "setAppearance", value: appearance })}
                  type="radio"
                />
                <span>{appearance}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="settings-group" aria-label="Window opacity">
          <div>
            <h3>Child Window Opacity</h3>
            <p>Stored for native detail windows; in-app dialogs keep full opacity.</p>
          </div>
          <label className="range-control">
            <span>Ghost windows</span>
            <input
              max={1}
              min={0.2}
              onChange={(event) =>
                onChange({
                  type: "setGhostsWindowAlpha",
                  value: Number(event.target.value),
                })
              }
              step={0.05}
              type="range"
              value={settings.ghosts_window_alpha}
            />
            <output>{settings.ghosts_window_alpha.toFixed(2)}</output>
          </label>
          <label className="range-control">
            <span>Cursed item windows</span>
            <input
              max={1}
              min={0.2}
              onChange={(event) =>
                onChange({
                  type: "setCursedItemsWindowAlpha",
                  value: Number(event.target.value),
                })
              }
              step={0.05}
              type="range"
              value={settings.cursed_items_window_alpha}
            />
            <output>{settings.cursed_items_window_alpha.toFixed(2)}</output>
          </label>
        </section>

        <section className="settings-group settings-group--inactive" aria-label="Theme variant">
          <div>
            <h3>Theme Variant</h3>
            <p>Color theme is migrated and preserved, but variants are not exposed yet.</p>
          </div>
          <span className="settings-pill">{settings.color_theme}</span>
        </section>
      </div>
    </ModalFrame>
  );
}

export default App;
