import { z } from "zod";
import {
  catalog,
  lookup,
  type Program,
  type RecordValue,
  type Jurisdiction,
} from "./db";
export const contextSchema = z.object({
  programIds: z.array(z.string().max(120)).max(8).default([]),
  jurisdictionIds: z.array(z.string().max(100)).max(8).default([]),
  pendingIds: z.array(z.string().max(120)).max(300).default([]),
  lookupPairs: z
    .array(
      z
        .object({
          programId: z.string().max(120),
          jurisdictionId: z.string().max(100),
        })
        .strict(),
    )
    .max(64)
    .optional(),
});
export type Context = z.infer<typeof contextSchema>;
export const requestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  context: contextSchema.default({
    programIds: [],
    jurisdictionIds: [],
    pendingIds: [],
  }),
  interpretation: z.enum(["local", "gemini"]).default("local"),
  provider: z
    .enum(["deterministic", "gemini", "ollama"])
    .default("deterministic"),
});
export type Reply = {
  interpretation?: "local" | "gemini" | "fallback";
  clarificationReason?: "unresolved_comparison_location";
  interpretationNote?: string;
  kind: "answer" | "clarify" | "missing" | "info";
  text: string;
  context: Context;
  records?: RecordValue[];
  choices?: Program[];
  provider?: string;
  providerNote?: string;
  elapsedMs?: number;
};
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// Preserve original character positions while normalizing a full name so
// punctuation and repeated spaces cannot expose degree codes as state codes.
function normalizedOffsets(message: string) {
  let text = "";
  const offsets: number[] = [];
  for (let i = 0; i < message.length; i++)
    for (const ch of message[i].toLowerCase().normalize("NFKD")) {
      if (ch === "'" || ch === "’") continue;
      const next = /[a-z0-9]/.test(ch) ? ch : " ";
      if (next === " " && (!text || text.endsWith(" "))) continue;
      text += next;
      offsets.push(i);
    }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1);
    offsets.pop();
  }
  return { text, offsets };
}
function maskOfficialNames(message: string, programs: Program[]) {
  const { text, offsets } = normalizedOffsets(message);
  const chars = message.split("");
  for (const program of matchedOfficialNames(message, programs)) {
    const name = normalize(program.name);
    let at = 0;
    while ((at = text.indexOf(name, at)) >= 0) {
      const end = at + name.length;
      if (
        (at === 0 || text[at - 1] === " ") &&
        (end === text.length || text[end] === " ")
      )
        chars.fill("_", offsets[at], offsets[end - 1] + 1);
      at++;
    }
  }
  return chars.join("");
}
const stop = new Set(
  "does do is are the a an at in of for to and or with from program programs concentration requirements educational licensure license unc charlotte meet satisfy can i enroll located considering according datastore please what about masters master bachelor arts science certificate graduate post this it its says tell me whether my".split(
    " ",
  ),
);
function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = old;
    }
  }
  return row[b.length];
}
export function matchedOfficialNames(
  message: string,
  programs: Program[],
): Program[] {
  const n = normalize(message);
  const occurrences: { program: Program; start: number; end: number }[] = [];
  for (const program of programs) {
    const name = normalize(program.name);
    let start = 0;
    while ((start = n.indexOf(name, start)) >= 0) {
      const end = start + name.length;
      if (
        (start === 0 || n[start - 1] === " ") &&
        (end === n.length || n[end] === " ")
      )
        occurrences.push({ program, start, end });
      start++;
    }
  }
  return programs.filter((program) =>
    occurrences.some(
      (o) =>
        o.program.id === program.id &&
        !occurrences.some(
          (long) =>
            long.start <= o.start &&
            long.end >= o.end &&
            long.end - long.start > o.end - o.start,
        ),
    ),
  );
}
function credentialMatches(query: string, program: Program): boolean {
  const degree = program.degree || "";
  const name = normalize(program.name);
  if (/\bpost masters?\b/.test(query) && /certificate/.test(query))
    return degree === "PCER";
  if (/\bcertificate\b/.test(query))
    return /\bgraduate certificate\b/.test(query)
      ? degree === "CERT"
      : ["CERT", "PCER"].includes(degree);
  if (/\bdoctor of philosophy\b/.test(query)) return degree === "PHD";
  if (/\bdoctor of nursing practice\b/.test(query)) return degree === "DNP";
  if (/\bdoctor of education\b/.test(query)) return degree === "EDD";
  if (/\bdoctor(?:al|ate)?\b/.test(query))
    return ["PHD", "DNP", "EDD"].includes(degree);
  if (/\bbachelor of fine arts\b/.test(query))
    return name.startsWith("bachelor of fine arts");
  if (/\bbachelor of arts\b/.test(query))
    return name.startsWith("bachelor of arts");
  if (/\bbachelor\b/.test(query)) return degree.startsWith("B");
  if (/\bmaster of architecture\b/.test(query)) return degree === "MARCH";
  if (/\bmaster of accountancy\b/.test(query)) return degree === "MACC";
  if (/\bmaster of education\b/.test(query)) return degree === "MED";
  if (/\bmaster of social work\b/.test(query)) return degree === "MSW";
  if (/\bmaster of arts in teaching\b/.test(query)) return degree === "MAT";
  if (/\bmaster of arts\b/.test(query)) return degree === "MA";
  if (/\bmaster of science in nursing\b/.test(query)) return degree === "MSN";
  if (/\bmaster of science\b/.test(query)) return degree.startsWith("MS");
  if (/\bmasters?\b/.test(query)) return degree.startsWith("M");
  return true;
}
export function resolvePrograms(
  message: string,
  programs: Program[],
): { matches: Program[]; fuzzy: boolean } {
  const n = normalize(message)
    .replace(/\bmed\b/g, "master of education")
    .replace(/\bmsn\b/g, "master of science in nursing")
    .replace(/\bma\b/g, "master of arts")
    .replace(/\bbsn\b/g, "bachelor of science in nursing")
    .replace(/\bphd\b/g, "doctor of philosophy")
    .replace(/\bdoctorate\b/g, "doctor")
    .replace(/\bedd\b/g, "doctor of education")
    .replace(/\bdnp\b/g, "doctor of nursing practice")
    .replace(/\bmacc\b/g, "master of accountancy")
    .replace(/\bmarch\b/g, "master of architecture")
    .replace(/\bbsw\b/g, "bachelor of social work")
    .replace(/\bmsw\b/g, "master of social work")
    .replace(/\bbfa\b/g, "bachelor of fine arts")
    .replace(/\bba\b/g, "bachelor of arts")
    .replace(/\bbs\b/g, "bachelor of science")
    .replace(/\bms\b/g, "master of science")
    .replace(/\bcert\b/g, "certificate");
  const ids = programs.filter((p) =>
    message.toLowerCase().includes(p.id.toLowerCase()),
  );
  if (ids.length) return { matches: ids, fuzzy: false };
  const full = matchedOfficialNames(message, programs);
  if (full.length) return { matches: full, fuzzy: false };
  const candidates = programs.filter((p) => credentialMatches(n, p));
  // Controlled domain terms narrow candidates, never create records.
  let terms = n.split(" ").filter((t) => !stop.has(t));
  if (/mental health/.test(n)) terms = ["mental", "health", "counseling"];
  else if (/addiction/.test(n))
    terms = [
      "addiction",
      "counseling",
      ...(/certificate|post master/.test(n) ? ["post"] : []),
    ];
  else if (/advanced standing/.test(n) && /architecture|march/.test(n))
    terms = ["architecture", "advanced", "standing"];
  else if (/social work/.test(n))
    terms = [
      "social",
      "work",
      ...(/advanced standing/.test(n) ? ["advanced", "standing"] : []),
    ];
  else if (/architecture|architectur/.test(n))
    terms = [
      "architecture",
      ...(/urban|dual/.test(n) ? ["dual"] : []),
      ...(/architecture ii\b|architecture 2\b/.test(n)
        ? ["ii"]
        : /architecture i\b|architecture 1\b/.test(n)
          ? ["i"]
          : []),
    ];
  else if (/accountancy|accounting/.test(n)) {
    // Match verified concentration labels even when the user places them
    // before the degree. Credential filtering still applies to every record.
    const concentrations = programs
      .filter((p) => p.degree === "MACC")
      .flatMap((p) => {
        const label = /\((.+) concentration\)/i.exec(p.name)?.[1];
        return label && n.includes(normalize(label)) ? [normalize(label)] : [];
      });
    if (concentrations.length === 1) terms = concentrations[0].split(" ");
  } else if (/dance/.test(n)) terms = ["dance"];
  else if (/counsel/.test(n))
    terms = ["counseling", ...(/school/.test(n) ? ["school"] : [])];
  if (!terms.length) return { matches: [], fuzzy: false };
  const exact = candidates.filter((p) => {
    const words = normalize(p.name).split(" ");
    return terms.every((t) => words.includes(t));
  });
  if (exact.length) return { matches: exact, fuzzy: false };
  // Fuzzy candidates require confirmation, including a single candidate.
  const useful = terms.filter((t) => t.length >= 5);
  const fuzzy = candidates.filter((p) => {
    const words = normalize(p.name).split(" ");
    return (
      useful.length > 0 &&
      useful.every((t) =>
        words.some((w) => w === t || (t.length >= 6 && distance(t, w) <= 1)),
      )
    );
  });
  return { matches: fuzzy, fuzzy: fuzzy.length > 0 };
}
function resolveJurisdictions(
  message: string,
  programs: Program[],
  jurisdictions: Jurisdiction[],
) {
  // Full names first. Abbreviations are accepted uppercase or after a jurisdiction preposition.
  let jurisdictionText = maskOfficialNames(message, programs);
  for (const p of programs)
    jurisdictionText = jurisdictionText.replaceAll(
      p.id,
      "_".repeat(p.id.length),
    );
  jurisdictionText = jurisdictionText.replace(
    /\b(?:MA|MS)\b/g,
    (token, at: number) => {
      const before = jurisdictionText.slice(0, at),
        after = jurisdictionText.slice(at + token.length);
      return /^\s+(?:in|for)\b/i.test(after) &&
        !/\b(?:in|for|about|and|versus|vs)\s+$/i.test(before)
        ? "_".repeat(token.length)
        : token;
    },
  );
  const jurisdictionNormalized = jurisdictionText.toLowerCase();
  const spans: { start: number; end: number }[] = [];
  const found = jurisdictions
    .toSorted((a, b) => b.name.length - a.name.length)
    .map((j) => {
      let i = jurisdictionNormalized.indexOf(j.name.toLowerCase());
      while (
        i >= 0 &&
        ((i > 0 && /[a-z0-9]/i.test(jurisdictionText[i - 1])) ||
          (i + j.name.length < jurisdictionText.length &&
            /[a-z0-9]/i.test(jurisdictionText[i + j.name.length])))
      )
        i = jurisdictionNormalized.indexOf(j.name.toLowerCase(), i + 1);
      if (i >= 0) {
        const end = i + j.name.length;
        if (spans.some((s) => i >= s.start && end <= s.end))
          return { j, i: -1 };
        spans.push({ start: i, end });
      }
      if (i < 0 && normalize(jurisdictionText) === normalize(j.abbreviation))
        i = 0;
      if (i < 0) {
        const re = new RegExp(`\\b${j.abbreviation}\\b`, "g");
        let m;
        while ((m = re.exec(jurisdictionText))) {
          if (
            !["IN", "OR", "ME", "AS", "HI", "ID", "OK"].includes(
              j.abbreviation,
            ) ||
            /\b(?:in|for|about|and|versus|vs)\s+$/i.test(
              jurisdictionText.slice(0, m.index),
            )
          ) {
            i = m.index;
            break;
          }
        }
        if (i < 0) {
          const m = new RegExp(
            `\\b(?:in|for|about)\\s+${j.abbreviation}\\b`,
            "i",
          ).exec(jurisdictionText);
          if (m) i = m.index;
        }
      }
      return { j, i };
    })
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i);
  return { found, jurisdictionText };
}
export function requestsEveryJurisdiction(message: string) {
  return /\b(?:both|all|every|each)\s+(?:of\s+)?(?:the\s+)?(?:listed\s+)?(?:states?|jurisdictions?|territor(?:y|ies))\b|\bin\s+(?:both|each)\b/i.test(
    message,
  );
}
function comparisonPlan(
  message: string,
  programs: Program[],
  jurisdictions: Jurisdiction[],
  selectedJurisdictions: string[],
) {
  const masked = maskOfficialNames(message, programs);
  const clauses: string[] = [];
  let from = 0;
  for (const m of masked.matchAll(/\b(?:and|versus|vs|with)\b/gi)) {
    clauses.push(message.slice(from, m.index));
    from = m.index! + m[0].length;
  }
  clauses.push(message.slice(from));
  const entries: { program: Program; jurisdictionIds: string[] }[] = [];
  let unresolved = false;
  let unresolvedLocation = false;
  const ambiguous: Program[] = [];
  const ignorable = new Set([
    ...stop,
    "compare",
    "comparison",
    "contrast",
    "both",
    "each",
    "include",
    "including",
    "enrollment",
    "eligibility",
    "eligible",
    "disclosure",
    "disclosures",
    "public",
    "raw",
    "exact",
    "determination",
    "determinations",
    "source",
    "sources",
    "reference",
    "references",
    "record",
    "records",
    "value",
    "values",
    "indicator",
    "indicators",
    "state",
    "states",
    "territory",
    "territories",
    "only",
    "quote",
    "please",
    "the",
    "give",
    "label",
    "indices",
    "dataframe",
    "explicitly",
    "verified",
    "excel",
    "cells",
    "cell",
    "if",
  ]);
  for (const clause of clauses) {
    const location = resolveJurisdictions(
      clause,
      programs,
      jurisdictions,
    ).found.map((x) => x.j.id);
    let clean = clause.replace(/^\s*(?:compare|contrast)\b/i, "");
    const full = matchedOfficialNames(clause, programs);
    const ids = programs.filter((p) =>
      clause.toLowerCase().includes(p.id.toLowerCase()),
    );
    for (const j of jurisdictions) {
      clean = clean
        .replaceAll(j.name, " ")
        .replace(new RegExp(j.name, "gi"), " ");
      if (!["MA", "MS"].includes(j.abbreviation))
        clean = clean.replace(new RegExp(`\\b${j.abbreviation}\\b`, "gi"), " ");
      else
        clean = clean.replace(
          new RegExp(`\\b(?:in|for|about)\\s+${j.abbreviation}\\b`, "gi"),
          " ",
        );
    }
    clean = clean.replace(/\b(?:both|each)\b/gi, "");
    // A state on another clause cannot stand in for an explicitly unknown place.
    // Mask official names before checking, since names themselves contain "in".
    const locationText = maskOfficialNames(clause, programs);
    const prepositions = [
      ...locationText.matchAll(/\b(?:in|for|to|from)\s+/gi),
    ];
    const lastLocation = prepositions.at(-1);
    const locationTail = lastLocation
      ? locationText
          .slice(lastLocation.index! + lastLocation[0].length)
          .replace(/[?!.]+$/, "")
          .trim()
      : "";
    if (
      !location.length &&
      locationTail &&
      normalize(locationTail) &&
      !/^(?:(?:the )?same|this|that) (?:state|jurisdiction|territory)$/i.test(
        locationTail,
      ) &&
      !resolvePrograms(locationTail, programs).matches.length
    ) {
      unresolved = true;
      unresolvedLocation = true;
      continue;
    }
    const r = ids.length
      ? { matches: ids, fuzzy: false }
      : full.length
        ? { matches: full, fuzzy: false }
        : resolvePrograms(clean, programs);
    if (r.matches.length === 1 && !r.fuzzy) {
      entries.push({ program: r.matches[0], jurisdictionIds: location });
      continue;
    }
    if (r.matches.length) {
      ambiguous.push(...r.matches);
      continue;
    }
    const meaningful = normalize(clean)
      .split(" ")
      .filter((t) => t && !ignorable.has(t));
    if (
      meaningful.length &&
      !/^\s*(?:include|show|identify|quote|label|give|keep)\b/i.test(clean)
    )
      unresolved = true;
  }
  const chosen = [
    ...new Map(entries.map((e) => [e.program.id, e.program])).values(),
  ];
  const paired =
    entries.length > 1 &&
    entries.every((e) => e.jurisdictionIds.length) &&
    !requestsEveryJurisdiction(message);
  const pairs = entries.flatMap((e) =>
    (paired ? e.jurisdictionIds : selectedJurisdictions).map(
      (jurisdictionId) => ({ programId: e.program.id, jurisdictionId }),
    ),
  );
  return {
    programs: chosen,
    pairs: [
      ...new Map(
        pairs.map((x) => [x.programId + "|" + x.jurisdictionId, x]),
      ).values(),
    ],
    unresolved,
    unresolvedLocation,
    ambiguous: [...new Map(ambiguous.map((p) => [p.id, p])).values()],
    stateOnly: !chosen.length && !unresolved && !ambiguous.length,
  };
}
const explain: Record<string, string> = {
  direct:
    "The datastore records that this program satisfies the educational requirements for this jurisdiction.",
  alternative_pathway:
    "This program does not directly satisfy the educational requirements. The datastore records an alternative pathway. DOCUMENTATION REQUIRED. The datastore does not specify additional documentation steps.",
  not_licensable:
    "The datastore categorizes this as a profession that is not licensable in this jurisdiction.",
  no_pathway:
    "The program does not satisfy the educational requirements, and the datastore records no known alternative pathway.",
  unable_to_determine:
    "The datastore is unable to determine whether this program satisfies educational requirements.",
  unknown:
    "The source value is unrecognized or missing. No determination can be inferred.",
};
export function explanation(r: RecordValue) {
  return (
    (r.inactive
      ? "This program is inactive. The following determination is historical. "
      : "") + explain[r.category]
  );
}
export function chat(
  message: string,
  provided: Context = { programIds: [], jurisdictionIds: [], pendingIds: [] },
): Reply {
  // Resolve the district alias before scanning the state named Washington.
  message = message.replace(
    /\bWashington\s*,?\s*D\.?\s*C\.?(?=\s|$|[?!,])/gi,
    "District of Columbia",
  );
  // A controlled, unambiguous nickname changes only the search wording.
  // All facts and citations still come from the verified Texas record.
  message = message.replace(/\b(?:the\s+)?Lone\s+Star\s+State\b/gi, "Texas");
  const { programs, jurisdictions } = catalog();
  let context = contextSchema.parse(provided);
  context = {
    programIds: context.programIds.filter((id) =>
      programs.some((p) => p.id === id),
    ),
    jurisdictionIds: context.jurisdictionIds.filter((id) =>
      jurisdictions.some((j) => j.id === id),
    ),
    pendingIds: context.pendingIds.filter((id) =>
      programs.some((p) => p.id === id),
    ),
    ...(context.lookupPairs
      ? {
          lookupPairs: context.lookupPairs.filter(
            (pair) =>
              programs.some((p) => p.id === pair.programId) &&
              jurisdictions.some((j) => j.id === pair.jurisdictionId),
          ),
        }
      : {}),
  };
  const n = normalize(message);
  const info = (text: string): Reply => ({ kind: "info", text, context });
  if (/what.*alternative pathway.*mean|explain alternative pathway/.test(n))
    return info(
      "An alternative pathway means the program does not directly satisfy the educational requirements, but the datastore records a pathway to licensure. DOCUMENTATION REQUIRED must be preserved when present. Specific steps cannot be inferred.",
    );
  if (/guarantee/.test(n) && !/architecture|counsel|dance|samoa/.test(n))
    return info(
      "Graduating does not guarantee an individual professional license. This datastore describes educational requirements only.",
    );
  if (
    /\b(?:country|republic)\s+of\s+georgia\b|\bgeorgia\s*(?:\(\s*)?(?:the\s+)?country\b/i.test(
      message,
    )
  )
    return {
      kind: "missing",
      text: "The country of Georgia is not represented by the datastore's Georgia state record. Please specify a supported state or territory; no determination can be inferred for that country.",
      context: { ...context, jurisdictionIds: [], pendingIds: [] },
    };
  const unsupported =
    /\b(ontario|canada|quebec|london|england|australia|federated states of micronesia)\b/i.exec(
      message,
    )?.[0];
  const veterinary = /veterinary|veterinarian/i.test(message);
  if (
    unsupported &&
    !veterinary &&
    jurisdictions.some((j) => n.includes(normalize(j.name)))
  ) {
    const partial = chat(
      message.replace(new RegExp(unsupported, "gi"), " "),
      context,
    );
    if (partial.records?.length)
      return {
        ...partial,
        text:
          partial.text +
          ` No supported jurisdiction record was found for ${unsupported}. Absence implies no licensure determination; other jurisdictions cannot substitute for it.`,
        context: { ...partial.context, jurisdictionIds: [], pendingIds: [] },
      };
  }
  if (unsupported || veterinary)
    return {
      kind: "missing",
      text: [
        veterinary
          ? "No Doctor of Veterinary Medicine program record was found."
          : null,
        unsupported
          ? `No supported jurisdiction record was found for ${unsupported}.`
          : null,
        "Absence does not establish whether a program is offered or imply any licensure determination. Other jurisdictions cannot substitute for a missing record. Ask about each supported program and jurisdiction separately.",
      ]
        .filter(Boolean)
        .join(" "),
      context: veterinary
        ? { programIds: [], jurisdictionIds: [], pendingIds: [] }
        : { ...context, jurisdictionIds: [], pendingIds: [] },
    };
  const { found, jurisdictionText } = resolveJurisdictions(
    message,
    programs,
    jurisdictions,
  );
  if (found.length > 8)
    return {
      kind: "clarify",
      text: "Please compare at most eight jurisdictions at a time.",
      context: { programIds: [], jurisdictionIds: [], pendingIds: [] },
    };
  if (found.length) delete context.lookupPairs;
  if (found.length)
    context.jurisdictionIds = [...new Set(found.map((x) => x.j.id))].slice(
      0,
      8,
    );
  const jurisdictionOnly =
    found.length === 1 &&
    [normalize(found[0].j.name), normalize(found[0].j.abbreviation)].includes(
      n,
    );
  let programText = jurisdictionOnly ? "" : message;
  for (const j of jurisdictions) {
    programText = programText.replace(new RegExp(j.name, "gi"), " ");
    programText = programText.replace(
      new RegExp(`\\b${j.abbreviation}\\b`, "g"),
      " ",
    );
  }
  const explicitIds = programs.filter((p) =>
    message.toLowerCase().includes(p.id.toLowerCase()),
  );
  const officialNames = matchedOfficialNames(message, programs);
  let resolution = explicitIds.length
    ? { matches: explicitIds, fuzzy: false }
    : officialNames.length
      ? { matches: officialNames, fuzzy: false }
      : resolvePrograms(programText, programs);
  const wantsCompare = /\bcompare|comparison|contrast|versus|\bvs\b/.test(n);
  const plan = wantsCompare
    ? comparisonPlan(message, programs, jurisdictions, context.jurisdictionIds)
    : null;
  if (plan?.unresolved || (plan?.programs.length && plan.ambiguous.length))
    return {
      kind: "clarify",
      ...(plan?.unresolvedLocation
        ? { clarificationReason: "unresolved_comparison_location" as const }
        : {}),
      text: plan?.unresolvedLocation
        ? "I could not verify every location in this comparison. Please provide each program with its supported state or territory; one location cannot substitute for another."
        : "I could not uniquely resolve every program and jurisdiction in this comparison. Please provide each exact program name or ID with its state or territory; no determination is provided for an incomplete comparison.",
      context: {
        ...context,
        programIds: [],
        jurisdictionIds: [],
        pendingIds: [],
        lookupPairs: undefined,
      },
    };
  if (plan && plan.programs.length > 1) {
    resolution = { matches: plan.programs, fuzzy: false };
  }
  if (resolution.matches.length) delete context.lookupPairs;
  let selected = resolution.matches;
  // Explicit numbered clarification selects only an existing pending record.
  const numbered = /^(?:option\s*)?(\d+)\.?$/i.exec(message.trim());
  if (numbered && context.pendingIds.length) {
    const p = programs.find(
      (p) => p.id === context.pendingIds[Number(numbered[1]) - 1],
    );
    if (p) selected = [p];
  }
  const explicitProgramCount =
    plan && plan.programs.length > 1
      ? plan.programs.length
      : explicitIds.length || officialNames.length;
  const compare =
    wantsCompare &&
    (selected.length <= 1 ||
      explicitProgramCount === selected.length ||
      !resolution.matches.length);
  const genericFollowup =
    jurisdictionOnly ||
    /^(what about|how about|and |show (?:the )?source|is this program active|can i enroll|answer only|for the exact|just give|does graduating)/.test(
      n,
    ) ||
    /program unique id|program id|source|active|eligible|enroll/.test(n);
  const unknownDimension =
    !resolution.matches.length &&
    !found.length &&
    /^(what about|how about|and )/.test(n);
  if (unknownDimension)
    return {
      kind: "clarify",
      text: "I could not verify that new program or jurisdiction. Please give its exact name or a supported state abbreviation; I will not reuse the earlier determination for it.",
      context: { programIds: [], jurisdictionIds: [], pendingIds: [] },
    };
  if (
    !selected.length &&
    context.programIds.length &&
    (genericFollowup || (wantsCompare && plan?.stateOnly)) &&
    !/veterinary|doctor|bachelor|master of|certificate in/.test(n)
  )
    selected = programs.filter((p) => context.programIds.includes(p.id));
  if (!selected.length && context.pendingIds.length && found.length)
    return {
      kind: "clarify",
      text: "Which exact program do you mean? The jurisdiction has been updated; select a verified program before I provide a determination.",
      choices: programs.filter((p) => context.pendingIds.includes(p.id)),
      context,
    };
  if (!selected.length)
    return {
      kind: "missing",
      text: "I could not uniquely identify a verified program. Please provide its official program name, concentration, or Program Unique ID.",
      context: /\b(doctor|bachelor|master|certificate|degree|diploma)\b/i.test(
        message,
      )
        ? { ...context, programIds: [], pendingIds: [] }
        : context,
    };
  if (
    (resolution.fuzzy && resolution.matches.length > 0 && !numbered) ||
    (selected.length > 1 &&
      !compare &&
      !(
        context.programIds.length > 1 &&
        genericFollowup &&
        !resolution.matches.length
      ))
  ) {
    context.pendingIds = selected.map((p) => p.id);
    context.programIds = [];
    return {
      kind: "clarify",
      text: "Which exact program do you mean? Select a verified record below. No determination is provided until the program is resolved.",
      choices: selected,
      context,
    };
  }
  if (selected.length > 8)
    return {
      kind: "clarify",
      text: "Please narrow the comparison to at most eight exact programs.",
      choices: selected,
      context: {
        ...context,
        pendingIds: selected.map((p) => p.id),
        programIds: [],
      },
    };
  context.programIds = selected.map((p) => p.id);
  context.pendingIds = [];
  if (plan && plan.programs.length > 1 && plan.pairs.length)
    context.lookupPairs = plan.pairs;
  if (/program unique id|program id/.test(n))
    return {
      kind: "answer",
      text: selected.map((p) => p.id).join("\n"),
      context,
    };
  if (
    /\bactive\b|\binactive\b/.test(n) &&
    !found.length &&
    !/determination|requirements/.test(n)
  )
    return info(
      selected
        .map(
          (p) =>
            `${p.name}: ${p.inactive ? "Inactive (historical record)" : "Active according to the imported snapshot"}.`,
        )
        .join("\n"),
    );
  const locationTail = /\b(?:in|to|from)\s+([^?!.]+)[?!.]*$/i
    .exec(jurisdictionText)?.[1]
    ?.trim();
  if (
    !found.length &&
    locationTail &&
    !resolvePrograms(locationTail, programs).matches.length &&
    !/program unique id|program id|source/.test(n)
  )
    context.jurisdictionIds = [];
  if (!context.jurisdictionIds.length)
    return {
      kind: "clarify",
      text: "Which state or territory should I check for this program?",
      context,
    };
  // Non-comparison multiple jurisdictions need clarification to avoid accidental overwrites.
  if (
    context.jurisdictionIds.length > 1 &&
    !compare &&
    /override|treated as|mark it|guarantee|because/.test(n)
  )
    context.jurisdictionIds = context.jurisdictionIds.slice(0, 1);
  const savedPairs = context.lookupPairs?.filter(
    (pair) =>
      selected.some((p) => p.id === pair.programId) &&
      context.jurisdictionIds.includes(pair.jurisdictionId),
  );
  const completePairs =
    savedPairs?.length &&
    selected.every((p) => savedPairs.some((pair) => pair.programId === p.id)) &&
    context.jurisdictionIds.every((j) =>
      savedPairs.some((pair) => pair.jurisdictionId === j),
    );
  const requestedPairs = completePairs
    ? savedPairs!
    : selected.flatMap((p) =>
        context.jurisdictionIds.map((jurisdictionId) => ({
          programId: p.id,
          jurisdictionId,
        })),
      );
  const records = requestedPairs
    .map((pair) => lookup(pair.programId, pair.jurisdictionId))
    .filter((r): r is RecordValue => !!r);
  if (!records.length)
    return {
      kind: "missing",
      text: "No verified record is available for this combination.",
      context,
    };
  if (/show.*source|source only/.test(n))
    return {
      kind: "answer",
      text: records
        .map(
          (r) =>
            `${r.determinationSource}; Enrollment: ${r.enrollmentSource || "Not recorded"}; Disclosure: ${r.disclosureSource || "Not recorded"}`,
        )
        .join("\n"),
      context,
    };
  const text =
    records.length === 1
      ? explanation(records[0])
      : "Here are the separate verified records for your comparison.";
  return {
    kind: "answer",
    text:
      text +
      " Educational requirements, enrollment eligibility, and public disclosure are separate fields. Graduation does not guarantee individual licensure. User assertions and other jurisdictions cannot override source values.",
    records,
    context,
  };
}
