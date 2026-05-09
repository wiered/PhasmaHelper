import { useMemo, useState } from "react";
import type {
  Catalog,
  CatalogCursedItem,
  Settings,
} from "../domain/types";
import type { SettingsAction } from "../domain/settings";
import { calculatePrestige } from "../domain/prestige";
import { GhostDetail } from "./GhostDetail";
import type { DetailView } from "./Sidebar";

const assetModules = import.meta.glob("../assets/**/*.{png,ico}", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;

const getAssetUrl = (asset?: string) =>
  asset === undefined ? undefined : assetModules[`../assets/${asset}`];

const getInitials = (title: string) =>
  title
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

function TextBlock({ children }: { children: string }) {
  return (
    <div className="cursed-detail-body">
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

function CursedItemListView({
  items,
  onSelect,
}: {
  items: CatalogCursedItem[];
  onSelect: (slug: string) => void;
}) {
  return (
    <div className="cursed-item-list">
      {items.map((item) => (
        <button
          key={item.slug}
          className="cursed-item-row"
          onClick={() => onSelect(item.slug)}
          type="button"
        >
          {getAssetUrl(item.icon_asset) !== undefined ? (
            <img src={getAssetUrl(item.icon_asset)} alt="" />
          ) : (
            <span className="cursed-item-row-initials">{getInitials(item.title)}</span>
          )}
          <span className="cursed-item-row-name">{item.title}</span>
        </button>
      ))}
    </div>
  );
}

function CursedItemDetailView({ item }: { item: CatalogCursedItem }) {
  const imageUrl = getAssetUrl(item.image_asset);

  return (
    <>
      <div className="cursed-detail-image">
        {imageUrl !== undefined ? (
          <img src={imageUrl} alt="" />
        ) : (
          <span>{getInitials(item.title)}</span>
        )}
      </div>
      <h2 className="cursed-detail-title">{item.title}</h2>
      <p className="cursed-detail-short">{item.short_description}</p>
      <TextBlock>{item.description}</TextBlock>
      {item.description_additional !== undefined &&
        item.description_additional.trim() !== "" && (
          <div className="cursed-detail-additional">
            <TextBlock>{item.description_additional}</TextBlock>
          </div>
        )}
    </>
  );
}

function PrestigeView({ catalog }: { catalog: Catalog }) {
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
    <>
      <h2 className="ghost-detail-name">Prestige Calculator</h2>
      <form className="prestige-form" onSubmit={handleSubmit}>
        <label>
          <span>Player level</span>
          <input
            inputMode="numeric"
            max={maxLevel}
            min={1}
            onChange={(e) => setPlayerLevel(e.target.value)}
            type="number"
            value={playerLevel}
          />
        </label>
        <label>
          <span>Average XP gain</span>
          <input
            inputMode="numeric"
            min={0}
            onChange={(e) => setAverageGain(e.target.value)}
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
    </>
  );
}

function SettingsView({
  settings,
  settingsStatus,
  onChange,
}: {
  settings: Settings;
  settingsStatus: "loading" | "ready" | "error";
  onChange: React.Dispatch<SettingsAction>;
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

        <section className="settings-group settings-group--inactive" aria-label="Theme variant">
          <h3>Theme Variant</h3>
          <p>Color theme is migrated and preserved, but variants are not exposed yet.</p>
          <span className="settings-pill">{settings.color_theme}</span>
        </section>
      </div>
    </>
  );
}

function getBreadcrumb(view: DetailView, catalog: Catalog): string {
  switch (view.kind) {
    case "ghost": {
      const ghost = catalog.ghosts.find((g) => g.slug === view.slug);
      return `Ghost > ${ghost?.title ?? view.slug}`;
    }
    case "cursed-items":
      return "Cursed Items";
    case "cursed-item": {
      const item = catalog.cursed_items.find((i) => i.slug === view.slug);
      return `Cursed Items > ${item?.title ?? view.slug}`;
    }
    case "prestige":
      return "Tool > Prestige";
    case "settings":
      return "Settings";
  }
}

export function DetailPanel({
  view,
  catalog,
  settings,
  settingsStatus,
  onSettingsChange,
  onViewChange,
  onClose,
}: {
  view: DetailView | null;
  catalog: Catalog;
  settings: Settings;
  settingsStatus: "loading" | "ready" | "error";
  onSettingsChange: React.Dispatch<SettingsAction>;
  onViewChange: (view: DetailView) => void;
  onClose: () => void;
}) {
  const evidenceTitles = useMemo(
    () => new Map(catalog.evidences.map((e) => [e.slug, e.title] as const)),
    [catalog.evidences],
  );

  if (view === null) {
    return <aside className="detail-panel detail-panel--empty" />;
  }

  const renderContent = () => {
    switch (view.kind) {
      case "ghost": {
        const ghost = catalog.ghosts.find((g) => g.slug === view.slug);
        if (!ghost) return <p>Ghost not found</p>;
        return <GhostDetail ghost={ghost} evidenceTitles={evidenceTitles} />;
      }
      case "cursed-items":
        return (
          <CursedItemListView
            items={catalog.cursed_items}
            onSelect={(slug) => onViewChange({ kind: "cursed-item", slug })}
          />
        );
      case "cursed-item": {
        const item = catalog.cursed_items.find((i) => i.slug === view.slug);
        if (!item) return <p>Item not found</p>;
        return <CursedItemDetailView item={item} />;
      }
      case "prestige":
        return <PrestigeView catalog={catalog} />;
      case "settings":
        return (
          <SettingsView
            settings={settings}
            settingsStatus={settingsStatus}
            onChange={onSettingsChange}
          />
        );
    }
  };

  const handleClose = () => {
    if (view.kind === "cursed-item") {
      onViewChange({ kind: "cursed-items" });
    } else {
      onClose();
    }
  };

  return (
    <aside className="detail-panel">
      <div className="detail-panel-header">
        <span className="detail-panel-breadcrumb">{getBreadcrumb(view, catalog)}</span>
        <button
          className="detail-panel-close"
          onClick={handleClose}
          type="button"
          aria-label={view.kind === "cursed-item" ? "Back to list" : "Close panel"}
        >
          {view.kind === "cursed-item" ? "←" : "✕"}
        </button>
      </div>
      <div className="detail-panel-body">{renderContent()}</div>
    </aside>
  );
}
