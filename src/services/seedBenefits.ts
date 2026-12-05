import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CURATED_BENEFITS } from '../data/benefits';
import { BENEFITS_COLLECTION, invalidateBenefitsCache } from './benefitService';
import type { Benefit } from '../types/benefit';

export interface SeedBenefitsOptions {
  /** When true, existing benefit documents are updated/merged; when false, existing docs are skipped. */
  overwrite?: boolean;
  /** When true, computes the planned sync counts without writing to Firestore. */
  dryRun?: boolean;
}

export interface SeedBenefitsReport {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  dryRun: boolean;
  error: string | null;
}

const SCHEMA_VERSION = 1;
const BATCH_CHUNK_SIZE = 400;

function stripUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripUndefinedDeep);
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefinedDeep(v);
      }
    }
    return cleaned;
  }
  return value;
}

function toFirestoreBenefitPayload(
  benefit: Benefit,
  now: number,
  existingCreatedAt?: number,
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...benefit,
    isActive: benefit.isActive ?? true,
    schemaVersion: benefit.schemaVersion ?? SCHEMA_VERSION,
    createdAt: existingCreatedAt ?? benefit.createdAt ?? now,
    updatedAt: now,
  }) as Record<string, unknown>;
}

/**
 * Safely and idempotently seeds or syncs CURATED_BENEFITS into the Firestore `benefits` collection
 * using deterministic document IDs (`benefit.id`) so repeated runs never duplicate records.
 *
 * Note: Under `firestore.rules`, writes to `benefits/{benefitId}` require either an admin custom
 * claim (`request.auth.token.admin == true`), the Firestore Emulator, or the Admin SDK CLI script
 * (`npm run seed:benefits`). Non-admin client calls will return a clear permission error report
 * without modifying `firestore.rules`.
 */
export async function syncCuratedBenefitsToFirestore(
  options: SeedBenefitsOptions = {},
): Promise<SeedBenefitsReport> {
  const { overwrite = false, dryRun = false } = options;
  const total = CURATED_BENEFITS.length;

  try {
    const existingSnap = await getDocs(collection(db, BENEFITS_COLLECTION));
    const existingCreatedAtMap = new Map<string, number | undefined>();

    for (const docSnap of existingSnap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      existingCreatedAtMap.set(
        docSnap.id,
        typeof data.createdAt === 'number' ? data.createdAt : undefined,
      );
    }

    const now = Date.now();
    const pendingWrites: Array<{ id: string; payload: Record<string, unknown>; isUpdate: boolean }> = [];
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const benefit of CURATED_BENEFITS) {
      const exists = existingCreatedAtMap.has(benefit.id);
      if (exists && !overwrite) {
        skipped += 1;
        continue;
      }

      const payload = toFirestoreBenefitPayload(
        benefit,
        now,
        existingCreatedAtMap.get(benefit.id),
      );
      pendingWrites.push({ id: benefit.id, payload, isUpdate: exists });
      if (exists) {
        updated += 1;
      } else {
        created += 1;
      }
    }

    if (!dryRun && pendingWrites.length > 0) {
      for (let i = 0; i < pendingWrites.length; i += BATCH_CHUNK_SIZE) {
        const chunk = pendingWrites.slice(i, i + BATCH_CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const ref = doc(db, BENEFITS_COLLECTION, item.id);
          batch.set(ref, item.payload, { merge: item.isUpdate });
        }
        await batch.commit();
      }
      invalidateBenefitsCache();
    }

    return {
      total,
      created,
      updated,
      skipped,
      dryRun,
      error: null,
    };
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    const isPermissionError =
      rawMessage.toLowerCase().includes('permission') ||
      rawMessage.toLowerCase().includes('missing or insufficient permissions');

    return {
      total,
      created: 0,
      updated: 0,
      skipped: 0,
      dryRun,
      error: isPermissionError
        ? 'Permission denied: writing to Firestore `benefits` requires admin privileges or running `npm run seed:benefits` with Admin SDK credentials.'
        : rawMessage,
    };
  }
}

export { CURATED_BENEFITS, CURATED_BENEFITS as SEED_BENEFITS };
