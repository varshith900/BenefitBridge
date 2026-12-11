import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage';
import { Button } from '../components/ui/Button';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  DocumentServiceError,
  dataUrlToBlob,
  deleteUserDocument,
  getDocumentDataUrl,
  getUserDocuments,
  hasDocumentBlob,
  reuploadDocumentFile,
  uploadRealDocument,
  validateDocumentFile,
} from '../services/documentService';
import { INDIAN_DOCUMENT_TYPES } from '../data/documentTypes';
import type { DocumentMetadata } from '../types/document';
import { logActivity } from '../services/activityService';
import { Layout } from '../components/Layout';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileWarning,
  FolderLock,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '../lib/utils';

type BannerState = {
  type: 'success' | 'error';
  message: string;
  retryAction?: () => void;
};

type ReuploadState = {
  docId: string;
  progress: number;
};

const FILE_ACCEPT = [
  ...ALLOWED_DOCUMENT_EXTENSIONS,
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
].join(',');

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getPreviewKind(doc: DocumentMetadata): 'image' | 'pdf' | 'other' {
  const mime = (doc.contentType || '').toLowerCase();
  const name = (doc.fileName || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(name)) {
    return 'image';
  }
  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  return 'other';
}

function getStatusBadgeClasses(status: DocumentMetadata['status']): string {
  switch (status) {
    case 'Verified':
      return 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
    case 'Self-Declared':
      return 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800';
    case 'Pending Verification':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function DocumentVault() {
  const { user } = useAuth();
  const { t, languageMeta } = useLanguage();
  const [searchParams] = useSearchParams();
  const initialDocType = searchParams.get('docType')?.trim() ?? '';
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Upload form state
  const [selectedType, setSelectedType] = useState<string>(initialDocType);
  const [searchQuery, setSearchQuery] = useState(initialDocType);
  const [file, setFile] = useState<File | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Upload progress & cancellation state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const uploadAbortRef = useRef<AbortController | null>(null);

  // Feedback banners
  const [uploadBanner, setUploadBanner] = useState<BannerState | null>(null);
  const [vaultBanner, setVaultBanner] = useState<BannerState | null>(null);

  // Card action states
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reuploadState, setReuploadState] = useState<ReuploadState | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const reuploadTargetRef = useRef<DocumentMetadata | null>(null);
  const reuploadAbortRef = useRef<AbortController | null>(null);

  // Preview modal state
  const [previewDoc, setPreviewDoc] = useState<DocumentMetadata | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewImageError, setPreviewImageError] = useState(false);
  const previewObjectUrlRef = useRef<string | null>(null);
  const previewRequestIdRef = useRef(0);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const typeInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reuploadInputRef = useRef<HTMLInputElement>(null);

  const filteredTypes = INDIAN_DOCUMENT_TYPES.filter((type) =>
    type.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const loadDocs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setFetchError(null);
    try {
      const docs = await getUserDocuments(user.uid);
      setDocuments(docs);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load your documents right now.';
      setFetchError(message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    getUserDocuments(user.uid)
      .then((docs) => {
        if (!active) return;
        setDocuments(docs);
        setFetchError(null);
      })
      .catch((err) => {
        if (!active) return;
        setFetchError(
          err instanceof Error ? err.message : 'Unable to load your documents right now.',
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const revokePreviewObjectUrl = useCallback(() => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      reuploadAbortRef.current?.abort();
      revokePreviewObjectUrl();
    };
  }, [revokePreviewObjectUrl]);

  const handleFileSelection = (candidate: File | null) => {
    setUploadBanner(null);
    if (!candidate) {
      setFile(null);
      return;
    }
    try {
      validateDocumentFile(candidate);
      setFile(candidate);
    } catch (err) {
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Invalid file selected.',
      });
    }
  };

  const executeUpload = async (docType: string, targetFile: File) => {
    if (!user || uploading) return;

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setUploadProgress(0);
    setUploadBanner(null);

    try {
      const newDoc = await uploadRealDocument(user.uid, docType, targetFile, {
        onProgress: (pct) => setUploadProgress(pct),
        signal: controller.signal,
      });

      setDocuments((prev) => [newDoc, ...prev]);

      await logActivity(user.uid, 'USER', `Uploaded document: ${docType}`, {
        target: docType,
      });

      setUploadBanner({
        type: 'success',
        message: `"${docType}" uploaded and securely stored in your vault.`,
      });

      setSelectedType('');
      setSearchQuery('');
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      const isCancelled =
        error instanceof DocumentServiceError &&
        (error.code === 'upload/canceled' || error.code === 'storage/canceled');
      const isRetryable =
        !(error instanceof DocumentServiceError) || error.retryable;

      setUploadBanner({
        type: 'error',
        message: isCancelled
          ? 'Upload cancelled.'
          : error instanceof Error
            ? error.message
            : 'Upload failed. Please try again.',
        retryAction:
          !isCancelled && isRetryable
            ? () => {
                void executeUpload(docType, targetFile);
              }
            : undefined,
      });
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedType || !file || uploading) return;
    await executeUpload(selectedType, file);
  };

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const executeReupload = async (targetDoc: DocumentMetadata, replacementFile: File) => {
    if (!user || reuploadState) return;

    try {
      validateDocumentFile(replacementFile);
    } catch (err) {
      setVaultBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Invalid replacement file.',
      });
      return;
    }

    const controller = new AbortController();
    reuploadAbortRef.current = controller;
    setReuploadState({ docId: targetDoc.id, progress: 0 });
    setVaultBanner(null);

    try {
      const updatedDoc = await reuploadDocumentFile(targetDoc, replacementFile, {
        onProgress: (pct) =>
          setReuploadState((prev) =>
            prev && prev.docId === targetDoc.id ? { ...prev, progress: pct } : prev,
          ),
        signal: controller.signal,
      });

      setDocuments((prev) => prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)));
      await logActivity(user.uid, 'USER', `Re-uploaded file for: ${targetDoc.type}`, {
        target: targetDoc.type,
      });
      setVaultBanner({
        type: 'success',
        message: `File restored for "${targetDoc.type}".`,
      });
    } catch (err) {
      const isCancelled =
        err instanceof DocumentServiceError &&
        (err.code === 'upload/canceled' || err.code === 'storage/canceled');
      const isRetryable = !(err instanceof DocumentServiceError) || err.retryable;

      setVaultBanner({
        type: 'error',
        message: isCancelled
          ? `Re-upload cancelled for "${targetDoc.type}".`
          : err instanceof Error
            ? err.message
            : 'Re-upload failed. Please try again.',
        retryAction:
          !isCancelled && isRetryable
            ? () => {
                void executeReupload(targetDoc, replacementFile);
              }
            : undefined,
      });
    } finally {
      reuploadAbortRef.current = null;
      setReuploadState(null);
      if (reuploadInputRef.current) {
        reuploadInputRef.current.value = '';
      }
    }
  };

  const triggerReuploadPicker = (docMetadata: DocumentMetadata) => {
    reuploadTargetRef.current = docMetadata;
    reuploadInputRef.current?.click();
  };

  const closePreview = () => {
    previewRequestIdRef.current += 1;
    revokePreviewObjectUrl();
    setPreviewDoc(null);
    setPreviewObjectUrl(null);
    setPreviewLoading(false);
    setPreviewError(null);
    setPreviewImageError(false);
  };

  const handleDeleteDocument = async (docMetadata: DocumentMetadata) => {
    if (!user || deletingId) return;

    setDeletingId(docMetadata.id);
    setVaultBanner(null);

    try {
      await deleteUserDocument(docMetadata.id, docMetadata.uid || user.uid);
      setDocuments((prev) => prev.filter((d) => d.id !== docMetadata.id));
      setConfirmDeleteId(null);
      if (previewDoc?.id === docMetadata.id) {
        closePreview();
      }

      await logActivity(user.uid, 'USER', `Removed document: ${docMetadata.type}`);
      setVaultBanner({
        type: 'success',
        message: `"${docMetadata.type}" was removed from your Document Vault.`,
      });
    } catch (err) {
      const isRetryable = !(err instanceof DocumentServiceError) || err.retryable;
      setVaultBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to delete document. Please try again.',
        retryAction: isRetryable
          ? () => {
              void handleDeleteDocument(docMetadata);
            }
          : undefined,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadDocument = async (docMetadata: DocumentMetadata) => {
    if (!hasDocumentBlob(docMetadata)) return;
    setDownloadingId(docMetadata.id);
    setVaultBanner(null);

    try {
      const dataUrl = await getDocumentDataUrl(docMetadata);
      let objectUrl: string;
      let shouldRevoke = false;

      if (dataUrl.startsWith('data:')) {
        const blob = dataUrlToBlob(dataUrl, docMetadata.contentType);
        objectUrl = URL.createObjectURL(blob);
        shouldRevoke = true;
      } else {
        const response = await fetch(dataUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        shouldRevoke = true;
      }

      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = docMetadata.fileName || `${docMetadata.type}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (shouldRevoke) {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err) {
      setVaultBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to download document. Please try again.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const openPreview = async (docMetadata: DocumentMetadata) => {
    if (!hasDocumentBlob(docMetadata)) return;

    const requestId = ++previewRequestIdRef.current;
    revokePreviewObjectUrl();
    setPreviewDoc(docMetadata);
    setPreviewObjectUrl(null);
    setPreviewError(null);
    setPreviewImageError(false);
    setPreviewLoading(true);

    try {
      const dataUrl = await getDocumentDataUrl(docMetadata);
      if (previewRequestIdRef.current !== requestId) return;

      if (dataUrl.startsWith('data:')) {
        const blob = dataUrlToBlob(dataUrl, docMetadata.contentType);
        const objectUrl = URL.createObjectURL(blob);
        previewObjectUrlRef.current = objectUrl;
        setPreviewObjectUrl(objectUrl);
      } else {
        setPreviewObjectUrl(dataUrl);
      }
    } catch (err) {
      if (previewRequestIdRef.current !== requestId) return;
      setPreviewError(
        err instanceof Error ? err.message : 'Unable to load document preview from vault.',
      );
    } finally {
      if (previewRequestIdRef.current === requestId) {
        setPreviewLoading(false);
      }
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="w-full space-y-8 pb-12 animate-pulse" aria-label="Loading Document Vault">
          <div className="bg-slate-200 dark:bg-slate-800 rounded-2xl h-32 w-full" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-1 space-y-6">
              <div className="bg-slate-200 dark:bg-slate-800 rounded-2xl h-96 w-full" />
            </div>
            <div className="md:col-span-2 space-y-6">
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/4 mb-6" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-slate-200 dark:bg-slate-800 rounded-2xl h-44 w-full" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const isSubmitDisabled =
    uploading || !selectedType || selectedType !== searchQuery || !file;

  return (
    <Layout>
      <div className="w-full space-y-8 pb-12">
        {/* Hidden file input for per-card missing-file re-uploads */}
        <input
          ref={reuploadInputRef}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            const target = reuploadTargetRef.current;
            if (chosen && target) {
              void executeReupload(target, chosen);
            }
          }}
        />

        {/* HEADER */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm dark:shadow-none border border-slate-200 dark:border-slate-800 p-6 md:p-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50 dark:bg-blue-950/30 rounded-full blur-3xl -mr-20 -mt-20 opacity-60 pointer-events-none" />
          <div className="relative z-10">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-2">
              {t('vault.title')}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 max-w-xl mb-4">
              {t('vault.subtitle')}
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t('vault.scopedBadge')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* LEFT COLUMN: UPLOAD FORM */}
          <div className="md:col-span-1 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm dark:shadow-none border border-slate-200 dark:border-slate-800 p-6 sticky top-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-600" />
                {t('vault.addDocument')}
              </h2>

              <form onSubmit={handleUpload} className="space-y-5">
                <div className="space-y-1 relative" ref={dropdownRef}>
                  <label
                    htmlFor="doc-type-search"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {t('vault.documentType')}
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      id="doc-type-search"
                      ref={typeInputRef}
                      type="text"
                      disabled={uploading}
                      className="block w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-emerald-500 focus:border-emerald-500 sm:text-sm shadow-sm dark:shadow-none disabled:opacity-60 disabled:cursor-not-allowed"
                      placeholder={t('vault.searchTypePlaceholder')}
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setSelectedType('');
                        setIsDropdownOpen(true);
                      }}
                      onFocus={() => setIsDropdownOpen(true)}
                      required
                    />
                  </div>

                  {isDropdownOpen && !uploading && (
                    <div className="absolute z-20 mt-1 w-full bg-white dark:bg-slate-900 shadow-xl max-h-60 rounded-xl border border-slate-200 dark:border-slate-800 overflow-auto">
                      {filteredTypes.length > 0 ? (
                        filteredTypes.map((type) => (
                          <div
                            key={type}
                            className={cn(
                              'cursor-pointer select-none relative py-2 pl-3 pr-9 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm',
                              selectedType === type
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200',
                            )}
                            onClick={() => {
                              setSelectedType(type);
                              setSearchQuery(type);
                              setIsDropdownOpen(false);
                            }}
                          >
                            {type}
                          </div>
                        ))
                      ) : (
                        <div className="py-2 pl-3 text-sm text-slate-500 dark:text-slate-400">
                          {t('vault.noTypesFound')}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('vault.selectFile')}
                  </label>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!uploading) setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      if (uploading) return;
                      const droppedFile = e.dataTransfer.files?.[0] || null;
                      handleFileSelection(droppedFile);
                    }}
                    className={cn(
                      'mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-xl transition-colors bg-slate-50 dark:bg-slate-950 group',
                      isDragging
                        ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400',
                      uploading && 'opacity-60 pointer-events-none',
                    )}
                  >
                    <div className="space-y-1.5 text-center w-full">
                      <FileText className="mx-auto h-8 w-8 text-slate-400 group-hover:text-emerald-500 transition-colors" />
                      <div className="flex text-sm text-slate-600 dark:text-slate-300 justify-center">
                        <label
                          htmlFor="file-upload"
                          className="relative cursor-pointer rounded-md font-medium text-emerald-600 hover:text-emerald-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-emerald-500"
                        >
                          <span>{t('vault.chooseFile')}</span>
                          <input
                            ref={fileInputRef}
                            id="file-upload"
                            name="file-upload"
                            type="file"
                            className="sr-only"
                            accept={FILE_ACCEPT}
                            disabled={uploading}
                            onChange={(e) => handleFileSelection(e.target.files?.[0] || null)}
                          />
                        </label>
                        <span className="pl-1">{t('vault.orDragDrop')}</span>
                      </div>
                      {file ? (
                        <div className="inline-flex items-center gap-2 max-w-full px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200">
                          <span className="truncate font-medium">{file.name}</span>
                          <span className="text-slate-400 flex-none">
                            ({formatFileSize(file.size)})
                          </span>
                          {!uploading && (
                            <button
                              type="button"
                              onClick={() => handleFileSelection(null)}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                              aria-label="Clear selected file"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t('vault.fileHelp')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Upload progress bar */}
                {uploading && (
                  <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                        {t('vault.savingProgress')}
                      </span>
                      <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        {uploadProgress}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-emerald-600 h-2 rounded-full transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelUpload}
                      className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-colors"
                    >
                      {t('vault.cancelUpload')}
                    </button>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full shadow-md dark:shadow-none"
                  isLoading={uploading}
                  disabled={isSubmitDisabled}
                >
                  {uploading ? `${t('vault.uploading')} (${uploadProgress}%)` : t('vault.uploadDocument')}
                </Button>

                {uploadBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="status"
                    className={cn(
                      'p-3.5 rounded-xl text-sm flex items-start gap-2.5 border shadow-sm dark:shadow-none',
                      uploadBanner.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                        : 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border-red-200 dark:border-red-900',
                    )}
                  >
                    {uploadBanner.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-none mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-500 flex-none mt-0.5" />
                    )}
                    <div className="flex-1 space-y-2">
                      <p className="font-medium leading-relaxed text-xs sm:text-sm">
                        {uploadBanner.message}
                      </p>
                      {uploadBanner.retryAction && (
                        <button
                          type="button"
                          onClick={uploadBanner.retryAction}
                          className="inline-flex items-center gap-1 text-xs font-semibold underline hover:no-underline"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry upload
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadBanner(null)}
                      className="text-current opacity-60 hover:opacity-100"
                      aria-label="Dismiss message"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}
              </form>
            </div>
          </div>

          {/* RIGHT COLUMN: VAULT */}
          <div className="md:col-span-2 space-y-6">
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-6 h-6 text-slate-400" />
                  {t('vault.yourVault')}
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                    ({documents.length})
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => void loadDocs()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {t('common.refresh')}
                </button>
              </div>

              {vaultBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="status"
                  className={cn(
                    'mb-4 p-4 rounded-xl text-sm flex items-start gap-3 border',
                    vaultBanner.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                      : 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border-red-200 dark:border-red-900',
                  )}
                >
                  {vaultBanner.type === 'success' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-none mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-red-500 flex-none mt-0.5" />
                  )}
                  <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{vaultBanner.message}</p>
                    {vaultBanner.retryAction && (
                      <button
                        type="button"
                        onClick={vaultBanner.retryAction}
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-current/20 hover:bg-white dark:hover:bg-slate-900"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setVaultBanner(null)}
                    className="text-current opacity-60 hover:opacity-100"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}

              {fetchError ? (
                <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-2xl p-8 text-center flex flex-col items-center">
                  <AlertTriangle className="w-10 h-10 text-red-500 mb-3" />
                  <h3 className="text-base font-semibold text-red-900 dark:text-red-200 mb-1">
                    {t('vault.loadError')}
                  </h3>
                  <p className="text-sm text-red-700 dark:text-red-300 max-w-md mb-5">
                    {fetchError}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => void loadDocs()}>
                    <RefreshCw className="w-4 h-4 mr-1.5" />
                    {t('common.retry')}
                  </Button>
                </div>
              ) : documents.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 border-dashed p-12 text-center flex flex-col items-center">
                  <FolderLock className="w-16 h-16 text-slate-200 dark:text-slate-700 mb-4 mx-auto" />
                  <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">
                    {t('vault.emptyTitle')}
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 max-w-sm mb-6">
                    {t('vault.emptyDesc')}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      typeInputRef.current?.focus();
                      setIsDropdownOpen(true);
                    }}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    {t('vault.uploadFirst')}
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {documents.map((doc, i) => {
                    const hasFile = hasDocumentBlob(doc);
                    const isDeleting = deletingId === doc.id;
                    const isConfirmingDelete = confirmDeleteId === doc.id;
                    const isReuploading = reuploadState?.docId === doc.id;
                    const previewKind = getPreviewKind(doc);

                    return (
                      <motion.div
                        key={doc.id}
                        initial={{ opacity: 0, scale: 0.97 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: Math.min(i * 0.04, 0.25) }}
                        className={cn(
                          'bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-sm dark:shadow-none transition-all group flex flex-col justify-between',
                          hasFile
                            ? 'border-slate-200 dark:border-slate-800 hover:shadow-lg'
                            : 'border-amber-300 dark:border-amber-800/80 bg-amber-50/30 dark:bg-amber-950/10',
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between mb-4">
                            <div
                              className={cn(
                                'p-3 rounded-xl transition-colors',
                                hasFile
                                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400',
                              )}
                            >
                              {!hasFile ? (
                                <FileWarning className="w-6 h-6" />
                              ) : previewKind === 'image' ? (
                                <ImageIcon className="w-6 h-6" />
                              ) : (
                                <FileText className="w-6 h-6" />
                              )}
                            </div>

                            {hasFile ? (
                              <span
                                className={cn(
                                  'border text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wider flex items-center gap-1',
                                  getStatusBadgeClasses(doc.status),
                                )}
                              >
                                {doc.status}
                              </span>
                            ) : (
                              <span className="bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wider">
                                {t('vault.missingFile')}
                              </span>
                            )}
                          </div>

                          <h3
                            className="font-bold text-slate-900 dark:text-white mb-1 truncate"
                            title={doc.type}
                          >
                            {doc.type}
                          </h3>
                          <p
                            className="text-xs text-slate-500 dark:text-slate-400 truncate"
                            title={doc.fileName || doc.type}
                          >
                            {doc.fileName || doc.type}
                            {doc.fileSize ? ` • ${formatFileSize(doc.fileSize)}` : ''}
                          </p>

                          {!hasFile && (
                            <div className="mt-3 p-2.5 rounded-xl bg-amber-100/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-none mt-0.5" />
                              <span>{t('vault.reuploadRequired')}</span>
                            </div>
                          )}

                          {isReuploading && reuploadState && (
                            <div className="mt-3 space-y-1.5">
                              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                                <span>Re-uploading...</span>
                                <span className="tabular-nums font-semibold">
                                  {reuploadState.progress}%
                                </span>
                              </div>
                              <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="bg-emerald-600 h-1.5 rounded-full transition-all"
                                  style={{ width: `${reuploadState.progress}%` }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => reuploadAbortRef.current?.abort()}
                                className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                              >
                                {t('common.cancel')}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/70">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-red-600 dark:text-red-400 font-medium">
                                {t('vault.removeConfirm')}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {t('common.cancel')}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleDeleteDocument(doc)}
                                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-1"
                                >
                                  {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                                  {t('common.delete')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-between items-center text-xs text-slate-400">
                              <span>{new Date(doc.uploadedAt).toLocaleDateString(languageMeta.bcp47)}</span>

                              <div className="flex items-center gap-2">
                                {hasFile ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void openPreview(doc)}
                                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline px-1.5 py-1 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                      title={t('vault.preview')}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      {t('vault.preview')}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={downloadingId === doc.id}
                                      onClick={() => void handleDownloadDocument(doc)}
                                      className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                                      title={t('vault.download')}
                                    >
                                      {downloadingId === doc.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={Boolean(reuploadState)}
                                    onClick={() => triggerReuploadPicker(doc)}
                                    className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900 disabled:opacity-50"
                                  >
                                    <Upload className="w-3 h-3" />
                                    {t('vault.reupload')}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={isDeleting || isReuploading}
                                  onClick={() => setConfirmDeleteId(doc.id)}
                                  className="text-slate-400 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                                  title="Delete document"
                                  aria-label={`Delete ${doc.type}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* DOCUMENT PREVIEW MODAL */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={closePreview}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white truncate">
                    {previewDoc.type}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {previewDoc.fileName}
                    {previewDoc.fileSize ? ` • ${formatFileSize(previewDoc.fileSize)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-none">
                  {previewObjectUrl && (
                    <a
                      href={previewObjectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t('vault.openInTab')}
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={previewLoading || Boolean(previewError)}
                    onClick={() => void handleDownloadDocument(previewDoc)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('vault.download')}
                  </button>
                  <button
                    type="button"
                    onClick={closePreview}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label={t('common.close')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-4 overflow-auto flex items-center justify-center min-h-[360px]">
                {previewLoading ? (
                  <div className="text-center p-8 space-y-3">
                    <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto" />
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {t('vault.loadingPreview')}
                    </p>
                  </div>
                ) : previewError ? (
                  <div className="text-center p-8 space-y-3 max-w-md">
                    <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {previewError}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const target = previewDoc;
                        closePreview();
                        triggerReuploadPicker(target);
                      }}
                    >
                      <Upload className="w-3.5 h-3.5 mr-1.5" />
                      {t('vault.reuploadFile')}
                    </Button>
                  </div>
                ) : previewObjectUrl &&
                  getPreviewKind(previewDoc) === 'image' &&
                  !previewImageError ? (
                  <img
                    src={previewObjectUrl}
                    alt={previewDoc.fileName || previewDoc.type}
                    className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-sm"
                    onError={() => setPreviewImageError(true)}
                  />
                ) : previewObjectUrl && getPreviewKind(previewDoc) === 'pdf' ? (
                  <iframe
                    src={previewObjectUrl}
                    title={previewDoc.fileName || previewDoc.type}
                    className="w-full h-[70vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                  />
                ) : previewObjectUrl ? (
                  <div className="text-center p-8 space-y-3">
                    <FileText className="w-12 h-12 text-slate-400 mx-auto" />
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Preview is unavailable for this file in-page. Use the buttons above to open or
                      download it.
                    </p>
                    <a
                      href={previewObjectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open file in new tab
                    </a>
                  </div>
                ) : null}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
