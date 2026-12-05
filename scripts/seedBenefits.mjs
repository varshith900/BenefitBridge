import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const overwrite = args.has('--overwrite');

function loadDefaultProjectId() {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  if (process.env.GCLOUD_PROJECT) return process.env.GCLOUD_PROJECT;

  const firebasercPath = path.join(ROOT_DIR, '.firebaserc');
  if (fs.existsSync(firebasercPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(firebasercPath, 'utf8'));
      const defaultProj = raw?.projects?.default;
      if (typeof defaultProj === 'string' && defaultProj.trim()) {
        return defaultProj.trim();
      }
    } catch {
      // Ignore parse issues and let firebase-admin resolve credentials
    }
  }
  return undefined;
}

function stripUndefinedDeep(value) {
  if (Array.isArray(value)) {
    return value.map(stripUndefinedDeep);
  }
  if (value !== null && typeof value === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefinedDeep(v);
      }
    }
    return cleaned;
  }
  return value;
}

function loadFirebaseAdmin() {
  const requireFromRoot = createRequire(path.join(ROOT_DIR, 'package.json'));
  try {
    return requireFromRoot('firebase-admin');
  } catch {
    const functionsPkg = path.join(ROOT_DIR, 'functions', 'package.json');
    if (fs.existsSync(functionsPkg)) {
      const requireFromFunctions = createRequire(functionsPkg);
      return requireFromFunctions('firebase-admin');
    }
    throw new Error(
      'firebase-admin is not installed. Run `npm install` inside `functions/` or install `firebase-admin`.'
    );
  }
}

async function main() {
  const benefitsModuleUrl = pathToFileURL(path.join(ROOT_DIR, 'src', 'data', 'benefits.ts')).href;
  const { CURATED_BENEFITS } = await import(benefitsModuleUrl);

  if (!Array.isArray(CURATED_BENEFITS) || CURATED_BENEFITS.length === 0) {
    throw new Error('No CURATED_BENEFITS found in src/data/benefits.ts.');
  }

  console.log(`Loaded ${CURATED_BENEFITS.length} curated benefit schemes from src/data/benefits.ts.`);
  console.log(`Mode: ${dryRun ? 'DRY RUN' : 'WRITE'} | Overwrite existing: ${overwrite}`);

  if (dryRun && !process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.FIRESTORE_EMULATOR_HOST) {
    console.log(
      `Dry run validated ${CURATED_BENEFITS.length} schemes (IDs: ${CURATED_BENEFITS.map(b => b.id).join(', ')}).`
    );
    return;
  }

  const admin = loadFirebaseAdmin();
  const projectId = loadDefaultProjectId();

  if (admin.apps.length === 0) {
    admin.initializeApp(projectId ? { projectId } : undefined);
  }

  const db = admin.firestore();
  const collectionRef = db.collection('benefits');
  const existingSnap = await collectionRef.get();
  const existingCreatedAt = new Map();

  for (const docSnap of existingSnap.docs) {
    const data = docSnap.data();
    existingCreatedAt.set(
      docSnap.id,
      typeof data.createdAt === 'number' ? data.createdAt : undefined
    );
  }

  const now = Date.now();
  const pendingWrites = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const benefit of CURATED_BENEFITS) {
    const exists = existingCreatedAt.has(benefit.id);
    if (exists && !overwrite) {
      skipped += 1;
      continue;
    }

    const payload = stripUndefinedDeep({
      ...benefit,
      isActive: benefit.isActive ?? true,
      schemaVersion: benefit.schemaVersion ?? 1,
      createdAt: existingCreatedAt.get(benefit.id) ?? benefit.createdAt ?? now,
      updatedAt: now,
    });

    pendingWrites.push({ id: benefit.id, payload, isUpdate: exists });
    if (exists) {
      updated += 1;
    } else {
      created += 1;
    }
  }

  if (!dryRun && pendingWrites.length > 0) {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
      const chunk = pendingWrites.slice(i, i + CHUNK_SIZE);
      const batch = db.batch();
      for (const item of chunk) {
        batch.set(collectionRef.doc(item.id), item.payload, { merge: item.isUpdate });
      }
      await batch.commit();
    }
  }

  console.log(
    `Benefits sync complete (${dryRun ? 'dry-run' : 'committed'}): total=${CURATED_BENEFITS.length}, created=${created}, updated=${updated}, skipped=${skipped}.`
  );
}

main().catch((err) => {
  console.error('Failed to seed benefits:', err);
  process.exit(1);
});
