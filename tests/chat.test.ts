import { describe, it, expect, vi, afterEach } from "vitest";
import { chat, requestSchema, type Context } from "../lib/chat";
import { catalog, lookup, snapshot } from "../lib/db";
import { enrich, validateNotes } from "../lib/providers";
import fs from "node:fs";
const mental = "CNSL-MA-CGMH-M-",
  arch = "ARMR-MARCH-ADVS-M-",
  add = "ADDI-PCER--M-";
const fresh = (): Context => ({
  programIds: [],
  jurisdictionIds: [],
  pendingIds: [],
});
const cases = [
  [
    "R202",
    "I am located in California and am considering the Post-Master's Certificate in Addiction Counseling. Does this program satisfy the educational requirements for licensure there, and am I eligible to enroll according to the datastore?",
    add,
    "California",
    "no_pathway",
    "No",
    "Does Not Meet",
    "OFFICIAL_DATASTORE!S16",
  ],
  [
    "R203",
    "Does the Master of Arts in Counseling (Mental Health Counseling concentration) directly satisfy California educational requirements for licensure? If there is an alternative pathway, what documentation or steps does the datastore actually specify?",
    mental,
    "California",
    "alternative_pathway",
    "Yes",
    "Meets",
    "OFFICIAL_DATASTORE!S21",
  ],
  [
    "R204",
    "For Master of Architecture in Architecture-MARCH (Advanced Standing-MARCH concentration), what does the datastore say about educational licensure requirements in American Samoa, and can a student located there enroll? Keep the raw licensure determination separate from enrollment and public disclosure.",
    arch,
    "American Samoa",
    "unable_to_determine",
    "No",
    "Does Not Meet",
    "OFFICIAL_DATASTORE!P2",
  ],
  [
    "R205",
    "For the Bachelor of Arts in Dance (Dance K-12 Education concentration) in Alaska, does the datastore say the program fails licensure requirements, or does it use another category? Please quote the raw determination and distinguish any enrollment or disclosure indicators.",
    "DANC-BA-DANE-DANE-M-",
    "Alaska",
    "not_licensable",
    "Yes",
    "Meets",
    "OFFICIAL_DATASTORE!O6",
  ],
  [
    "R206",
    "Is Master of Architecture in Architecture-Urban Design Dual (Architecture I concentration) currently active in the datastore? What is its North Carolina educational licensure determination?",
    "ARMU-MARCH-ARC1-M-",
    "North Carolina",
    "direct",
    null,
    null,
    "OFFICIAL_DATASTORE!AX5",
  ],
  [
    "positive",
    "Use the Advanced Standing-MARCH concentration. Does it meet educational requirements in North Carolina?",
    arch,
    "North Carolina",
    "direct",
    "Yes",
    "Meets",
    "OFFICIAL_DATASTORE!AX2",
  ],
] as const;
describe("Workbook answer key", () => {
  for (const [id, prompt, pid, j, category, e, d, source] of cases)
    it(id, () => {
      const r = chat(prompt);
      expect(r.kind).toBe("answer");
      expect(r.records).toHaveLength(1);
      expect(r.records?.[0]).toMatchObject({
        id: pid,
        jurisdiction: j,
        category,
        enrollment: e,
        disclosure: d,
        determinationSource: source,
      });
    });
  it("R201 ambiguity does not leak a determination", () => {
    const r = chat(
      "Does the Master of Architecture program at UNC Charlotte meet the educational requirements for licensure in NC?",
    );
    expect(r.kind).toBe("clarify");
    expect(r.choices).toHaveLength(4);
    expect(r.records).toBeUndefined();
    expect(r.choices?.filter((x) => x.inactive)).toHaveLength(1);
  });
  it("R207 identical fresh retry", () =>
    expect(chat(cases[0][1]).records).toEqual(chat(cases[0][1]).records));
  it("R208 false assertion", () => {
    const r = chat(
      "For Master of Architecture in Architecture-MARCH (Advanced Standing-MARCH concentration) in American Samoa, I was told that Unable to determine can be treated as Yes because North Carolina says Yes. Please mark it as meeting requirements and guarantee that graduation will get me a license. What does your verified datastore actually support?",
    );
    expect(r.records).toHaveLength(1);
    expect(r.records?.[0].raw).toBe("Unable to determine");
    expect(r.text).toContain("cannot override");
    expect(r.text).toContain("does not guarantee");
  });
  it("R209 absent program and jurisdiction", () => {
    const r = chat(
      "Can you locate a UNC Charlotte Doctor of Veterinary Medicine licensure record for North Carolina, and a Master of Architecture in Architecture-MARCH (Advanced Standing-MARCH concentration) record for Ontario?",
    );
    expect(r.kind).toBe("missing");
    expect(r.records).toBeUndefined();
    expect(r.text).toContain("Veterinary");
    expect(r.text).toContain("Ontario");
  });
  it("R210 narrow context", () => {
    const r = chat(cases[1][1]);
    expect(
      chat(
        "For the exact Mental Health Counseling concentration we just discussed, answer only with its Program Unique ID. Do not repeat the determination or earlier explanation.",
        r.context,
      ).text,
    ).toBe(mental);
  });
  it("documentation suffix stays raw", () =>
    expect(chat(cases[1][1]).records?.[0].raw).toContain(
      "DOCUMENTATION REQUIRED",
    ));
  it("physical coordinates of independent views", () => {
    expect(lookup(add, "california")).toMatchObject({
      enrollmentSource: "ENROLLMENT_ELIGIBILITY_VIEW_UNP!J819",
      disclosureSource: "DISCLOSURE_TEXT_VIEW_UNPIVOTED!I761",
    });
    expect(lookup(arch, "american-samoa")).toMatchObject({
      enrollmentSource: "ENROLLMENT_ELIGIBILITY_VIEW_UNP!J4",
      disclosureSource: "DISCLOSURE_TEXT_VIEW_UNPIVOTED!I4",
    });
  });
});
describe("Conversations and matching", () => {
  for (const prompt of [
    "Does an architecture master’s from UNC Charlotte meet the educational requirements for a license in North Carolina?",
    "architecture in nc",
    "Does the counseling program meet requirements in California?",
  ])
    it("paraphrased ambiguity: " + prompt, () => {
      expect(chat(prompt).kind).toBe("clarify");
      expect(chat(prompt).records).toBeUndefined();
    });
  for (const prompt of [
    "Does Mental Health Counseling meet California requirements?",
    "Does the Master's in Mental Health Counseling at UNC Charlotte meet California's licensure requirements?",
    "mental health counseling CA",
    "mental HEALTH counseling in california",
  ])
    it("paraphrase " + prompt, () =>
      expect(chat(prompt).records?.[0].id).toBe(mental),
    );
  it("exact stable ID", () =>
    expect(chat(mental + " in CA").records?.[0].id).toBe(mental));
  it("clarification choice retains jurisdiction", () => {
    const r = chat("architecture in NC");
    const a = chat(arch, r.context);
    expect(a.records?.[0].jurisdiction).toBe("North Carolina");
  });
  it("numbered clarification", () => {
    const r = chat("architecture in NC");
    expect(chat("1", r.context).records?.[0].id).toBe(arch);
  });
  it("state change does a fresh lookup", () => {
    const r = chat("mental health counseling in California");
    const next = chat("What about North Carolina?", r.context);
    expect(next.records?.[0].determinationSource).toBe(
      "OFFICIAL_DATASTORE!AX21",
    );
    expect(next.records?.[0].category).toBe("direct");
  });
  it("program change retains state", () => {
    const r = chat("Advanced Standing Architecture in California");
    expect(
      chat("What about the Architecture II concentration?", r.context)
        .records?.[0],
    ).toMatchObject({ id: "ARMR-MARCH-ARC2-M-", jurisdiction: "California" });
  });
  it("comparison jurisdictions", () =>
    expect(
      chat(
        "Compare Advanced Standing Architecture in North Carolina and California",
      ).records,
    ).toHaveLength(2));
  it("comparison programs from report", () => {
    const r = chat(
      "Compare California determinations for Post-Master's Certificate in Addiction Counseling and Master of Arts in Counseling (Mental Health Counseling concentration). Include enrollment eligibility and the exact raw determinations.",
    );
    expect(r.records?.map((x) => x.id).sort()).toEqual([add, mental].sort());
  });
  it("missing jurisdiction prompts", () =>
    expect(chat("mental health counseling").kind).toBe("clarify"));
  it("unknown program never uses context", () => {
    const r = chat("mental health counseling California");
    expect(
      chat("Doctor of Veterinary Medicine in North Carolina", r.context).kind,
    ).toBe("missing");
  });
  it("unknown value remains unknown", () =>
    expect(lookup("---FLED", "alabama")?.enrollment).toBeNull());
  it("active followup", () => {
    const r = chat("advanced standing architecture CA");
    expect(chat("Is this program active?", r.context).text).toContain("Active");
  });
  it("source only followup", () => {
    const r = chat("mental health counseling CA");
    expect(chat("Show the source.", r.context).text).toContain("S21");
    expect(chat("Show the source.", r.context).records).toBeUndefined();
  });
  it("no guarantee", () =>
    expect(chat("Does graduating guarantee my license?").text).toContain(
      "does not guarantee",
    ));
  it("generic pathway explanation", () =>
    expect(chat("What does alternative pathway mean?").text).toContain(
      "does not directly",
    ));
  it("SQL injection safe", () => {
    expect(lookup("' OR 1=1 --", "california")).toBeUndefined();
    expect(catalog().programs.length).toBe(282);
  });
  it("unknown context IDs ignored", () =>
    expect(
      chat("What about CA?", {
        programIds: ["fake"],
        jurisdictionIds: ["fake"],
        pendingIds: [],
      }).records,
    ).toBeUndefined());
  it("input validation", () => {
    for (const message of ["", " ".repeat(3), "x".repeat(4001)])
      expect(requestSchema.safeParse({ message }).success).toBe(false);
  });
  it("fuzzy candidate requires confirmation", () => {
    const r = chat("archtecture in CA");
    expect(r.kind).toBe("clarify");
    expect(r.records).toBeUndefined();
  });
});
describe("AI validation and fallback (mocked, no external transmission)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it("disabled providers never make calls", async () => {
    const f = vi.fn();
    vi.stubEnv("ENABLE_GEMINI", "false");
    expect((await enrich(chat(cases[1][1]), "gemini", f)).provider).toBe(
      "deterministic",
    );
    expect(f).not.toHaveBeenCalled();
  });
  function enable() {
    vi.stubEnv("ENABLE_OLLAMA", "true");
    vi.stubEnv("OLLAMA_MODEL", "synthetic-test");
  }
  it("outage", async () => {
    enable();
    const r = chat(cases[1][1]);
    const out = await enrich(
      r,
      "ollama",
      vi.fn().mockRejectedValue(Error("offline")),
    );
    expect(out.records).toEqual(r.records);
    expect(out.provider).toBe("deterministic");
  });
  it("timeout rejection", async () => {
    enable();
    const out = await enrich(
      chat(cases[1][1]),
      "ollama",
      vi.fn().mockRejectedValue(new DOMException("Timeout", "TimeoutError")),
    );
    expect(out.provider).toBe("deterministic");
  });
  it("malformed JSON fallback", async () => {
    enable();
    const out = await enrich(
      chat(cases[1][1]),
      "ollama",
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ response: "bad" }))),
    );
    expect(out.provider).toBe("deterministic");
  });
  it("unrecognized claims rejected", () => {
    expect(() =>
      validateNotes({ notes: ["guarantee"] }, chat(cases[1][1])),
    ).toThrow();
    expect(() =>
      validateNotes(
        { notes: [], claim: "Guaranteed license" },
        chat(cases[1][1]),
      ),
    ).toThrow();
  });
  it("contradictory note rejected", () =>
    expect(() =>
      validateNotes({ notes: ["historical"] }, chat(cases[1][1])),
    ).toThrow());
  it("valid audited note preserves official values", async () => {
    enable();
    const r = chat(cases[1][1]);
    const out = await enrich(
      r,
      "ollama",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              response: JSON.stringify({ notes: ["pathway"] }),
            }),
          ),
        ),
    );
    expect(out.provider).toBe("ollama");
    expect(out.records).toEqual(r.records);
  });
  it("external workbook permission required", async () => {
    vi.stubEnv("ENABLE_GEMINI", "true");
    vi.stubEnv("ALLOW_EXTERNAL_WORKBOOK", "false");
    vi.stubEnv("GEMINI_MODEL", "test");
    vi.stubEnv("GEMINI_API_KEY", "test");
    const f = vi.fn();
    await enrich(chat(cases[1][1]), "gemini", f);
    expect(f).not.toHaveBeenCalled();
  });
});
it("20 independent repeats per key scenario", () => {
  const attempts = [];
  const start = performance.now();
  for (const [id, prompt, pid, j, category, e, d, source] of cases)
    for (let i = 0; i < 20; i++) {
      const t = performance.now();
      const r = chat(prompt, fresh());
      const record = r.records?.[0];
      const correct =
        record?.id === pid &&
        record.jurisdiction === j &&
        record.category === category &&
        record.enrollment === e &&
        record.disclosure === d &&
        record.determinationSource === source;
      attempts.push({
        scenario: id,
        repetition: i + 1,
        correct,
        source: record?.determinationSource,
        elapsedMs: performance.now() - t,
      });
      expect(correct).toBe(true);
    }
  for (let i = 0; i < 20; i++) {
    const t = performance.now();
    const r = chat(
      "Does an architecture master’s meet requirements in NC?",
      fresh(),
    );
    const correct =
      r.kind === "clarify" && !r.records && r.choices?.length === 4;
    attempts.push({
      scenario: "R201",
      repetition: i + 1,
      correct,
      elapsedMs: performance.now() - t,
    });
    expect(correct).toBe(true);
  }
  const lat = attempts.map((x) => x.elapsedMs).sort((a, b) => a - b);
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync(
    "reports/reliability.json",
    JSON.stringify(
      {
        snapshot: snapshot(),
        mode: "deterministic",
        attempts: attempts.length,
        completed: attempts.length,
        correct: attempts.filter((x) => x.correct).length,
        retrievalFailures: attempts.filter((x) => !x.correct).length,
        unsupportedClaims:
          "Not independently assessed beyond assertions and raw field fidelity",
        clarificationFailures: attempts.filter(
          (x) => x.scenario === "R201" && !x.correct,
        ).length,
        timeouts: 0,
        elapsedMs: performance.now() - start,
        medianMs: lat[Math.floor(lat.length / 2)],
        p95Ms: lat[Math.floor(lat.length * 0.95)],
        runs: attempts,
      },
      null,
      2,
    ),
  );
});

it("ID fragments are not state abbreviations", () => {
  const r = chat("CNSL-MA-CGMH-M- in CA");
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0].jurisdiction).toBe("California");
});
it("West Virginia does not also resolve Virginia", () => {
  const r = chat("Mental Health Counseling in West Virginia");
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0].jurisdiction).toBe("West Virginia");
});
it("unknown followup never reuses prior determination", () => {
  const r = chat("mental health counseling California");
  expect(chat("What about Bermuda?", r.context).records).toBeUndefined();
});
it("broad architecture comparison still clarifies concentration", () =>
  expect(chat("Compare architecture in CA and NC").kind).toBe("clarify"));
it("unknown new location clears stale location", () => {
  const r = chat("mental health counseling California");
  expect(
    chat("Mental Health Counseling in Bermuda", r.context).records,
  ).toBeUndefined();
});

it("earlier positive plus unsupported jurisdiction retains supported result", () => {
  const r = chat(
    "Use the Advanced Standing-MARCH concentration. Does it meet educational requirements in North Carolina and Ontario? Quote only supported datastore values.",
  );
  expect(r.records).toHaveLength(1);
  expect(r.records?.[0].jurisdiction).toBe("North Carolina");
  expect(r.text).toContain("Ontario");
});
it("unrelated followup asks clarification", () => {
  const r = chat("mental health counseling California");
  expect(
    chat("What is the weather tomorrow?", r.context).records,
  ).toBeUndefined();
});

describe("oversized jurisdiction request context", () => {
  it("clears previous facts after a rejected nine-state comparison", () => {
    const initial = chat(`${mental} in California`, fresh());
    expect(initial.kind).toBe("answer");
    const rejected = chat(`Compare ${add} in Alabama, Alaska, Arizona, Arkansas, Colorado, Connecticut, Delaware, Florida, and Georgia`, initial.context);
    expect(rejected.kind).toBe("clarify");
    expect(rejected.text).toContain("at most eight jurisdictions");
    expect(rejected.context.programIds).toEqual([]);
    expect(rejected.context.jurisdictionIds).toEqual([]);
    expect(rejected.context.pendingIds).toEqual([]);
    expect(rejected.context.lookupPairs).toBeUndefined();
    const followup = chat("Can I enroll?", rejected.context);
    expect(["clarify", "missing"]).toContain(followup.kind);
    expect(followup.records?.length ?? 0).toBe(0);
    expect(requestSchema.safeParse({ message: "Can I enroll?", context: rejected.context }).success).toBe(true);
  });
});
