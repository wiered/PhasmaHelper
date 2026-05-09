import type {
  Catalog,
  CatalogGhost,
  Difficulty,
  EvidenceSelection,
  EvidenceSlug,
  EvidenceState,
} from "./types";

const difficultyRanks: Record<Difficulty, number> = {
  amateur: 0,
  intermediate: 1,
  professional: 2,
  nightmare: 3,
  insane: 4,
};

const difficultyEvidenceCaps: Partial<Record<Difficulty, number>> = {
  nightmare: 2,
  insane: 1,
};

const forcedEvidenceRules: Partial<Record<EvidenceSlug, string[]>> = {
  ghost_orb: ["mimic"],
  spirit_box: ["moroi", "deogen"],
  fingerprints: ["obake"],
  freezing_temp: ["hantu"],
};

export const createInitialEvidenceSelection = (catalog: Catalog): EvidenceSelection =>
  Object.fromEntries(
    catalog.evidences.map((evidence) => [evidence.slug, "unknown"]),
  ) as EvidenceSelection;

export const getEvidencesByState = (
  selection: EvidenceSelection,
  state: EvidenceState,
): EvidenceSlug[] =>
  Object.entries(selection)
    .filter((entry): entry is [EvidenceSlug, EvidenceState] => entry[1] === state)
    .map(([slug]) => slug);

export const setEvidenceState = (
  selection: EvidenceSelection,
  evidence: EvidenceSlug,
  state: EvidenceState,
): EvidenceSelection => ({
  ...selection,
  [evidence]: state,
});

export const cycleEvidenceState = (
  selection: EvidenceSelection,
  evidence: EvidenceSlug,
): EvidenceSelection => {
  const nextState: Record<EvidenceState, EvidenceState> = {
    unknown: "confirmed",
    confirmed: "excluded",
    excluded: "unknown",
  };

  return setEvidenceState(selection, evidence, nextState[selection[evidence] ?? "unknown"]);
};

const hasAllEvidences = (ghost: CatalogGhost, evidences: readonly EvidenceSlug[]) =>
  evidences.every((evidence) => ghost.evidences.includes(evidence));

const hasAnyEvidence = (ghost: CatalogGhost, evidences: readonly EvidenceSlug[]) =>
  evidences.some((evidence) => ghost.evidences.includes(evidence));

const hasCombination = (
  ghost: CatalogGhost,
  evidences: EvidenceSlug[],
  combinationSize: number,
) => {
  if (evidences.length < combinationSize) {
    return false;
  }

  const walk = (start: number, picked: EvidenceSlug[]): boolean => {
    if (picked.length === combinationSize) {
      return hasAllEvidences(ghost, picked);
    }
    for (let index = start; index < evidences.length; index += 1) {
      if (walk(index + 1, [...picked, evidences[index]])) {
        return true;
      }
    }
    return false;
  };

  return walk(0, []);
};

const isGhostPossible = (
  ghost: CatalogGhost,
  confirmed: EvidenceSlug[],
  excluded: EvidenceSlug[],
  difficulty: Difficulty,
) => {
  if (!hasAllEvidences(ghost, confirmed)) {
    return false;
  }

  const difficultyRank = difficultyRanks[difficulty];
  if (difficultyRank < difficultyRanks.nightmare && hasAnyEvidence(ghost, excluded)) {
    return false;
  }

  if (difficulty === "nightmare" && hasCombination(ghost, excluded, 2)) {
    return false;
  }

  if (difficulty === "insane" && hasCombination(ghost, excluded, 3)) {
    return false;
  }

  return true;
};

const applyForcedEvidenceRules = (
  ghosts: CatalogGhost[],
  confirmed: EvidenceSlug[],
  excluded: EvidenceSlug[],
  difficulty: Difficulty,
) => {
  if (confirmed.length > 5 - difficultyRanks[difficulty]) {
    return ghosts.filter((ghost) => ghost.slug === "mimic");
  }

  const forcedExclusions = new Set(
    excluded.flatMap((evidence) => forcedEvidenceRules[evidence] ?? []),
  );
  return ghosts.filter((ghost) => !forcedExclusions.has(ghost.slug));
};

export const getPossibleGhosts = (
  catalog: Catalog,
  selection: EvidenceSelection,
  difficulty: Difficulty,
): CatalogGhost[] => {
  const confirmed = getEvidencesByState(selection, "confirmed");
  const excluded = getEvidencesByState(selection, "excluded");
  const possibleGhosts = catalog.ghosts.filter((ghost) =>
    isGhostPossible(ghost, confirmed, excluded, difficulty),
  );

  return applyForcedEvidenceRules(possibleGhosts, confirmed, excluded, difficulty);
};

export const getImpossibleEvidences = (
  catalog: Catalog,
  selection: EvidenceSelection,
): EvidenceSlug[] => {
  const confirmed = getEvidencesByState(selection, "confirmed");

  return catalog.evidences
    .filter((evidence) => selection[evidence.slug] === "unknown")
    .filter(
      (evidence) =>
        !catalog.ghosts.some((ghost) =>
          hasAllEvidences(ghost, [...confirmed, evidence.slug]),
        ),
    )
    .map((evidence) => evidence.slug);
};

export const shouldResetOnDifficultyChange = (
  selection: EvidenceSelection,
  nextDifficulty: Difficulty,
) => {
  const cap = difficultyEvidenceCaps[nextDifficulty];
  return cap !== undefined && getEvidencesByState(selection, "confirmed").length > cap;
};

export const getEnabledEvidences = (
  catalog: Catalog,
  selection: EvidenceSelection,
  difficulty: Difficulty,
): EvidenceSlug[] => {
  const confirmed = getEvidencesByState(selection, "confirmed");
  const excluded = getEvidencesByState(selection, "excluded");
  const impossible = new Set(getImpossibleEvidences(catalog, selection));
  const possibleGhostSlugs = new Set(
    getPossibleGhosts(catalog, selection, difficulty).map((ghost) => ghost.slug),
  );
  const cap = difficultyEvidenceCaps[difficulty];
  const confirmedCapReached = cap !== undefined && confirmed.length >= cap;
  const mimicPossible = possibleGhostSlugs.has("mimic");

  return catalog.evidences
    .filter((evidence) => {
      if (selection[evidence.slug] !== "unknown") {
        return true;
      }
      if (confirmedCapReached && !(mimicPossible && evidence.slug === "ghost_orb")) {
        return false;
      }
      if (impossible.has(evidence.slug)) {
        return mimicPossible && evidence.slug === "ghost_orb" && !excluded.includes("ghost_orb");
      }
      return true;
    })
    .map((evidence) => evidence.slug);
};
