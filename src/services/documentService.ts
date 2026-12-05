import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  setDoc,
  doc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { DocumentBlob, DocumentMetadata } from '../types/document';

const DOCUMENTS_COLLECTION = 'documents';
const USERS_COLLECTION = 'users';
const DOCUMENT_BLOBS_SUBCOLLECTION = 'documentBlobs';

// 700 KB binary limit keeps base64-encoded dataUrl (~933 KB) safely under Firestore's 1 MiB cap.
export const MAX_DOCUMENT_SIZE_BYTES = 700 * 1024;
const MAX_RAW_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;
const MAX_FIRESTORE_DATA_URL_BYTES = 975 * 1024;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const ALLOWED_DOCUMENT_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
] as const;

const EXTENSION_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

const MIME_TO_EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

export interface UploadDocumentOptions {
  onProgress?: (progressPercent: number) => void;
  signal?: AbortSignal;
}

export class DocumentServiceError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, code = 'unknown', retryable = true) {
    super(message);
    this.name = 'DocumentServiceError';
    this.code = code;
    this.retryable = retryable;
  }
}

function getFileExtension(fileName: string): string {
  const dotIdx = fileName.lastIndexOf('.');
  return dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
}

function replaceFileExtension(fileName: string, mimeType: string): string {
  const targetExt = MIME_TO_EXTENSION[mimeType];
  if (!targetExt) return fileName;
  const dotIdx = fileName.lastIndexOf('.');
  const base = dotIdx >= 0 ? fileName.slice(0, dotIdx) : fileName;
  return `${base}${targetExt}`;
}

function resolveContentType(file: File): string | null {
  const normalizedType = file.type.toLowerCase().trim();
  if (normalizedType === 'image/jpg') {
    return 'image/jpeg';
  }
  if ((ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(normalizedType)) {
    return normalizedType;
  }
  if (!normalizedType || normalizedType === 'application/octet-stream') {
    const ext = getFileExtension(file.name);
    return EXTENSION_TO_MIME[ext] || null;
  }
  return null;
}

function isImageMimeType(contentType: string): boolean {
  return contentType === 'image/jpeg' || contentType === 'image/png' || contentType === 'image/webp';
}

/**
 * Validates file type and size client-side before preparing a Firestore upload.
 * Images larger than 700 KB are permitted here so they can be automatically
 * optimized on a canvas before encoding.
 */
export function validateDocumentFile(file: File): string {
  if (!file) {
    throw new DocumentServiceError('Please select a file to upload.', 'invalid-file', false);
  }
  if (file.size <= 0) {
    throw new DocumentServiceError(
      'The selected file is empty. Please choose a valid PDF or image file.',
      'empty-file',
      false,
    );
  }

  const resolvedType = resolveContentType(file);
  if (!resolvedType) {
    throw new DocumentServiceError(
      'Unsupported file type. Please upload a PDF, PNG, JPG/JPEG, or WebP file.',
      'unsupported-file-type',
      false,
    );
  }

  if (resolvedType === 'application/pdf' && file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new DocumentServiceError(
      'PDF size exceeds the 700 KB limit. Please compress your PDF to 700 KB or less.',
      'file-too-large',
      false,
    );
  }

  if (isImageMimeType(resolvedType) && file.size > MAX_RAW_IMAGE_SIZE_BYTES) {
    throw new DocumentServiceError(
      'Image is too large to process (max 20 MB before optimization). Please choose a smaller image.',
      'file-too-large',
      false,
    );
  }

  return resolvedType;
}

export function hasDocumentBlob(
  docMetadata: Pick<DocumentMetadata, 'hasBlob' | 'storageMode' | 'downloadURL'>,
): boolean {
  return Boolean(
    docMetadata.hasBlob ||
      docMetadata.storageMode === 'firestore' ||
      (docMetadata.downloadURL && docMetadata.downloadURL.trim().length > 0),
  );
}

function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

function mapFirestoreError(err: unknown, actionLabel: string): DocumentServiceError {
  if (err instanceof DocumentServiceError) return err;

  const code = getFirebaseErrorCode(err);
  if (code === 'permission-denied') {
    return new DocumentServiceError(
      `Permission denied while ${actionLabel}. Please sign in again and verify Firestore security rules.`,
      code,
      false,
    );
  }
  if (code === 'unavailable') {
    return new DocumentServiceError(
      `Firestore is currently unreachable while ${actionLabel}. Please check your internet connection and retry.`,
      code,
      true,
    );
  }
  if (code === 'resource-exhausted') {
    return new DocumentServiceError(
      `Firestore quota or document size limit reached while ${actionLabel}. Please try a smaller file.`,
      code,
      false,
    );
  }
  const detail = err instanceof Error && err.message ? `: ${err.message}` : '.';
  return new DocumentServiceError(
    `Failed while ${actionLabel}${detail}`,
    code || 'firestore/error',
    true,
  );
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DocumentServiceError('Upload was cancelled.', 'upload/canceled', true);
  }
}

function getBlobDocRef(uid: string, documentId: string) {
  return doc(db, USERS_COLLECTION, uid, DOCUMENT_BLOBS_SUBCOLLECTION, documentId);
}

function getMetadataDocRef(documentId: string) {
  return doc(db, DOCUMENTS_COLLECTION, documentId);
}

function buildBlobPath(uid: string, documentId: string): string {
  return `${USERS_COLLECTION}/${uid}/${DOCUMENT_BLOBS_SUBCOLLECTION}/${documentId}`;
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new DocumentServiceError(
          'Unable to read the selected image for optimization.',
          'invalid-image',
          false,
        ),
      );
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function compressImageIfNeeded(
  file: File,
  contentType: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; contentType: string; fileName: string }> {
  if (file.size <= MAX_DOCUMENT_SIZE_BYTES || !isImageMimeType(contentType)) {
    return { blob: file, contentType, fileName: file.name };
  }

  assertNotAborted(signal);
  const img = await loadImageElement(file);
  assertNotAborted(signal);

  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  if (!naturalWidth || !naturalHeight) {
    throw new DocumentServiceError('Invalid image dimensions.', 'invalid-image', false);
  }

  const maxDimensions = [1800, 1440, 1200, 960, 760];
  const qualities = [0.85, 0.72, 0.58, 0.45, 0.34];
  const targetFormats =
    contentType === 'image/jpeg'
      ? ['image/jpeg']
      : contentType === 'image/webp'
        ? ['image/webp', 'image/jpeg']
        : ['image/png', 'image/webp', 'image/jpeg'];

  for (const maxDim of maxDimensions) {
    const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new DocumentServiceError(
        'Browser canvas is unavailable for image optimization.',
        'canvas-unavailable',
        false,
      );
    }

    for (const outFormat of targetFormats) {
      assertNotAborted(signal);

      ctx.clearRect(0, 0, width, height);
      if (outFormat === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);

      if (outFormat === 'image/png') {
        const pngBlob = await canvasToBlob(canvas, 'image/png');
        if (pngBlob && pngBlob.size <= MAX_DOCUMENT_SIZE_BYTES) {
          return {
            blob: pngBlob,
            contentType: 'image/png',
            fileName: replaceFileExtension(file.name, 'image/png'),
          };
        }
        continue;
      }

      for (const quality of qualities) {
        assertNotAborted(signal);
        const compressed = await canvasToBlob(canvas, outFormat, quality);
        if (compressed && compressed.size <= MAX_DOCUMENT_SIZE_BYTES) {
          const actualMime = compressed.type || outFormat;
          return {
            blob: compressed,
            contentType: actualMime,
            fileName: replaceFileExtension(file.name, actualMime),
          };
        }
      }
    }
  }

  throw new DocumentServiceError(
    'Image exceeds the 700 KB limit even after automatic optimization. Please upload a smaller or cropped image.',
    'file-too-large',
    false,
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new DocumentServiceError('Failed to encode file data.', 'encode-failed', false));
      }
    };
    reader.onerror = () => {
      reject(new DocumentServiceError('Failed to read selected file.', 'read-failed', false));
    };
    reader.readAsDataURL(blob);
  });
}

async function prepareDocumentPayload(
  file: File,
  contentType: string,
  options?: UploadDocumentOptions,
): Promise<{
  dataUrl: string;
  contentType: string;
  fileSize: number;
  fileName: string;
}> {
  assertNotAborted(options?.signal);
  options?.onProgress?.(0);

  const optimized = await compressImageIfNeeded(file, contentType, options?.signal);
  if (optimized.blob.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new DocumentServiceError(
      'File size exceeds the 700 KB limit for Firestore vault storage.',
      'file-too-large',
      false,
    );
  }

  assertNotAborted(options?.signal);
  const dataUrl = await blobToDataUrl(optimized.blob);
  assertNotAborted(options?.signal);

  const encodedBytes = new Blob([dataUrl]).size;
  if (encodedBytes > MAX_FIRESTORE_DATA_URL_BYTES) {
    throw new DocumentServiceError(
      'Encoded document exceeds Firestore’s 1 MiB document limit. Please upload a smaller file.',
      'file-too-large',
      false,
    );
  }

  options?.onProgress?.(40);
  return {
    dataUrl,
    contentType: optimized.contentType,
    fileSize: optimized.blob.size,
    fileName: optimized.fileName,
  };
}

export function dataUrlToBlob(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream',
): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new DocumentServiceError('Invalid stored file data.', 'invalid-blob-data', false);
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64Payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mimeType = mimeMatch?.[1] || fallbackMimeType;

  const binary = atob(base64Payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function safeDeleteBlob(uid: string, documentId: string): Promise<void> {
  try {
    await deleteDoc(getBlobDocRef(uid, documentId));
  } catch (cleanupErr) {
    console.warn('Orphaned document blob cleanup failed:', cleanupErr);
  }
}

export async function getUserDocuments(uid: string): Promise<DocumentMetadata[]> {
  if (!uid) {
    throw new DocumentServiceError(
      'Authentication required to load documents.',
      'auth/required',
      false,
    );
  }

  try {
    const q = query(collection(db, DOCUMENTS_COLLECTION), where('uid', '==', uid));
    const querySnapshot = await getDocs(q);

    const docs: DocumentMetadata[] = [];
    querySnapshot.forEach((docSnap) => {
      docs.push({ id: docSnap.id, ...docSnap.data() } as DocumentMetadata);
    });

    return docs.sort((a, b) => b.uploadedAt - a.uploadedAt);
  } catch (err) {
    throw mapFirestoreError(err, 'loading your documents');
  }
}

export async function getDocumentBlob(
  uid: string,
  documentId: string,
): Promise<DocumentBlob | null> {
  if (!uid || !documentId) {
    throw new DocumentServiceError(
      'Authentication and document reference are required to load file contents.',
      'invalid-document-id',
      false,
    );
  }

  try {
    const snap = await getDoc(getBlobDocRef(uid, documentId));
    if (!snap.exists()) {
      return null;
    }
    return snap.data() as DocumentBlob;
  } catch (err) {
    throw mapFirestoreError(err, 'loading document file');
  }
}

export async function getDocumentDataUrl(docMetadata: DocumentMetadata): Promise<string> {
  if (!docMetadata.uid) {
    throw new DocumentServiceError(
      'Authentication required to access document file.',
      'auth/required',
      false,
    );
  }
  if (!docMetadata.id) {
    throw new DocumentServiceError('Invalid document reference.', 'invalid-document-id', false);
  }

  const blob = await getDocumentBlob(docMetadata.uid, docMetadata.id);
  if (blob?.dataUrl && blob.dataUrl.trim().length > 0) {
    return blob.dataUrl;
  }

  if (docMetadata.downloadURL && docMetadata.downloadURL.trim().length > 0) {
    return docMetadata.downloadURL;
  }

  throw new DocumentServiceError(
    'File data is missing from your vault. Please re-upload this document.',
    'blob-not-found',
    false,
  );
}

export async function uploadRealDocument(
  uid: string,
  type: string,
  file: File,
  options?: UploadDocumentOptions,
): Promise<DocumentMetadata> {
  if (!uid) {
    throw new DocumentServiceError('Please sign in to upload documents.', 'auth/required', false);
  }
  if (!type.trim()) {
    throw new DocumentServiceError('Please select a document type.', 'invalid-type', false);
  }

  const resolvedType = validateDocumentFile(file);
  const prepared = await prepareDocumentPayload(file, resolvedType, options);

  const docRef = doc(collection(db, DOCUMENTS_COLLECTION));
  const blobPath = buildBlobPath(uid, docRef.id);
  const now = Date.now();

  const blobPayload: DocumentBlob = {
    uid,
    documentId: docRef.id,
    dataUrl: prepared.dataUrl,
    contentType: prepared.contentType,
    fileSize: prepared.fileSize,
    updatedAt: now,
  };

  try {
    await setDoc(getBlobDocRef(uid, docRef.id), blobPayload);
  } catch (err) {
    throw mapFirestoreError(err, 'saving document file');
  }

  if (options?.signal?.aborted) {
    await safeDeleteBlob(uid, docRef.id);
    throw new DocumentServiceError('Upload was cancelled.', 'upload/canceled', true);
  }

  options?.onProgress?.(80);

  const metadata: Omit<DocumentMetadata, 'id'> = {
    uid,
    type,
    fileName: prepared.fileName,
    contentType: prepared.contentType,
    fileSize: prepared.fileSize,
    uploadedAt: now,
    status: 'Pending Verification',
    hasBlob: true,
    storageMode: 'firestore',
    blobPath,
  };

  try {
    await setDoc(docRef, metadata);
    options?.onProgress?.(100);
    return {
      id: docRef.id,
      ...metadata,
    };
  } catch (err) {
    await safeDeleteBlob(uid, docRef.id);
    throw mapFirestoreError(err, 'saving document metadata');
  }
}

/**
 * Replaces the file for an existing document record (e.g., legacy records with missing files)
 * using Firestore-backed blob storage.
 */
export async function reuploadDocumentFile(
  existingDoc: DocumentMetadata,
  file: File,
  options?: UploadDocumentOptions,
): Promise<DocumentMetadata> {
  if (!existingDoc.uid) {
    throw new DocumentServiceError(
      'Please sign in to re-upload documents.',
      'auth/required',
      false,
    );
  }

  const resolvedType = validateDocumentFile(file);
  const prepared = await prepareDocumentPayload(file, resolvedType, options);

  const blobPath = buildBlobPath(existingDoc.uid, existingDoc.id);
  const now = Date.now();

  const blobPayload: DocumentBlob = {
    uid: existingDoc.uid,
    documentId: existingDoc.id,
    dataUrl: prepared.dataUrl,
    contentType: prepared.contentType,
    fileSize: prepared.fileSize,
    updatedAt: now,
  };

  try {
    await setDoc(getBlobDocRef(existingDoc.uid, existingDoc.id), blobPayload);
  } catch (err) {
    throw mapFirestoreError(err, 'saving replacement document file');
  }

  options?.onProgress?.(80);

  try {
    await updateDoc(getMetadataDocRef(existingDoc.id), {
      fileName: prepared.fileName,
      contentType: prepared.contentType,
      fileSize: prepared.fileSize,
      uploadedAt: now,
      hasBlob: true,
      storageMode: 'firestore',
      blobPath,
      downloadURL: deleteField(),
      storagePath: deleteField(),
    });
    options?.onProgress?.(100);

    const { downloadURL: _legacyUrl, storagePath: _legacyPath, ...rest } = existingDoc;
    return {
      ...rest,
      fileName: prepared.fileName,
      contentType: prepared.contentType,
      fileSize: prepared.fileSize,
      uploadedAt: now,
      hasBlob: true,
      storageMode: 'firestore',
      blobPath,
    };
  } catch (err) {
    throw mapFirestoreError(err, 'updating document metadata');
  }
}

export async function deleteUserDocument(documentId: string, uid?: string): Promise<void> {
  if (!documentId) {
    throw new DocumentServiceError('Invalid document reference.', 'invalid-document-id', false);
  }

  try {
    let targetUid = uid;
    if (!targetUid) {
      const metaSnap = await getDoc(getMetadataDocRef(documentId));
      if (metaSnap.exists()) {
        const data = metaSnap.data() as Partial<DocumentMetadata>;
        targetUid = data.uid;
      }
    }

    const batch = writeBatch(db);
    if (targetUid) {
      batch.delete(getBlobDocRef(targetUid, documentId));
    }
    batch.delete(getMetadataDocRef(documentId));
    await batch.commit();
  } catch (err) {
    throw mapFirestoreError(err, 'deleting document record');
  }
}
