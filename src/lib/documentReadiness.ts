import type { DocumentMetadata } from '../types/document';

export interface DocumentReadinessResult {
  matchedDocs: string[];
  missingDocs: string[];
  totalRequired: number;
  readinessPercent: number;
}

const STOP_WORDS = new Set(['card', 'certificate', 'letter', 'document', 'proof', 'copy', 'of', 'the', 'and', 'or']);

function normalizeDocTokens(label: string): string[] {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function isDocumentMatched(requiredDoc: string, uploadedTypes: string[]): boolean {
  const reqLower = requiredDoc.trim().toLowerCase();
  const reqTokens = normalizeDocTokens(requiredDoc);

  return uploadedTypes.some((uploaded) => {
    const upLower = uploaded.trim().toLowerCase();
    if (!upLower) return false;
    if (upLower === reqLower || upLower.includes(reqLower) || reqLower.includes(upLower)) {
      return true;
    }
    const upTokens = normalizeDocTokens(uploaded);
    if (reqTokens.length === 0 || upTokens.length === 0) return false;
    return reqTokens.some((token) => upTokens.includes(token));
  });
}

/**
 * Compares a benefit's requiredDocuments against the user's uploaded documents
 * in DocumentVault (`users/{uid}/documents`).
 */
export function computeDocumentReadiness(
  requiredDocuments: string[] | undefined,
  uploadedDocs: DocumentMetadata[],
): DocumentReadinessResult {
  const required = (requiredDocuments ?? []).filter((d) => d.trim().length > 0);
  if (required.length === 0) {
    return {
      matchedDocs: [],
      missingDocs: [],
      totalRequired: 0,
      readinessPercent: 100,
    };
  }

  const uploadedTypes = uploadedDocs.map((doc) => doc.type);
  const matchedDocs: string[] = [];
  const missingDocs: string[] = [];

  for (const req of required) {
    if (isDocumentMatched(req, uploadedTypes)) {
      matchedDocs.push(req);
    } else {
      missingDocs.push(req);
    }
  }

  const readinessPercent = Math.round((matchedDocs.length / required.length) * 100);

  return {
    matchedDocs,
    missingDocs,
    totalRequired: required.length,
    readinessPercent,
  };
}
