import { describe, expect, it } from "vitest";
import bundledCatalog from "../data/bundledCatalog.json";
import { validateCatalog } from "./catalog";
import {
  createInitialEvidenceSelection,
  cycleEvidenceState,
  getEnabledEvidences,
  getEvidencesByState,
  getImpossibleEvidences,
  getPossibleGhosts,
  setEvidenceState,
  shouldResetOnDifficultyChange,
} from "./evidenceSolver";
import type { Catalog, EvidenceSelection, EvidenceSlug } from "./types";

const catalog = validateCatalog(bundledCatalog);

const confirmed = (
  evidenceSelection: EvidenceSelection,
  ...evidences: EvidenceSlug[]
) =>
  evidences.reduce(
    (selection, evidence) => setEvidenceState(selection, evidence, "confirmed"),
    evidenceSelection,
  );

const excluded = (
  evidenceSelection: EvidenceSelection,
  ...evidences: EvidenceSlug[]
) =>
  evidences.reduce(
    (selection, evidence) => setEvidenceState(selection, evidence, "excluded"),
    evidenceSelection,
  );

const possibleSlugs = (
  evidenceSelection: EvidenceSelection,
  difficulty: Parameters<typeof getPossibleGhosts>[2] = "intermediate",
) => getPossibleGhosts(catalog, evidenceSelection, difficulty).map((ghost) => ghost.slug);

const titlesWithEvidence = (evidence: EvidenceSlug) =>
  catalog.ghosts
    .filter((ghost) => ghost.evidences.includes(evidence))
    .map((ghost) => ghost.slug);

describe("evidence solver", () => {
  it("starts with all evidences unknown", () => {
    const selection = createInitialEvidenceSelection(catalog);

    expect(getEvidencesByState(selection, "confirmed")).toEqual([]);
    expect(getEvidencesByState(selection, "excluded")).toEqual([]);
    expect(getEvidencesByState(selection, "unknown")).toEqual(
      catalog.evidences.map((evidence) => evidence.slug),
    );
  });

  it("sets confirmed and excluded evidence state", () => {
    let selection = createInitialEvidenceSelection(catalog);
    selection = setEvidenceState(selection, "emf", "confirmed");
    selection = setEvidenceState(selection, "dots", "excluded");

    expect(getEvidencesByState(selection, "confirmed")).toEqual(["emf"]);
    expect(getEvidencesByState(selection, "excluded")).toEqual(["dots"]);
  });

  it("cycles unknown to confirmed to excluded to unknown", () => {
    let selection = createInitialEvidenceSelection(catalog);

    selection = cycleEvidenceState(selection, "emf");
    expect(selection.emf).toBe("confirmed");
    selection = cycleEvidenceState(selection, "emf");
    expect(selection.emf).toBe("excluded");
    selection = cycleEvidenceState(selection, "emf");
    expect(selection.emf).toBe("unknown");
  });

  it("preserves multiple confirmed and mixed state lists", () => {
    let selection = createInitialEvidenceSelection(catalog);
    selection = confirmed(selection, "emf", "spirit_box");
    selection = excluded(selection, "ghost_orb", "dots");

    expect(getEvidencesByState(selection, "confirmed")).toEqual([
      "emf",
      "spirit_box",
    ]);
    expect(getEvidencesByState(selection, "excluded")).toEqual([
      "ghost_orb",
      "dots",
    ]);
  });

  it("reset is equivalent to a new initial state", () => {
    const changed = confirmed(createInitialEvidenceSelection(catalog), "emf");
    const reset = createInitialEvidenceSelection(catalog);

    expect(changed).not.toEqual(reset);
    expect(reset).toEqual(createInitialEvidenceSelection(catalog));
  });

  it("returns all ghosts with no evidence selected", () => {
    expect(possibleSlugs(createInitialEvidenceSelection(catalog))).toEqual(
      catalog.ghosts.map((ghost) => ghost.slug),
    );
  });

  it("filters by one confirmed evidence", () => {
    const selection = confirmed(createInitialEvidenceSelection(catalog), "emf");

    expect(possibleSlugs(selection).sort()).toEqual(titlesWithEvidence("emf").sort());
  });

  it("filters by multiple confirmed evidences with intersection semantics", () => {
    const selection = confirmed(
      createInitialEvidenceSelection(catalog),
      "emf",
      "spirit_box",
    );
    const expected = catalog.ghosts
      .filter(
        (ghost) =>
          ghost.evidences.includes("emf") && ghost.evidences.includes("spirit_box"),
      )
      .map((ghost) => ghost.slug);

    expect(possibleSlugs(selection).sort()).toEqual(expected.sort());
  });

  it("applies forced evidence exclusions by slug", () => {
    let selection = excluded(createInitialEvidenceSelection(catalog), "fingerprints");
    expect(possibleSlugs(selection, "insane")).not.toContain("obake");

    selection = excluded(createInitialEvidenceSelection(catalog), "spirit_box");
    expect(possibleSlugs(selection, "insane")).not.toContain("moroi");
    expect(possibleSlugs(selection, "insane")).not.toContain("deogen");

    selection = excluded(createInitialEvidenceSelection(catalog), "ghost_orb");
    expect(possibleSlugs(selection, "insane")).not.toContain("mimic");

    selection = excluded(createInitialEvidenceSelection(catalog), "freezing_temp");
    expect(possibleSlugs(selection, "insane")).not.toContain("hantu");
  });

  it("uses Nightmare pair logic for excluded evidences", () => {
    const selection = excluded(
      createInitialEvidenceSelection(catalog),
      "emf",
      "spirit_box",
    );

    expect(possibleSlugs(selection, "nightmare")).not.toContain("spirit");
    expect(possibleSlugs(selection, "nightmare")).toContain("phantom");
  });

  it("uses Insane triplet logic for excluded evidences", () => {
    const base = createInitialEvidenceSelection(catalog);
    const pair = excluded(base, "emf", "spirit_box");
    const triplet = excluded(base, "emf", "spirit_box", "ghost_writing");

    expect(possibleSlugs(pair, "insane")).toContain("spirit");
    expect(possibleSlugs(triplet, "insane")).not.toContain("spirit");
  });

  it("detects impossible evidences", () => {
    const selection = confirmed(
      createInitialEvidenceSelection(catalog),
      "emf",
      "spirit_box",
    );

    expect(getImpossibleEvidences(catalog, selection)).toEqual([
      "fingerprints",
      "ghost_orb",
    ]);
  });

  it("keeps Mimic Ghost Orb enabled as a special case", () => {
    const selection = confirmed(
      createInitialEvidenceSelection(catalog),
      "spirit_box",
      "fingerprints",
    );

    expect(getEnabledEvidences(catalog, selection, "nightmare")).toContain("ghost_orb");
  });

  it("reports when difficulty change should reset over-cap evidence state", () => {
    const selection = confirmed(
      createInitialEvidenceSelection(catalog),
      "emf",
      "spirit_box",
    );

    expect(shouldResetOnDifficultyChange(selection, "insane")).toBe(true);
    expect(shouldResetOnDifficultyChange(selection, "nightmare")).toBe(false);
  });
});

describe("catalog-specific matching", () => {
  it("matches ghost evidence slugs from the catalog", () => {
    const fixture: Catalog = {
      ...catalog,
      evidences: [
        { slug: "custom_a", title: "Custom A", sort_order: 0 },
        { slug: "custom_b", title: "Custom B", sort_order: 1 },
      ],
      ghosts: [
        {
          slug: "one",
          title: "One",
          evidences: ["custom_a"],
          behavior: "Behavior",
          advantages: "Advantages",
          strategy: "Strategy",
          sort_order: 0,
        },
      ],
    };
    const selection = setEvidenceState(
      createInitialEvidenceSelection(fixture),
      "custom_a",
      "confirmed",
    );

    expect(getPossibleGhosts(fixture, selection, "professional")).toHaveLength(1);
  });
});
