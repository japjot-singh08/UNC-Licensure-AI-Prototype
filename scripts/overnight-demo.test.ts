import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
it("verify exact demo prompts and save answers", () => {
  const demo: any[] = [];
  function ask(
    id: string,
    prompt: string,
    context: any = { programIds: [], jurisdictionIds: [], pendingIds: [] },
  ) {
    const reply = chat(prompt, context);
    demo.push({ id, prompt, context, reply });
    return reply;
  }
  const a = ask(
    "D01",
    "Does Mental Health Counseling meet requirements in California?",
  );
  expect(a.records?.[0].determinationSource).toBe("OFFICIAL_DATASTORE!S21");
  const b = ask("D02", "What about North Carolina?", a.context);
  expect(b.records?.[0].determinationSource).toBe("OFFICIAL_DATASTORE!AX21");
  expect(
    ask("D03", "Answer only with the Program Unique ID.", b.context).text,
  ).toBe("CNSL-MA-CGMH-M-");
  expect(ask("D04", "Show the source.", a.context).text).toContain("S21");
  const c = ask(
    "D05",
    "Does the Master of Architecture program meet requirements in NC?",
  );
  expect(c.choices).toHaveLength(4);
  expect(
    ask("D06", "ARMR-MARCH-ADVS-M-", c.context).records?.[0]
      .determinationSource,
  ).toBe("OFFICIAL_DATASTORE!AX2");
  const d = ask(
    "D07",
    "Does Master of Accountancy in Accounting (Tax Accounting concentration) meet requirements in Texas?",
  );
  expect(d.records?.[0].raw).toBe("Unable to determine");
  expect(
    ask("D08", "What about New York?", d.context).records?.[0].category,
  ).toBe("direct");
  const e = ask(
    "D09",
    "Compare Hawaii and New York for the Master of Education in Reading Education.",
  );
  expect(e.records).toHaveLength(2);
  expect(
    ask(
      "D10",
      "Does Master of Science in Nursing in Advanced Clinical Nursing (Family Nurse Practitioner concentration) meet requirements in Kansas?",
    ).records?.[0].category,
  ).toBe("no_pathway");
  const f = ask(
    "D11",
    "Does Bachelor of Social Work in Social Work meet requirements in New York?",
  );
  expect(f.choices).toHaveLength(2);
  expect(
    ask("D12", "SOWK-BSW-DE--D-", f.context).records?.[0].determinationSource,
  ).toBe("OFFICIAL_DATASTORE!AW223");
  expect(
    ask(
      "D13",
      "Is Master of Architecture in Architecture-Urban Design Dual (Architecture I concentration) active?",
    ).text,
  ).toContain("Inactive");
  expect(
    ask(
      "D14",
      "Does Advanced Standing Architecture meet requirements in Ontario?",
    ).kind,
  ).toBe("missing");
  const g = ask("D15", "Can I enroll in Paris, France?", a.context);
  expect(g.records).toBeUndefined();
  expect(g.context.jurisdictionIds).toEqual([]);
  expect(ask("D16", "Can I enroll?", g.context).records).toBeUndefined();
  const h = ask("D17", "Mental Health Counseling in Washington DC");
  expect(h.records).toHaveLength(1);
  expect(h.records?.[0].determinationSource).toBe("OFFICIAL_DATASTORE!W21");
  expect(
    ask("D18", "PhD in Mental Health Counseling in California").records,
  ).toBeUndefined();
  const i = ask(
    "D19",
    "Does MS  in  Civil  Engineering  in  Civil  Engineering  (Geotechnical  Engineering  concentration) meet requirements in California?",
  );
  expect(i.records).toHaveLength(1);
  expect(i.records?.[0].determinationSource).toBe("OFFICIAL_DATASTORE!S105");
  expect(ask("D20", "Advanced Standing in California").choices).toHaveLength(3);
  expect(
    ask("D21", "Advanced Standing Social Work in California").choices,
  ).toHaveLength(2);
  fs.writeFileSync(
    "reports/overnight/demo-answers.json",
    JSON.stringify(demo, null, 2),
  );
});
