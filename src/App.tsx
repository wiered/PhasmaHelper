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
import { defaultSettings, settingsReducer } from "./domain/settings";
import type {
  Catalog,
  CatalogGhost,
  Difficulty,
  EvidenceSelection,
  EvidenceSlug,
  Settings,
} from "./domain/types";
import {
  closeCurrentNativeWindow,
  getNativeWindowRoute,
  subscribeNativeWindowRequests,
  type NativeWindowRoute,
} from "./windows/nativeWindows";
import { Sidebar, type DetailView } from "./components/Sidebar";
import { GhostGrid } from "./components/GhostGrid";
import { DetailPanel } from "./components/DetailPanel";
import { StatusBar } from "./components/StatusBar";
import "./App.css";

const APP_NAME = "PhasmaHelper";
const APP_VERSION = "0.1.0";

function App() {
  const [catalogState, setCatalogState] = useState<CatalogLoadState>({
    status: "error",
    message: "Catalog has not loaded yet",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [difficulty, setDifficulty] = useState<Difficulty>("professional");
  const [selection, setSelection] = useState<EvidenceSelection>({} as EvidenceSelection);
  const [detailView, setDetailView] = useState<DetailView | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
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
      if (!isActive) return;
      dispatchSettings({ type: "replace", settings: nextSettings });
      didLoadSettings.current = true;
      setSettingsStatus("ready");
    };
    void loadPersistedSettings();
    return () => { isActive = false; };
  }, []);

  useEffect(() => {
    if (!didLoadSettings.current) return;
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
    root.dataset.theme = "dark";
  }, []);

  useEffect(() => {
    if (nativeRoute === null) return;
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
    document.title = nativeRoute === null ? APP_NAME : `${APP_NAME} — Detail`;
  }, [nativeRoute]);

  useEffect(() => {
    if (nativeRoute === null) return;
    let unlisten: (() => void) | undefined;
    void subscribeNativeWindowRequests((route) => setNativeRoute(route)).then(
      (nextUnlisten) => { unlisten = nextUnlisten; },
    );
    return () => { unlisten?.(); };
  }, [nativeRoute]);

  const catalog = catalogState.status === "ready" ? catalogState.catalog : null;

  const possibleGhosts = useMemo(
    () => (catalog === null ? [] : getPossibleGhosts(catalog, selection, difficulty)),
    [catalog, difficulty, selection],
  );

  const possibleGhostSlugs = useMemo(
    () => new Set(possibleGhosts.map((g) => g.slug)),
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
    if (!enabledEvidences.has(evidence)) return;
    setSelection((current) => cycleEvidenceState(current, evidence));
  };

  const handleGhostSelect = (ghost: CatalogGhost) => {
    setDetailView((current) =>
      current?.kind === "ghost" && current.slug === ghost.slug
        ? null
        : { kind: "ghost", slug: ghost.slug },
    );
  };

  const handleReset = () => {
    if (catalog !== null) {
      setSelection(createInitialEvidenceSelection(catalog));
      setDetailView(null);
    }
  };

  if (isLoading) {
    return (
      <main className="app-shell--centered">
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
      <main className="app-shell--centered">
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
      <main className="app-shell--centered">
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

  if (catalog === null) return null;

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

  const selectedGhostSlug =
    detailView?.kind === "ghost" ? detailView.slug : null;

  return (
    <main
      className="app-shell"
      data-detail-open={detailView !== null}
    >
      {/* Mobile top bar (visible < 960px) */}
      <div className="mobile-top-bar">
        <button
          className="hamburger-btn"
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          aria-label="Toggle sidebar"
        >
          ☰
        </button>
        <span className="mobile-top-bar-title">{APP_NAME}</span>
      </div>

      {/* Mobile backdrop */}
      <div
        className="mobile-backdrop"
        data-visible={sidebarOpen}
        onClick={() => setSidebarOpen(false)}
        role="presentation"
      />

      <Sidebar
        evidences={catalog.evidences}
        enabledEvidences={enabledEvidences}
        selection={selection}
        confirmedCount={confirmedCount}
        difficulty={difficulty}
        activeView={detailView}
        isOpen={sidebarOpen}
        onEvidenceClick={handleEvidenceClick}
        onDifficultyChange={handleDifficultyChange}
        onViewChange={(view) => {
          setDetailView(view);
          setSidebarOpen(false);
        }}
        onReset={handleReset}
      />

      <GhostGrid
        catalog={catalog}
        catalogState={catalogState as Extract<CatalogLoadState, { status: "ready" }>}
        possibleGhostSlugs={possibleGhostSlugs}
        selectedGhostSlug={selectedGhostSlug}
        hideImpossibleGhosts={detailView !== null}
        onGhostSelect={handleGhostSelect}
        onRetry={reloadCatalog}
      />

      <DetailPanel
        view={detailView}
        catalog={catalog}
        settings={settings}
        settingsStatus={settingsStatus}
        onSettingsChange={dispatchSettings}
        onViewChange={setDetailView}
        onClose={() => setDetailView(null)}
      />

      <StatusBar
        difficulty={difficulty}
        possibleCount={possibleGhosts.length}
        totalCount={catalog.ghosts.length}
        catalogFresh={catalogState.status === "ready" && !catalogState.stale}
        version={APP_VERSION}
      />
    </main>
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
  onSettingsChange: React.Dispatch<import("./domain/settings").SettingsAction>;
}) {
  const evidenceTitles = useMemo(
    () => new Map(catalog.evidences.map((e) => [e.slug, e.title] as const)),
    [catalog.evidences],
  );

  if (route.kind === "ghost") {
    const ghost = catalog.ghosts.find((item) => item.slug === route.slug);
    if (ghost === undefined) {
      return (
        <main className="app-shell--centered native-window-page">
          <section className="load-panel">
            <p className="eyebrow">Native window</p>
            <h1>Ghost not found</h1>
            <p>No catalog entry exists for "{route.slug}".</p>
            <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()}>
              Close
            </button>
          </section>
        </main>
      );
    }

    return (
      <main className="native-window-page">
        <div className="detail-panel-body">
          <NativeGhostDetail ghost={ghost} evidenceTitles={evidenceTitles} />
        </div>
        <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()} style={{ margin: "var(--space-4)" }}>
          Close
        </button>
      </main>
    );
  }

  if (route.kind === "cursed-item") {
    const item = catalog.cursed_items.find((entry) => entry.slug === route.slug);
    if (item === undefined) {
      return (
        <main className="app-shell--centered native-window-page">
          <section className="load-panel">
            <p className="eyebrow">Native window</p>
            <h1>Cursed item not found</h1>
            <p>No catalog entry exists for "{route.slug}".</p>
            <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()}>
              Close
            </button>
          </section>
        </main>
      );
    }

    return (
      <main className="native-window-page">
        <div className="detail-panel-body">
          <h2 className="cursed-detail-title">{item.title}</h2>
          <p className="cursed-detail-short">{item.short_description}</p>
          <div className="cursed-detail-body">
            {item.description.split(/\n+/).map((p) => p.trim()).filter(Boolean).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
        <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()} style={{ margin: "var(--space-4)" }}>
          Close
        </button>
      </main>
    );
  }

  if (route.kind === "prestige") {
    return (
      <main className="native-window-page">
        <div className="detail-panel-body">
          <NativePrestigeView catalog={catalog} />
        </div>
        <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()} style={{ margin: "var(--space-4)" }}>
          Close
        </button>
      </main>
    );
  }

  return (
    <main className="native-window-page">
      <div className="detail-panel-body">
        <NativeSettingsView settings={settings} settingsStatus={settingsStatus} onChange={onSettingsChange} />
      </div>
      <button className="primary-action" type="button" onClick={() => void closeCurrentNativeWindow()} style={{ margin: "var(--space-4)" }}>
        Close
      </button>
    </main>
  );
}

function NativeGhostDetail({
  ghost,
  evidenceTitles,
}: {
  ghost: CatalogGhost;
  evidenceTitles: Map<EvidenceSlug, string>;
}) {
  const [activeTab, setActiveTab] = useState<"behavior" | "advantages" | "strategy">("behavior");
  const tabs = [
    { id: "behavior" as const, label: "Behavior" },
    { id: "advantages" as const, label: "Advantages" },
    { id: "strategy" as const, label: "Strategy" },
  ];
  const tabContent = { behavior: ghost.behavior, advantages: ghost.advantages, strategy: ghost.strategy };

  return (
    <>
      <h2 className="ghost-detail-name">{ghost.title}</h2>
      <div className="ghost-detail-evidences">
        {ghost.evidences.map((e) => (
          <span key={e}>{evidenceTitles.get(e) ?? e}</span>
        ))}
      </div>
      <div className="ghost-detail-tabs" role="tablist">
        {tabs.map((tab) => (
          <button key={tab.id} className="ghost-detail-tab" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} type="button">
            {tab.label}
          </button>
        ))}
      </div>
      <div className="ghost-detail-text" role="tabpanel">
        {tabContent[activeTab].split(/\n+/).map((p) => p.trim()).filter(Boolean).map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    </>
  );
}

function NativePrestigeView({ catalog }: { catalog: Catalog }) {
  const [playerLevel, setPlayerLevel] = useState("1");
  const [averageGain, setAverageGain] = useState("1000");
  const [result, setResult] = useState(() =>
    calculatePrestige(catalog.prestige_levels, 1, 1000),
  );
  const maxLevel = catalog.prestige_levels.reduce(
    (h, e) => Math.max(h, e.level), 0,
  ) || 100;

  return (
    <>
      <h2 className="ghost-detail-name">Prestige Calculator</h2>
      <form className="prestige-form" onSubmit={(e) => {
        e.preventDefault();
        setResult(calculatePrestige(catalog.prestige_levels, Number(playerLevel), Number(averageGain)));
      }}>
        <label>
          <span>Player level</span>
          <input inputMode="numeric" max={maxLevel} min={1} onChange={(e) => setPlayerLevel(e.target.value)} type="number" value={playerLevel} />
        </label>
        <label>
          <span>Average XP gain</span>
          <input inputMode="numeric" min={0} onChange={(e) => setAverageGain(e.target.value)} type="number" value={averageGain} />
        </label>
        <button className="primary-action" type="submit">Calculate</button>
      </form>
      <p className="prestige-result" aria-live="polite">
        You need {result.xpNeeded} xp to prestige, it's ~{result.games} games
      </p>
    </>
  );
}

function NativeSettingsView({
  settings,
  settingsStatus,
  onChange,
}: {
  settings: Settings;
  settingsStatus: "loading" | "ready" | "error";
  onChange: React.Dispatch<import("./domain/settings").SettingsAction>;
}) {
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "var(--space-4)" }}>
        <h2 className="ghost-detail-name" style={{ marginBottom: 0 }}>Settings</h2>
        <span className="settings-save-state" data-status={settingsStatus}>
          {settingsStatus === "loading" ? "Loading" : settingsStatus === "error" ? "Save failed" : "Saved"}
        </span>
      </div>
      <div className="settings-layout">
        <section className="settings-group" aria-label="Appearance">
          <h3>Appearance</h3>
          <p>Theme mode is applied immediately and saved for the next launch.</p>
          <div className="segmented-control" role="radiogroup" aria-label="Theme mode">
            {(["system", "dark", "light"] as const).map((appearance) => (
              <label key={appearance}>
                <input checked={settings.appearance === appearance} name="appearance" onChange={() => onChange({ type: "setAppearance", value: appearance })} type="radio" />
                <span>{appearance}</span>
              </label>
            ))}
          </div>
        </section>
        <section className="settings-group settings-group--inactive" aria-label="Theme variant">
          <h3>Theme Variant</h3>
          <p>Color theme is migrated and preserved, but variants are not exposed yet.</p>
          <span className="settings-pill">{settings.color_theme}</span>
        </section>
      </div>
    </>
  );
}

export default App;
