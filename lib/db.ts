import { DatabaseSync } from "node:sqlite";
import path from "node:path";
export type Program = {
  id: string;
  name: string;
  concentration: string | null;
  degree: string;
  campus: string;
  inactive: number;
  source: string;
};
export type Jurisdiction = {
  id: string;
  name: string;
  abbreviation: string;
  source: string;
};
export type RecordValue = Program & {
  jurisdiction: string;
  raw: string | null;
  category: string;
  determinationSource: string;
  enrollment: string | null;
  enrollmentSource: string | null;
  disclosure: string | null;
  disclosureSource: string | null;
  rawDisclosureJurisdiction: string | null;
};
export function connect() {
  return new DatabaseSync(
    process.env.DATABASE_PATH ||
      path.join(process.cwd(), "data/licensure.sqlite"),
    { readOnly: true },
  );
}
export function catalog() {
  const db = connect();
  try {
    return {
      programs: db
        .prepare(
          "SELECT id,name,concentration,degree,campus,inactive,source FROM programs",
        )
        .all() as Program[],
      jurisdictions: db
        .prepare("SELECT * FROM jurisdictions")
        .all() as Jurisdiction[],
    };
  } finally {
    db.close();
  }
}
export function snapshot() {
  const db = connect();
  try {
    return db
      .prepare("SELECT * FROM imports ORDER BY imported_at DESC LIMIT 1")
      .get();
  } finally {
    db.close();
  }
}
export function lookup(pid: string, jid: string) {
  const db = connect();
  try {
    return db
      .prepare(
        `SELECT p.id,p.name,p.concentration,p.degree,p.campus,p.inactive,p.source,j.name jurisdiction,d.raw,d.category,d.source determinationSource,e.raw enrollment,e.source enrollmentSource,v.raw disclosure,v.source disclosureSource,v.raw_jurisdiction rawDisclosureJurisdiction FROM determinations d JOIN programs p ON p.id=d.program_id JOIN jurisdictions j ON j.id=d.jurisdiction_id LEFT JOIN enrollment e ON e.program_id=p.id AND e.jurisdiction_id=j.id LEFT JOIN disclosures v ON v.program_id=p.id AND v.jurisdiction_id=j.id WHERE p.id=? AND j.id=?`,
      )
      .get(pid, jid) as RecordValue | undefined;
  } finally {
    db.close();
  }
}
