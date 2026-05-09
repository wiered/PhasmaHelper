import type {
  Catalog,
  CatalogCursedItem,
  CatalogEvidence,
  CatalogGhost,
  EvidenceSlug,
  PrestigeLevel,
} from "./types";

type ObjectRecord = Record<string, unknown>;

const isObjectRecord = (value: unknown): value is ObjectRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export class CatalogValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogValidationError";
  }
}

export const normalizeSlug = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const requireString = (record: ObjectRecord, field: string, path: string) => {
  const value = record[field];
  if (!isString(value) || value.trim().length === 0) {
    throw new CatalogValidationError(`${path}.${field} must be a non-empty string`);
  }
  return value.trim();
};

const requireNumber = (record: ObjectRecord, field: string, path: string) => {
  const value = record[field];
  if (!isFiniteNumber(value)) {
    throw new CatalogValidationError(`${path}.${field} must be a finite number`);
  }
  return value;
};

const optionalString = (record: ObjectRecord, field: string) => {
  const value = record[field];
  return isString(value) ? value : undefined;
};

const validateEvidence = (value: unknown, index: number): CatalogEvidence => {
  const path = `catalog.evidences[${index}]`;
  if (!isObjectRecord(value)) {
    throw new CatalogValidationError(`${path} must be an object`);
  }

  return {
    slug: normalizeSlug(requireString(value, "slug", path)) as EvidenceSlug,
    title: requireString(value, "title", path),
    sort_order: requireNumber(value, "sort_order", path),
  };
};

const validateGhost = (
  value: unknown,
  index: number,
  evidenceSlugs: Set<string>,
): CatalogGhost => {
  const path = `catalog.ghosts[${index}]`;
  if (!isObjectRecord(value)) {
    throw new CatalogValidationError(`${path} must be an object`);
  }

  const evidences = value.evidences;
  if (!Array.isArray(evidences) || evidences.length === 0) {
    throw new CatalogValidationError(`${path}.evidences must be a non-empty array`);
  }

  const normalizedEvidences = evidences.map((evidence, evidenceIndex) => {
    if (!isString(evidence)) {
      throw new CatalogValidationError(
        `${path}.evidences[${evidenceIndex}] must be a string`,
      );
    }
    const slug = normalizeSlug(evidence);
    if (!evidenceSlugs.has(slug)) {
      throw new CatalogValidationError(`${path}.evidences[${evidenceIndex}] is unknown`);
    }
    return slug as EvidenceSlug;
  });

  return {
    slug: normalizeSlug(requireString(value, "slug", path)),
    title: requireString(value, "title", path),
    evidences: normalizedEvidences,
    behavior: requireString(value, "behavior", path),
    advantages: requireString(value, "advantages", path),
    strategy: requireString(value, "strategy", path),
    sort_order: requireNumber(value, "sort_order", path),
  };
};

const validateCursedItem = (value: unknown, index: number): CatalogCursedItem => {
  const path = `catalog.cursed_items[${index}]`;
  if (!isObjectRecord(value)) {
    throw new CatalogValidationError(`${path} must be an object`);
  }

  return {
    slug: normalizeSlug(requireString(value, "slug", path)),
    title: requireString(value, "title", path),
    short_description: requireString(value, "short_description", path),
    description: requireString(value, "description", path),
    description_additional: optionalString(value, "description_additional"),
    icon_asset: optionalString(value, "icon_asset"),
    image_asset: optionalString(value, "image_asset"),
    sort_order: requireNumber(value, "sort_order", path),
  };
};

const validatePrestigeLevel = (value: unknown, index: number): PrestigeLevel => {
  const path = `catalog.prestige_levels[${index}]`;
  if (!isObjectRecord(value)) {
    throw new CatalogValidationError(`${path} must be an object`);
  }

  return {
    level: requireNumber(value, "level", path),
    increment: requireNumber(value, "increment", path),
    total: requireNumber(value, "total", path),
  };
};

const requireArray = (record: ObjectRecord, field: string, path: string) => {
  const value = record[field];
  if (!Array.isArray(value)) {
    throw new CatalogValidationError(`${path}.${field} must be an array`);
  }
  return value;
};

export const validateCatalog = (value: unknown): Catalog => {
  if (!isObjectRecord(value)) {
    throw new CatalogValidationError("catalog must be an object");
  }

  const evidences = requireArray(value, "evidences", "catalog")
    .map(validateEvidence)
    .sort((a, b) => a.sort_order - b.sort_order);
  const evidenceSlugs = new Set(evidences.map((evidence) => evidence.slug));

  return {
    version: requireNumber(value, "version", "catalog"),
    updated_at: new Date(requireString(value, "updated_at", "catalog")).toISOString(),
    ghosts: requireArray(value, "ghosts", "catalog")
      .map((ghost, index) => validateGhost(ghost, index, evidenceSlugs))
      .sort((a, b) => a.sort_order - b.sort_order),
    evidences,
    cursed_items: requireArray(value, "cursed_items", "catalog")
      .map(validateCursedItem)
      .sort((a, b) => a.sort_order - b.sort_order),
    prestige_levels: requireArray(value, "prestige_levels", "catalog")
      .map(validatePrestigeLevel)
      .sort((a, b) => a.level - b.level),
  };
};
