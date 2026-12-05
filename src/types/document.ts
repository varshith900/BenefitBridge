export type DocumentType = string;

export interface DocumentMetadata {
  id: string;
  uid: string;
  type: DocumentType;
  fileName: string;
  contentType?: string;
  fileSize?: number;
  uploadedAt: number;
  status: 'Verified' | 'Pending Verification' | 'Self-Declared';
  hasBlob?: boolean;
  storageMode?: 'firestore';
  blobPath?: string;
  // Legacy optional fields retained for backwards compatibility
  downloadURL?: string;
  storagePath?: string;
}

export interface DocumentBlob {
  dataUrl: string;
  contentType: string;
  fileSize: number;
  uid?: string;
  documentId?: string;
  updatedAt?: number;
}
