import { callGeminiProxy, GeminiProxyError } from './proxyClient';
import { getDocumentDataUrl } from '../documentService';
import type { DocumentMetadata } from '../../types/document';
import type { UserProfile } from '../../types/user';

export interface ExtractedField {
  field: keyof UserProfile;
  label: string;
  value: string;
  confidence: 'High' | 'Medium' | 'Low';
  evidence: string;
}

export interface ExtractionResult {
  success: boolean;
  fields: ExtractedField[];
  message: string;
}

interface InlineFileData {
  data: string;
  mimeType: string;
}

interface AutofillProxyResponse {
  model: string;
  text: string;
}

// Map common document types to the fields we expect to find
const DOC_FIELD_MAPPING: Record<string, Array<{ key: keyof UserProfile; label: string }>> = {
  'Aadhaar Card': [
    { key: 'dateOfBirth', label: 'Date of Birth' },
    { key: 'state', label: 'State' },
  ],
  'PAN Card': [
    { key: 'dateOfBirth', label: 'Date of Birth' },
  ],
  'Income Certificate': [
    { key: 'annualIncome', label: 'Annual Income' },
    { key: 'state', label: 'State' },
  ],
  'Caste Certificate': [
    { key: 'state', label: 'State' },
  ],
  'Degree Certificate': [
    { key: 'educationLevel', label: 'Education Level' },
  ],
};

function dataUrlToInlineData(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream',
): InlineFileData {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid document data URL.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64Data = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  return {
    data: base64Data,
    mimeType: mimeMatch?.[1] || fallbackMimeType,
  };
}

async function blobToInlineData(blob: Blob, fallbackMimeType?: string): Promise<InlineFileData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(dataUrlToInlineData(result, blob.type || fallbackMimeType));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function resolveInlineFileData(source: File | DocumentMetadata): Promise<InlineFileData> {
  if (source instanceof File) {
    return blobToInlineData(source, source.type);
  }

  const dataUrl = await getDocumentDataUrl(source);
  if (dataUrl.startsWith('data:')) {
    return dataUrlToInlineData(dataUrl, source.contentType);
  }

  const response = await fetch(dataUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch stored document (${response.status})`);
  }
  const blob = await response.blob();
  return blobToInlineData(blob, source.contentType);
}

export async function processDocumentForAutofill(
  source: File | DocumentMetadata,
  documentType?: string
): Promise<ExtractionResult> {
  try {
    const resolvedDocType = documentType || (source instanceof File ? '' : source.type);
    const expectedFields = DOC_FIELD_MAPPING[resolvedDocType];

    // If we don't know what to extract from this document, return empty fields but success
    if (!expectedFields || expectedFields.length === 0) {
      return {
        success: true,
        fields: [],
        message: 'Document saved successfully. No profile fields to extract from this document type.',
      };
    }

    const filePayload = await resolveInlineFileData(source);

    const response = await callGeminiProxy<AutofillProxyResponse>({
      mode: 'autofill',
      documentType: resolvedDocType,
      expectedFields,
      file: filePayload,
    });

    const responseText = response.text || '';

    // Attempt to parse JSON
    let parsed: unknown;
    try {
      const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      parsed = JSON.parse(cleanJson);
    } catch {
      return {
        success: false,
        fields: [],
        message: 'Could not structure the data from this document. It was saved to your vault but no profile fields were extracted.',
      };
    }

    if (!Array.isArray(parsed)) {
      return {
        success: false,
        fields: [],
        message: 'Extraction returned invalid format.',
      };
    }

    const extractedFields: ExtractedField[] = [];

    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const candidate = item as Record<string, unknown>;
      const match = expectedFields.find((f) => f.key === candidate.field);
      if (
        match &&
        typeof candidate.value === 'string' &&
        candidate.value.trim() &&
        typeof candidate.confidence === 'string' &&
        typeof candidate.evidence === 'string' &&
        candidate.evidence.trim()
      ) {
        extractedFields.push({
          field: match.key,
          label: match.label,
          value: candidate.value,
          confidence:
            candidate.confidence === 'High' ||
            candidate.confidence === 'Medium' ||
            candidate.confidence === 'Low'
              ? candidate.confidence
              : 'Medium',
          evidence: candidate.evidence,
        });
      }
    }

    if (extractedFields.length === 0) {
      return {
        success: true,
        fields: [],
        message: `Saved to vault. No relevant profile fields were found in this ${resolvedDocType}.`,
      };
    }

    return {
      success: true,
      fields: extractedFields,
      message: `Extracted ${extractedFields.length} field(s) from your ${resolvedDocType}. Please review before applying.`,
    };
  } catch (error: unknown) {
    console.error('Document extraction failed', error);
    if (error instanceof GeminiProxyError && error.status === 429) {
      return {
        success: false,
        fields: [],
        message: 'AI rate limit reached while extracting document fields. Your document is securely stored in your vault.',
      };
    }
    return {
      success: false,
      fields: [],
      message: 'Automated extraction could not be completed. The document is securely stored in your vault.',
    };
  }
}
