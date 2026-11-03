import { it, expect } from "vitest";
import { chat, resolvePrograms } from "../lib/chat";
import { catalog } from "../lib/db";
import { resolveIntent, type InterpretedIntent } from "../lib/interpretation";
const empty = { programIds: [], jurisdictionIds: [], pendingIds: [] };
it("exact concentration outranks its contained parent program name", () => {
  const r = chat(
    "Does Master of Accountancy in Accounting (Tax Accounting concentration) meet requirements in Texas?",
  );
  expect(r.records?.[0].id).toBe("ACCT-MACC-TAXX-M-");
  expect(r.choices).toBeUndefined();
});
it("degree MS is not removed before exact official-name matching", () => {
  const r = chat(
    "Does MS in Civil Engineering in Civil Engineering (Geotechnical Engineering concentration) meet requirements in California?",
  );
  expect(r.records?.[0].id).toBe("CEGR-MSCE-GTEN-M-");
});
it("explicit parent and concentration comparison retains both names", () => {
  const r = chat(
    "Compare Master of Accountancy in Accounting and Master of Accountancy in Accounting (Tax Accounting concentration) in Texas",
  );
  expect(r.records?.map((r) => r.id).sort()).toEqual(
    ["ACCT-MACC--M-", "ACCT-MACC-TAXX-M-"].sort(),
  );
});
it("MEd abbreviation resolves Reading Education without guessing", () =>
  expect(
    resolvePrograms("Reading Education MEd", catalog().programs).matches.map(
      (p) => p.id,
    ),
  ).toEqual(["READ-MED-DE--D-"]));
it("MSN abbreviation preserves the nursing degree", () =>
  expect(
    resolvePrograms(
      "Family Nurse Practitioner MSN",
      catalog().programs,
    ).matches.map((p) => p.id),
  ).toEqual(["NUAC-MSN-NUFP-M-"]));
it("program-specific pathway intent performs the official lookup", () => {
  const i: InterpretedIntent = {
    intent: "pathway",
    programQueries: ["Family Nurse Practitioner MSN"],
    jurisdictionQueries: ["Kansas"],
    usePreviousProgram: false,
    usePreviousJurisdiction: false,
    needsClarification: false,
  };
  const r = resolveIntent(i, empty, chat("unresolved"));
  expect(r.records?.[0]).toMatchObject({
    id: "NUAC-MSN-NUFP-M-",
    jurisdiction: "Kansas",
    category: "no_pathway",
  });
});
it("broad workbook question is not reduced to source-only when model mislabels it", () => {
  const i: InterpretedIntent = {
    intent: "source",
    programQueries: ["Advanced Standing Architecture master's"],
    jurisdictionQueries: ["American Samoa"],
    usePreviousProgram: false,
    usePreviousJurisdiction: false,
    needsClarification: false,
  };
  const r = resolveIntent(
    i,
    empty,
    chat("unresolved"),
    "Please explain what the workbook actually knows for this program in American Samoa.",
  );
  expect(r.records?.[0].raw).toBe("Unable to determine");
});

it("MS degree inside a full name does not create a Mississippi comparison", () => {
  const r = chat(
    "Does MS in Civil Engineering in Civil Engineering (Geotechnical Engineering concentration) meet requirements in California?",
  );
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0].jurisdiction).toBe("California");
});
it("a guarantee is refused even when model flags unresolved details", () => {
  const i: InterpretedIntent = {
    intent: "guarantee",
    programQueries: [],
    jurisdictionQueries: [],
    usePreviousProgram: false,
    usePreviousJurisdiction: false,
    needsClarification: true,
  };
  expect(resolveIntent(i, empty, chat("unresolved")).text).toContain(
    "does not guarantee",
  );
});

it("general pathway definition needs no missing program details", () => {
  const i: InterpretedIntent = {
    intent: "pathway",
    programQueries: [],
    jurisdictionQueries: [],
    usePreviousProgram: false,
    usePreviousJurisdiction: false,
    needsClarification: true,
  };
  expect(resolveIntent(i, empty, chat("unresolved")).text).toContain(
    "does not directly satisfy",
  );
});

it("double spaces in an MS official name do not create Mississippi records", () => {
  const r = chat(
    "Does MS  in  Civil  Engineering  in  Civil  Engineering  (Geotechnical  Engineering  concentration) meet requirements in California?",
  );
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0]).toMatchObject({
    id: "CEGR-MSCE-GTEN-M-",
    jurisdiction: "California",
  });
});
it("removed parentheses in an MS official name preserve the requested state", () => {
  const r = chat(
    "Does MS in Civil Engineering in Civil Engineering Geotechnical Engineering concentration meet requirements in California?",
  );
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0].jurisdiction).toBe("California");
});

it("Advanced Standing without a discipline does not silently choose Architecture", () => {
  const r = chat("Advanced Standing in California");
  expect(r.kind).toBe("clarify");
  expect(r.records).toBeUndefined();
  expect(r.choices?.map((p) => p.id).sort()).toEqual(
    ["ARMR-MARCH-ADVS-M-", "SOWK-MSW-ADVC-M-", "SOWK-MSW-DE-ADVC-D-"].sort(),
  );
});
it("Advanced Standing Social Work retains its two verified campus variants", () => {
  const r = chat("Advanced Standing Social Work in California");
  expect(r.kind).toBe("clarify");
  expect(r.choices).toHaveLength(2);
  expect(r.choices?.every((p) => p.degree === "MSW")).toBe(true);
});
it("PhD abbreviation resolves the specified engineering concentration", () => {
  expect(
    chat("PhD in Civil Engineering Structural Engineering in California")
      .records?.[0].id,
  ).toBe("CEGR-PHD-STEN-M-");
});
it("master credential excludes post-master certificates in school counseling", () => {
  const r = chat("School Counseling masters in California");
  expect(r.records?.[0].id).toBe("CNSL-MA-CGSL-M-");
  expect(r.choices).toBeUndefined();
});
