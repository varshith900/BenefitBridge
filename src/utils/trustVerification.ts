import type { Benefit } from '../types/benefit';

export type SourceTrustType = 'govt' | 'bank';

export interface SourceTrustInfo {
  type: SourceTrustType;
  hostname: string;
  badgeKey: 'trust.officialGovtPortal' | 'trust.rbiBankPortal';
}

export function extractHostname(url: string, fallback?: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return (fallback || url).replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  }
}

export function getSourceTrustInfo(benefit: Benefit): SourceTrustInfo {
  const hostname = extractHostname(
    benefit.provenance.applicationUrl || benefit.provenance.sourceUrl,
    benefit.provenance.sourceName
  );

  const lowerHost = hostname.toLowerCase();
  const lowerTitle = benefit.title.toLowerCase();
  const lowerId = benefit.id.toLowerCase();

  const isBankOrLoan =
    lowerHost.includes('vidyalakshmi') ||
    lowerHost.includes('jansamarth') ||
    lowerId.includes('loan') ||
    lowerTitle.includes('education loan') ||
    lowerTitle.includes('vidya lakshmi');

  if (isBankOrLoan) {
    return {
      type: 'bank',
      hostname,
      badgeKey: 'trust.rbiBankPortal',
    };
  }

  return {
    type: 'govt',
    hostname,
    badgeKey: 'trust.officialGovtPortal',
  };
}
