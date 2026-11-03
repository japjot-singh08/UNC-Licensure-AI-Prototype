// Inactive until an owner approves supporting documents. This adapter never
// supplies determinations, enrollment, or disclosure values.
export type SupportingPassage = {
  documentId: string;
  title: string;
  location: string;
  text: string;
};
export interface SupportingDocumentRetriever {
  retrieve(query: string): Promise<SupportingPassage[]>;
}
export const inactiveRetriever: SupportingDocumentRetriever = {
  async retrieve() {
    return [];
  },
};
