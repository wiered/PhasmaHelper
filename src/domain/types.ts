export type EvidenceSlug =
  | "emf"
  | "spirit_box"
  | "fingerprints"
  | "ghost_orb"
  | "ghost_writing"
  | "freezing_temp"
  | "dots"
  | (string & {});

export type EvidenceState = "unknown" | "confirmed" | "excluded";

export type Difficulty =
  | "amateur"
  | "intermediate"
  | "professional"
  | "nightmare"
  | "insane";

export type CatalogSource = "server" | "cache" | "bundled";

export type CatalogEvidence = {
  slug: EvidenceSlug;
  title: string;
  sort_order: number;
};

export type CatalogGhost = {
  slug: string;
  title: string;
  evidences: EvidenceSlug[];
  behavior: string;
  advantages: string;
  strategy: string;
  sort_order: number;
};

export type CatalogCursedItem = {
  slug: string;
  title: string;
  short_description: string;
  description: string;
  description_additional?: string;
  icon_asset?: string;
  image_asset?: string;
  sort_order: number;
};

export type PrestigeLevel = {
  level: number;
  increment: number;
  total: number;
};

export type Catalog = {
  version: number;
  updated_at: string;
  ghosts: CatalogGhost[];
  evidences: CatalogEvidence[];
  cursed_items: CatalogCursedItem[];
  prestige_levels: PrestigeLevel[];
};

export type Settings = {
  plain_text: boolean;
  appearance: "system" | "dark" | "light";
  color_theme: string;
  ghosts_window_alpha: number;
  cursed_items_window_alpha: number;
};

export type EvidenceSelection = Record<EvidenceSlug, EvidenceState>;
