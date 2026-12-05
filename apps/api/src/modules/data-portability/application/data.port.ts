import type { FinancialDocument } from './document.js';
export const DATA_STORE = Symbol('DATA_STORE');
export interface DataStore {
  deletionVersion(userId: string): Promise<string>;
  clear(userId: string, version: string): Promise<void>;
  export(userId: string): Promise<FinancialDocument>;
  previewReplacement(userId: string, fingerprint: string): Promise<string | null>;
  import(
    userId: string,
    document: FinancialDocument,
    fingerprint: string,
    replacementToken?: string,
  ): Promise<void>;
}
