import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType,
  FolderOpen,
  History,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  MfmCertificateRecord,
  MfmCertificateType,
  MfmColumnMappingItem,
  MfmFormsListItem,
  MfmMappableField,
  MfmParticipantDuplicateAction,
  MfmParticipantImportBatch,
  MfmParticipantImportSource,
  MfmParticipantRecord,
  MfmTrainingProgramme,
} from '../../../types';
import {
  MAPPABLE_FIELD_OPTIONS,
  computeExtractionSummary,
  detectColumnMappings,
  detectParticipantDuplicates,
  extractParticipantsFromMatrix,
  makeParticipantId,
  normalizeExtractedParticipant,
  parseSpreadsheetBytesToMatrix,
  revalidateParticipantRow,
} from '../../../lib/mfmParticipantExtractor';
import {
  exportParticipantsToCsv,
  exportParticipantsToDocx,
  exportParticipantsToExcel,
  exportParticipantsToPdf,
} from '../../../lib/mfmParticipantExports';
import {
  archiveSourceDocumentOnServer,
  bulkDeleteMfmParticipantsAdmin,
  bulkSaveMfmParticipantsAdmin,
  deleteMfmParticipantAdmin,
  downloadPrivateImportSourceFile,
  fetchMfmImportBatchesWithFallback,
  fetchMfmParticipantsWithFallback,
  fetchTonyGistsFormSubmissions,
  fetchTonyGistsFormsList,
  updateMfmParticipantAdmin,
} from '../../../lib/mfmParticipantsDb';
import {
  extractDocxWithMammoth,
  extractImagesWithTesseract,
  extractPdfWithPdfJsAndOcr,
  parseParticipantsFromExtractedText,
  parseSpreadsheetFileLocal,
  type ExtractionProgressEvent,
  type ImagePreprocessMode,
} from '../../../lib/mfmClientDocumentExtractor';

type ImportMethod = 'pdf' | 'docx' | 'excel' | 'csv' | 'image' | 'forms';

const DEFAULT_FORMS_URL =
  'https://forms.tonygists.name.ng/f/training-bootcamp-registration?draft=drf_6d10ad94919112b578ccf191a25e33f745f57cb6';

interface MfmParticipantsImportPanelProps {
  trainings: MfmTrainingProgramme[];
  existingCertificates: MfmCertificateRecord[];
  refreshSignal?: number;
  onNotice: (notice: { type: 'success' | 'error' | 'warning'; text: string }) => void;
  onSendToCertificateGenerator: (participants: MfmParticipantRecord[], meta: {
    trainingId?: string | null;
    trainingTitle?: string;
    certificateType?: MfmCertificateType;
  }) => void;
}

export const MfmParticipantsImportPanel: React.FC<MfmParticipantsImportPanelProps> = ({
  trainings,
  existingCertificates,
  refreshSignal = 0,
  onNotice,
  onSendToCertificateGenerator,
}) => {
  const [importMethod, setImportMethod] = useState<ImportMethod>('pdf');
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractStatusText, setExtractStatusText] = useState('');
  const [extractProgress, setExtractProgress] = useState<number>(0);
  const [preprocessMode, setPreprocessMode] = useState<ImagePreprocessMode>('auto');
  const [forcePdfOcr, setForcePdfOcr] = useState(false);
  const [rawExtractedText, setRawExtractedText] = useState('');
  const [showRawTextEditor, setShowRawTextEditor] = useState(false);
  const [extractionEngineLabel, setExtractionEngineLabel] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Target programme defaults for the current import
  const [targetTrainingId, setTargetTrainingId] = useState('');
  const [targetTrainingTitle, setTargetTrainingTitle] = useState('');
  const [targetCertType, setTargetCertType] = useState<MfmCertificateType>('completion');

  // Column mapping state (Excel / CSV)
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheetName, setActiveSheetName] = useState('');
  const [rawWorkbookFile, setRawWorkbookFile] = useState<Uint8Array | null>(null);
  const [rawSpreadsheetMatrix, setRawSpreadsheetMatrix] = useState<string[][]>([]);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [columnMappings, setColumnMappings] = useState<MfmColumnMappingItem[]>([]);
  const [showMappingStep, setShowMappingStep] = useState(false);
  const [currentSourceFileName, setCurrentSourceFileName] = useState('');
  const [currentImportSource, setCurrentImportSource] = useState<MfmParticipantImportSource>('pdf');
  const [currentImportBatchId, setCurrentImportBatchId] = useState<string | null>(null);

  // Extracted preview rows (Step 3–4)
  const [previewRows, setPreviewRows] = useState<MfmParticipantRecord[]>([]);
  const [selectedPreviewIds, setSelectedPreviewIds] = useState<Set<string>>(new Set());
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewFilter, setPreviewFilter] = useState<'all' | 'valid' | 'duplicates' | 'review' | 'invalid'>('all');
  const [duplicateStrategy, setDuplicateStrategy] = useState<MfmParticipantDuplicateAction>('skip');
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);
  const [inspectingRowId, setInspectingRowId] = useState<string | null>(null);

  // Stored participants registry (DB)
  const [registry, setRegistry] = useState<MfmParticipantRecord[]>([]);
  const [importBatches, setImportBatches] = useState<MfmParticipantImportBatch[]>([]);
  const [loadingRegistry, setLoadingRegistry] = useState(false);
  const [fallbackWarning, setFallbackWarning] = useState<string | null>(null);
  const [regSearch, setRegSearch] = useState('');
  const [regProgrammeFilter, setRegProgrammeFilter] = useState('all');
  const [regBatchFilter, setRegBatchFilter] = useState('all');
  const [selectedRegIds, setSelectedRegIds] = useState<Set<string>>(new Set());
  const [editingRegId, setEditingRegId] = useState<string | null>(null);
  const [editingRegDraft, setEditingRegDraft] = useState<Partial<MfmParticipantRecord>>({});

  // Export panel scope
  const [exportScope, setExportScope] = useState<'all' | 'selected' | 'programme' | 'batch'>('all');
  const [isExporting, setIsExporting] = useState<string | null>(null);

  // TonyGists Forms integration state
  const [formsList, setFormsList] = useState<MfmFormsListItem[]>([]);
  const [formsUrlOrSlug, setFormsUrlOrSlug] = useState(DEFAULT_FORMS_URL);
  const [formsOnlyNew, setFormsOnlyNew] = useState(true);
  const [formsStatusBanner, setFormsStatusBanner] = useState<{
    configured: boolean;
    message: string;
    totalRegistered?: number;
    newCount?: number;
    alreadyImportedCount?: number;
  } | null>(null);
  const [isLoadingForms, setIsLoadingForms] = useState(false);

  const loadRegistry = async () => {
    setLoadingRegistry(true);
    try {
      const [ptsRes, batchesRes] = await Promise.all([
        fetchMfmParticipantsWithFallback(),
        fetchMfmImportBatchesWithFallback(),
      ]);
      setRegistry(ptsRes.items);
      setImportBatches(batchesRes.items);
      const warn = ptsRes.warning || batchesRes.warning || null;
      setFallbackWarning(warn);
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Failed to load participant registry.' });
    } finally {
      setLoadingRegistry(false);
    }
  };

  useEffect(() => {
    void loadRegistry();
  }, [refreshSignal]);

  const handleSelectTraining = (id: string) => {
    setTargetTrainingId(id);
    const hit = trainings.find((t) => t.id === id);
    if (hit) {
      setTargetTrainingTitle(hit.title);
      setTargetCertType(hit.defaultCertificateType);
    }
  };

  const applyDuplicateCheck = (rows: MfmParticipantRecord[]) => {
    const checked = detectParticipantDuplicates(rows, registry, existingCertificates);
    setPreviewRows(checked);
    setSelectedPreviewIds(
      new Set(checked.filter((r) => r.status !== 'invalid').map((r) => r.id))
    );
    return checked;
  };

  const processSpreadsheetMatrix = (
    matrix: string[][],
    source: 'xlsx' | 'xls' | 'csv',
    fileName: string
  ) => {
    setRawSpreadsheetMatrix(matrix);
    setCurrentSourceFileName(fileName);
    setCurrentImportSource(source);
    setCurrentImportBatchId(null);

    const detected = detectColumnMappings(matrix);
    setHeaderRowIndex(detected.headerRowIndex);
    setColumnMappings(detected.mappings);

    const extracted = extractParticipantsFromMatrix(matrix, detected.mappings, detected.headerRowIndex, {
      source,
      sourceFileName: fileName,
      trainingId: targetTrainingId || null,
      trainingTitle: targetTrainingTitle,
      certificateType: targetCertType,
    });

    if (detected.needsManualMapping || extracted.length === 0) {
      setShowMappingStep(true);
      onNotice({
        type: 'success',
        text: `Loaded "${fileName}". Confirm column mappings below, then click Apply Mapping.`,
      });
    } else {
      setShowMappingStep(false);
      const checked = applyDuplicateCheck(extracted);
      onNotice({
        type: 'success',
        text: `Detected ${checked.length} participant row${checked.length === 1 ? '' : 's'} from "${fileName}". Review below before saving.`,
      });
    }
  };

  const handleReparseEditedText = () => {
    if (!rawExtractedText.trim()) {
      onNotice({ type: 'error', text: 'Enter or paste text before re-parsing.' });
      return;
    }
    const parsed = parseParticipantsFromExtractedText(rawExtractedText, {
      source: currentImportSource,
      sourceFileName: currentSourceFileName || 'manual-correction',
      trainingId: targetTrainingId || null,
      trainingTitle: targetTrainingTitle,
      certificateType: targetCertType,
    });
    const checked = applyDuplicateCheck(parsed);
    const reSummary = computeExtractionSummary(checked);
    const usableCount = reSummary.successfullyExtracted + reSummary.requiringReview;
    if (checked.length === 0 || usableCount === 0) {
      onNotice({
        type: 'warning',
        text: 'Document text extracted, but participant records require manual review.',
      });
    } else if (reSummary.invalidIncomplete > 0) {
      onNotice({
        type: 'warning',
        text: `Re-parsed ${checked.length} record${checked.length === 1 ? '' : 's'} (${usableCount} usable, ${reSummary.invalidIncomplete} invalid). Review highlighted fields below.`,
      });
    } else {
      onNotice({
        type: 'success',
        text: `Re-parsed ${checked.length} participant record${checked.length === 1 ? '' : 's'} from corrected text.`,
      });
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setIsExtracting(true);
    setExtractProgress(2);
    setRawExtractedText('');
    setShowRawTextEditor(false);
    setExtractionEngineLabel('');

    const onProgress = (evt: ExtractionProgressEvent) => {
      setExtractStatusText(evt.message);
      setExtractProgress(Math.max(0, Math.min(100, evt.percent)));
    };

    try {
      const first = files[0];
      const ext = (first.name.split('.').pop() || '').toLowerCase();

      // 1. Spreadsheets (Excel .xlsx / .xls via SheetJS & native .csv)
      if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        setExtractStatusText(`Reading ${first.name}...`);
        setExtractProgress(45);
        const parsed = await parseSpreadsheetFileLocal(first);
        setRawWorkbookFile(parsed.bytes);
        setSheetNames(parsed.sheetNames);
        setActiveSheetName(parsed.sheetNames[0] || '');
        setExtractionEngineLabel(parsed.source === 'csv' ? 'Native CSV Parser' : 'SheetJS (xlsx)');
        processSpreadsheetMatrix(parsed.matrix, parsed.source, first.name);
        setExtractProgress(100);
        return;
      }

      const defaults = {
        source: 'pdf' as MfmParticipantImportSource,
        sourceFileName: first.name,
        trainingId: targetTrainingId || null,
        trainingTitle: targetTrainingTitle,
        certificateType: targetCertType,
      };

      const collected: MfmParticipantRecord[] = [];
      const rawBlocks: string[] = [];
      const allWarnings: string[] = [];
      let lastSource: MfmParticipantImportSource =
        ext === 'docx' ? 'docx' : ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : 'pdf';
      let methodLabel = '';
      let archiveBatchId: string | null = null;

      // 2. Multiple Images (JPG / JPEG / PNG / WEBP) -> Browser Tesseract.js OCR
      let detectedMatrixFromDoc: string[][] | undefined;
      let detectedHeaderIdxFromDoc: number | undefined;
      let detectedMappingsFromDoc: MfmColumnMappingItem[] | undefined;

      const imageFiles = files.filter((f) => {
        const e = (f.name.split('.').pop() || '').toLowerCase();
        return ['jpg', 'jpeg', 'png', 'webp'].includes(e) || f.type.startsWith('image/');
      });
      if (imageFiles.length > 0 && imageFiles.length === files.length) {
        const imgRes = await extractImagesWithTesseract(imageFiles, { ...defaults, source: 'image' }, {
          preprocessMode,
          onProgress,
        });
        collected.push(...imgRes.participants);
        if (imgRes.rawText) rawBlocks.push(imgRes.rawText);
        allWarnings.push(...imgRes.warnings);
        detectedMatrixFromDoc = imgRes.detectedMatrix;
        detectedHeaderIdxFromDoc = imgRes.detectedHeaderRowIndex;
        detectedMappingsFromDoc = imgRes.detectedColumnMappings;
        lastSource = 'image';
        methodLabel = 'Tesseract.js OCR (English)';

        // Optional background archival to private Cloudflare R2 (never blocks OCR)
        void archiveSourceDocumentOnServer({
          file: imageFiles[0],
          trainingId: targetTrainingId || null,
          trainingTitle: targetTrainingTitle,
          certificateType: targetCertType,
        }).then((arch) => {
          if (arch?.importBatchId) setCurrentImportBatchId(arch.importBatchId);
        });
      } else if (ext === 'pdf' || first.type === 'application/pdf') {
        // 3. PDF (text-based via PDF.js coordinates, scanned pages automatically rendered + Tesseract.js OCR)
        const pdfRes = await extractPdfWithPdfJsAndOcr(first, { ...defaults, source: 'pdf' }, {
          forceOcr: forcePdfOcr,
          preprocessMode,
          onProgress,
        });
        collected.push(...pdfRes.participants);
        if (pdfRes.rawText) rawBlocks.push(pdfRes.rawText);
        allWarnings.push(...pdfRes.warnings);
        detectedMatrixFromDoc = pdfRes.detectedMatrix;
        detectedHeaderIdxFromDoc = pdfRes.detectedHeaderRowIndex;
        detectedMappingsFromDoc = pdfRes.detectedColumnMappings;
        lastSource = 'pdf';
        methodLabel =
          pdfRes.ocrPagesCount > 0
            ? `PDF.js + Tesseract.js OCR (${pdfRes.ocrPagesCount}/${pdfRes.pagesProcessed} OCR page${pdfRes.ocrPagesCount === 1 ? '' : 's'})`
            : pdfRes.extractionMethod === 'pdfjs_coordinate_table_parser'
            ? `PDF.js Table Extraction (${pdfRes.pagesProcessed} page${pdfRes.pagesProcessed === 1 ? '' : 's'})`
            : `PDF.js Direct Text (${pdfRes.pagesProcessed} page${pdfRes.pagesProcessed === 1 ? '' : 's'})`;

        // Optional background archival to private Cloudflare R2 (never blocks extraction)
        void archiveSourceDocumentOnServer({
          file: first,
          trainingId: targetTrainingId || null,
          trainingTitle: targetTrainingTitle,
          certificateType: targetCertType,
        }).then((arch) => {
          if (arch?.importBatchId) setCurrentImportBatchId(arch.importBatchId);
        });
      } else if (
        ext === 'docx' ||
        first.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        // 4. Word (.docx) -> Mammoth.js (tables + paragraphs)
        setExtractStatusText(`Extracting "${first.name}" with Mammoth.js...`);
        setExtractProgress(35);
        const buf = await first.arrayBuffer();
        const docxRes = await extractDocxWithMammoth(buf, { ...defaults, source: 'docx', fileName: first.name });
        collected.push(...docxRes.participants);
        if (docxRes.rawText) rawBlocks.push(docxRes.rawText);
        allWarnings.push(...docxRes.warnings);
        detectedMatrixFromDoc = docxRes.detectedMatrix;
        detectedHeaderIdxFromDoc = docxRes.detectedHeaderRowIndex;
        detectedMappingsFromDoc = docxRes.detectedColumnMappings;
        lastSource = 'docx';
        methodLabel = docxRes.extractionMethod === 'mammoth_table_parser'
          ? 'Mammoth.js (Table Parser)'
          : 'Mammoth.js (Text Parser)';
        setExtractProgress(90);

        void archiveSourceDocumentOnServer({
          file: first,
          trainingId: targetTrainingId || null,
          trainingTitle: targetTrainingTitle,
          certificateType: targetCertType,
        }).then((arch) => {
          if (arch?.importBatchId) setCurrentImportBatchId(arch.importBatchId);
        });
      } else {
        throw new Error(
          `Unsupported file "${first.name}". Upload PDF, Word (.docx), Excel (.xlsx/.xls), CSV, JPG, JPEG, PNG, or WEBP.`
        );
      }

      if (detectedMatrixFromDoc && detectedMatrixFromDoc.length > 0) {
        setRawSpreadsheetMatrix(detectedMatrixFromDoc);
        setHeaderRowIndex(detectedHeaderIdxFromDoc ?? 0);
        setColumnMappings(detectedMappingsFromDoc || []);
      } else {
        setRawSpreadsheetMatrix([]);
        setColumnMappings([]);
      }

      setShowMappingStep(false);
      setCurrentImportBatchId(archiveBatchId);
      setCurrentImportSource(lastSource);
      setExtractionEngineLabel(methodLabel);
      setRawExtractedText(rawBlocks.join('\n\n'));
      setCurrentSourceFileName(
        files.length === 1 ? files[0].name : `${files.length} files (${files[0].name}...)`
      );
      const checked = applyDuplicateCheck(collected);
      const checkSummary = computeExtractionSummary(checked);
      const usableRecords = checkSummary.successfullyExtracted + checkSummary.requiringReview;
      const hasExtractedText = rawBlocks.join('').trim().length > 0;

      if (checked.length === 0 || usableRecords === 0) {
        setShowRawTextEditor(hasExtractedText);
        onNotice({
          type: 'warning',
          text: hasExtractedText
            ? 'Document text extracted, but participant records require manual review.'
            : `No readable text or participant records were detected in "${first.name}". Try enabling High-Contrast Binarized preprocessing or uploading a clearer scan.`,
        });
      } else if (checkSummary.invalidIncomplete > 0) {
        onNotice({
          type: 'warning',
          text: `Extracted ${checked.length} record${checked.length === 1 ? '' : 's'} using ${methodLabel}: ${usableRecords} usable, ${checkSummary.invalidIncomplete} requiring correction. Please review highlighted fields below.`,
        });
      } else {
        onNotice({
          type: 'success',
          text: `Extracted ${checked.length} participant record${checked.length === 1 ? '' : 's'} using ${methodLabel}${allWarnings.length ? ` (${allWarnings.length} note${allWarnings.length === 1 ? '' : 's'} — review below)` : ''}.`,
        });
      }
      setExtractProgress(100);
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Failed to extract participant data.' });
    } finally {
      setIsExtracting(false);
      setExtractStatusText('');
      setExtractProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    if (!rawWorkbookFile) return;
    try {
      const parsed = parseSpreadsheetBytesToMatrix(rawWorkbookFile, nextSheet);
      setActiveSheetName(parsed.activeSheet);
      processSpreadsheetMatrix(
        parsed.matrix,
        currentImportSource === 'csv' || currentImportSource === 'xls' ? currentImportSource : 'xlsx',
        currentSourceFileName
      );
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Could not switch worksheet.' });
    }
  };

  const handleApplyColumnMapping = () => {
    const src = currentImportSource || 'xlsx';
    const extracted = extractParticipantsFromMatrix(rawSpreadsheetMatrix, columnMappings, headerRowIndex, {
      source: src,
      sourceFileName: currentSourceFileName,
      trainingId: targetTrainingId || null,
      trainingTitle: targetTrainingTitle,
      certificateType: targetCertType,
    });
    const checked = applyDuplicateCheck(extracted);
    const mapSummary = computeExtractionSummary(checked);
    const usable = mapSummary.successfullyExtracted + mapSummary.requiringReview;
    setShowMappingStep(false);
    if (checked.length === 0 || usable === 0) {
      onNotice({
        type: 'warning',
        text: 'Document text extracted, but participant records require manual review.',
      });
    } else if (mapSummary.invalidIncomplete > 0) {
      onNotice({
        type: 'warning',
        text: `Applied column mapping — ${usable} usable, ${mapSummary.invalidIncomplete} invalid. Review highlighted fields.`,
      });
    } else {
      onNotice({
        type: 'success',
        text: `Applied column mapping — ${checked.length} participant row${checked.length === 1 ? '' : 's'} ready for review.`,
      });
    }
  };

  const handleLoadFormsList = async () => {
    setIsLoadingForms(true);
    try {
      const res = await fetchTonyGistsFormsList();
      setFormsList(res.forms);
      setFormsStatusBanner({
        configured: res.configured,
        message:
          res.message ||
          (res.configured
            ? `Connected to TonyGists Forms — ${res.forms.length} form(s) available.`
            : 'TonyGists Forms API is not yet configured on the server.'),
      });
    } catch (err: any) {
      setFormsStatusBanner({ configured: false, message: err?.message || 'Could not reach TonyGists Forms.' });
    } finally {
      setIsLoadingForms(false);
    }
  };

  const handleFetchFormsSubmissions = async () => {
    if (!formsUrlOrSlug.trim()) {
      onNotice({ type: 'error', text: 'Enter a TonyGists Forms URL or form slug.' });
      return;
    }
    setIsLoadingForms(true);
    try {
      const res = await fetchTonyGistsFormSubmissions({
        formUrlOrSlug: formsUrlOrSlug.trim(),
        trainingId: targetTrainingId || null,
        trainingTitle: targetTrainingTitle,
        onlyNew: formsOnlyNew,
      });
      setFormsStatusBanner({
        configured: res.configured,
        message:
          res.message ||
          `Retrieved ${res.participants.length} submission(s) (${res.newCount ?? 0} new, ${res.alreadyImportedCount ?? 0} already imported).`,
        totalRegistered: res.totalRegistered,
        newCount: res.newCount,
        alreadyImportedCount: res.alreadyImportedCount,
      });
      if (res.participants.length > 0) {
        setCurrentImportSource('tonygists_forms');
        setCurrentSourceFileName(res.form?.title || res.form?.slug || 'TonyGists Forms');
        setCurrentImportBatchId(null);
        applyDuplicateCheck(res.participants);
        onNotice({
          type: 'success',
          text: `Loaded ${res.participants.length} registration(s) from TonyGists Forms into preview.`,
        });
      }
    } catch (err: any) {
      setFormsStatusBanner({ configured: false, message: err?.message || 'Failed to fetch form submissions.' });
      onNotice({ type: 'error', text: err?.message || 'Failed to fetch form submissions.' });
    } finally {
      setIsLoadingForms(false);
    }
  };

  const handleUpdatePreviewCell = (id: string, field: keyof MfmParticipantRecord, value: string) => {
    setPreviewRows((prev) =>
      prev.map((r) => (r.id === id ? revalidateParticipantRow({ ...r, [field]: value }) : r))
    );
  };

  const handleAddManualPreviewRow = () => {
    const blank = normalizeExtractedParticipant(
      {
        id: makeParticipantId('mfm_ptc'),
        fullName: '',
        email: '',
        trainingId: targetTrainingId || null,
        trainingTitle: targetTrainingTitle,
        certificateType: targetCertType,
        source: 'manual',
      },
      { source: 'manual', trainingTitle: targetTrainingTitle, certificateType: targetCertType }
    );
    setPreviewRows((prev) => [blank, ...prev]);
    setSelectedPreviewIds((prev) => new Set([...prev, blank.id]));
  };

  const handleConfirmAndSave = async (sendAfterSave: boolean = false) => {
    const chosen = previewRows.filter((r) => selectedPreviewIds.has(r.id));
    if (chosen.length === 0) {
      onNotice({ type: 'error', text: 'Select at least one participant row to confirm and save.' });
      return;
    }

    setIsSavingBatch(true);
    setSaveProgress({ done: 0, total: chosen.length });
    try {
      const result = await bulkSaveMfmParticipantsAdmin({
        participants: chosen,
        duplicateStrategy,
        importBatchId: currentImportBatchId,
        source: currentImportSource,
        sourceFileName: currentSourceFileName,
        trainingId: targetTrainingId || null,
        trainingTitle: targetTrainingTitle,
        certificateType: targetCertType,
        onProgress: (done, total) => setSaveProgress({ done, total }),
      });

      onNotice({
        type: 'success',
        text: `Saved ${result.saved.length} new, updated ${result.updated.length}, skipped ${result.skipped.length} duplicate(s)${result.failed.length ? `, ${result.failed.length} failed` : ''}.`,
      });
      await loadRegistry();

      if (sendAfterSave) {
        const ready = [...result.saved, ...result.updated];
        if (ready.length > 0) {
          onSendToCertificateGenerator(ready, {
            trainingId: targetTrainingId || null,
            trainingTitle: targetTrainingTitle,
            certificateType: targetCertType,
          });
        }
      }
      setPreviewRows((prev) => prev.filter((r) => !selectedPreviewIds.has(r.id)));
      setSelectedPreviewIds(new Set());
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Failed to save participant batch.' });
    } finally {
      setIsSavingBatch(false);
      setSaveProgress(null);
    }
  };

  const summary = useMemo(() => computeExtractionSummary(previewRows), [previewRows]);

  const filteredPreviewRows = useMemo(() => {
    return previewRows.filter((r) => {
      if (previewFilter === 'valid' && (r.status === 'invalid' || r.status === 'needs_review')) return false;
      if (previewFilter === 'duplicates' && (!r.duplicateType || r.duplicateType === 'none')) return false;
      if (previewFilter === 'review' && r.status !== 'needs_review') return false;
      if (previewFilter === 'invalid' && r.status !== 'invalid') return false;
      if (previewSearch.trim()) {
        const q = previewSearch.trim().toLowerCase();
        const hay = `${r.fullName} ${r.email} ${r.phone} ${r.organisation} ${r.department} ${r.registrationNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [previewRows, previewFilter, previewSearch]);

  const uniqueProgrammes = useMemo(() => {
    const s = new Set<string>();
    for (const p of registry) {
      if (p.trainingTitle) s.add(p.trainingTitle);
    }
    return Array.from(s).sort();
  }, [registry]);

  const filteredRegistry = useMemo(() => {
    return registry.filter((p) => {
      if (regProgrammeFilter !== 'all' && p.trainingTitle !== regProgrammeFilter) return false;
      if (regBatchFilter !== 'all' && p.importBatchId !== regBatchFilter) return false;
      if (regSearch.trim()) {
        const q = regSearch.trim().toLowerCase();
        const hay = `${p.fullName} ${p.email} ${p.phone} ${p.organisation} ${p.department} ${p.registrationNumber} ${p.trainingTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [registry, regProgrammeFilter, regBatchFilter, regSearch]);

  const exportTargetRecords = useMemo(() => {
    if (exportScope === 'selected') return registry.filter((p) => selectedRegIds.has(p.id));
    if (exportScope === 'programme') {
      return regProgrammeFilter === 'all'
        ? registry
        : registry.filter((p) => p.trainingTitle === regProgrammeFilter);
    }
    if (exportScope === 'batch') {
      return regBatchFilter === 'all'
        ? registry
        : registry.filter((p) => p.importBatchId === regBatchFilter);
    }
    return registry;
  }, [exportScope, registry, selectedRegIds, regProgrammeFilter, regBatchFilter]);

  const handleExport = async (fmt: 'xlsx' | 'csv' | 'pdf' | 'docx') => {
    if (exportTargetRecords.length === 0) {
      onNotice({ type: 'error', text: 'No participant records match the selected export scope.' });
      return;
    }
    setIsExporting(fmt);
    try {
      const meta = {
        title: 'MFM Digital Innovation — Registered Training Participants',
        programmeFilter: regProgrammeFilter !== 'all' ? regProgrammeFilter : undefined,
      };
      if (fmt === 'xlsx') await exportParticipantsToExcel(exportTargetRecords, meta);
      else if (fmt === 'csv') exportParticipantsToCsv(exportTargetRecords);
      else if (fmt === 'pdf') exportParticipantsToPdf(exportTargetRecords, meta);
      else if (fmt === 'docx') await exportParticipantsToDocx(exportTargetRecords, meta);
      onNotice({
        type: 'success',
        text: `Exported ${exportTargetRecords.length} participant record(s) as ${fmt.toUpperCase()}.`,
      });
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || `Failed to export ${fmt.toUpperCase()}.` });
    } finally {
      setIsExporting(null);
    }
  };

  const acceptStringForMethod = () => {
    if (importMethod === 'pdf') return '.pdf,application/pdf';
    if (importMethod === 'docx') return '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (importMethod === 'excel') return '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
    if (importMethod === 'csv') return '.csv,text/csv';
    if (importMethod === 'image') return '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
    return '*';
  };

  const saveInlineRegEdit = async () => {
    if (!editingRegId) return;
    try {
      await updateMfmParticipantAdmin(editingRegId, editingRegDraft);
      setEditingRegId(null);
      setEditingRegDraft({});
      await loadRegistry();
      onNotice({ type: 'success', text: 'Participant record updated.' });
    } catch (err: any) {
      onNotice({ type: 'error', text: err?.message || 'Could not update participant.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: IMPORT PARTICIPANTS' DATA */}
      <div className="bg-[#0B162C] border border-[#1E335C] rounded-2xl p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Upload className="w-5 h-5 text-[#E8CE80]" />
              Import Participants' Data
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Upload participant documents, spreadsheets, scanned attendance images, or sync live registrations from TonyGists Forms. Certificate output formats (PDF / DOCX) are configured separately during certificate generation.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#E8CE80] bg-[#132547] border border-[#B88D18]/40 px-3 py-1.5 rounded-lg shrink-0">
            <Database className="w-3.5 h-3.5" />
            <span>{registry.length} Registered Participant{registry.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        {fallbackWarning && (
          <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-950/30 text-amber-200 text-xs flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{fallbackWarning}</span>
          </div>
        )}

        {/* Target Training Association */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#081122] border border-[#1C2F52] rounded-xl p-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Training Programme (Optional Default)
            </label>
            <select
              value={targetTrainingId}
              onChange={(e) => handleSelectTraining(e.target.value)}
              className="w-full bg-[#0F1E3D] border border-[#243B6B] rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="">-- Select saved training --</option>
              {trainings.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Custom Programme / Batch Name
            </label>
            <input
              type="text"
              value={targetTrainingTitle}
              onChange={(e) => setTargetTrainingTitle(e.target.value)}
              placeholder="e.g. Digital Innovation Bootcamp 2026"
              className="w-full bg-[#0F1E3D] border border-[#243B6B] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Default Certificate Category
            </label>
            <select
              value={targetCertType}
              onChange={(e) => setTargetCertType(e.target.value as MfmCertificateType)}
              className="w-full bg-[#0F1E3D] border border-[#243B6B] rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="completion">Certificate of Completion</option>
              <option value="attendance">Certificate of Attendance</option>
            </select>
          </div>
        </div>

        {/* 6 Import Method Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {(
            [
              { id: 'pdf', label: 'Upload PDF', sub: 'PDF.js & Local OCR', icon: FileText },
              { id: 'docx', label: 'Upload Word', sub: 'Mammoth.js .docx', icon: FileType },
              { id: 'excel', label: 'Upload Excel', sub: 'SheetJS .xlsx/.xls', icon: FileSpreadsheet },
              { id: 'csv', label: 'Upload CSV', sub: 'Native CSV Parser', icon: FileSpreadsheet },
              { id: 'image', label: 'Upload Images', sub: 'Tesseract.js OCR', icon: FileImage },
              { id: 'forms', label: 'Forms Export', sub: 'Optional Import', icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = importMethod === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setImportMethod(tab.id)}
                className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                  active
                    ? 'bg-[#162B54] border-[#E8CE80] text-white shadow-sm'
                    : 'bg-[#081122] border-[#1D3158] text-slate-300 hover:border-[#35548F]'
                }`}
              >
                <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-[#E8CE80]' : 'text-blue-400'}`} />
                <div className="text-xs font-bold leading-tight">{tab.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{tab.sub}</div>
              </button>
            );
          })}
        </div>

        {/* OCR Preprocessing Options for PDF & Image tabs */}
        {(importMethod === 'pdf' || importMethod === 'image') && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#081122] border border-[#1C2F52] rounded-xl px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-400 font-semibold">OCR Enhancement:</span>
              <select
                value={preprocessMode}
                onChange={(e) => setPreprocessMode(e.target.value as ImagePreprocessMode)}
                className="bg-[#0F1E3D] border border-[#243B6B] rounded-lg px-2.5 py-1 text-xs text-white"
              >
                <option value="auto">Auto Enhanced (Recommended)</option>
                <option value="binarized">High-Contrast Black/White (Scans & Photos)</option>
                <option value="original">Original Unmodified Image</option>
              </select>
            </div>
            {importMethod === 'pdf' && (
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forcePdfOcr}
                  onChange={(e) => setForcePdfOcr(e.target.checked)}
                  className="rounded border-slate-500"
                />
                Force Tesseract.js OCR on every PDF page
              </label>
            )}
          </div>
        )}

        {/* Dropzone OR Optional Forms Export Helper */}
        {importMethod !== 'forms' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            className={`border-2 border-dashed rounded-2xl p-8 text-center transition ${
              isDragging
                ? 'border-[#E8CE80] bg-[#162B54]/60'
                : 'border-[#264073] bg-[#081122]/80 hover:border-[#3E64AD]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptStringForMethod()}
              multiple={importMethod === 'image'}
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFilesSelected(e.target.files);
                }
              }}
              className="hidden"
            />
            {isExtracting ? (
              <div className="flex flex-col items-center gap-3 text-[#E8CE80] max-w-md mx-auto">
                <Loader2 className="w-8 h-8 animate-spin" />
                <p className="text-sm font-semibold">{extractStatusText || 'Extracting participants...'}</p>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#E8CE80] transition-all duration-200"
                    style={{ width: `${Math.max(4, extractProgress)}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Processing locally with open-source libraries (PDF.js / Tesseract.js / Mammoth.js / SheetJS) — {extractProgress}%
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#132547] border border-[#2B4A84] flex items-center justify-center">
                  <FolderOpen className="w-6 h-6 text-[#E8CE80]" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Drag & drop your {importMethod.toUpperCase()} {importMethod === 'image' ? 'files' : 'file'} here, or browse
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {importMethod === 'pdf' && 'Accepted: .pdf (PDF.js text extraction + automatic Tesseract.js OCR for scanned pages) • Max 15 MB'}
                    {importMethod === 'docx' && 'Accepted: .docx (Mammoth.js extracts tables, lists & paragraphs locally) • Max 15 MB'}
                    {importMethod === 'excel' && 'Accepted: .xlsx, .xls (SheetJS auto-detects headings + manual column mapping)'}
                    {importMethod === 'csv' && 'Accepted: .csv (Native CSV parser + manual column remapping)'}
                    {importMethod === 'image' && 'Accepted: JPG, JPEG, PNG, WEBP (multiple files, Tesseract.js English OCR locally)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold cursor-pointer"
                >
                  Choose {importMethod === 'image' ? 'Image(s)' : 'File'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#081122] border border-[#1E3560] rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#132547] border border-[#2B4A84] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-[#E8CE80]" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Import Registration Form Exports (No API Key Required)</h4>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  No external Forms API URL or API key is required. Export your registrations from TonyGists Forms, Google Forms, or any registration sheet as Excel, CSV, PDF, or Word (.docx) and upload them directly below.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setImportMethod('excel')}
                className="px-3.5 py-2 rounded-lg bg-[#162B54] hover:bg-[#1E3A70] border border-[#2F4F8C] text-xs font-semibold text-white cursor-pointer"
              >
                Upload Excel (.xlsx / .xls)
              </button>
              <button
                type="button"
                onClick={() => setImportMethod('csv')}
                className="px-3.5 py-2 rounded-lg bg-[#162B54] hover:bg-[#1E3A70] border border-[#2F4F8C] text-xs font-semibold text-white cursor-pointer"
              >
                Upload CSV (.csv)
              </button>
              <button
                type="button"
                onClick={() => setImportMethod('pdf')}
                className="px-3.5 py-2 rounded-lg bg-[#162B54] hover:bg-[#1E3A70] border border-[#2F4F8C] text-xs font-semibold text-white cursor-pointer"
              >
                Upload PDF / Scanned Sheet
              </button>
              <button
                type="button"
                onClick={() => setImportMethod('docx')}
                className="px-3.5 py-2 rounded-lg bg-[#162B54] hover:bg-[#1E3A70] border border-[#2F4F8C] text-xs font-semibold text-white cursor-pointer"
              >
                Upload Word (.docx)
              </button>
            </div>
          </div>
        )}

        {/* Raw Extracted Text & Manual OCR Correction Panel */}
        {rawExtractedText && (
          <div className="bg-[#081122] border border-[#1E3560] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                <span className="font-bold text-[#E8CE80]">Extracted Text Review</span>
                {extractionEngineLabel && (
                  <span className="ml-2 text-[11px] text-slate-400">&middot; Engine: {extractionEngineLabel}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowRawTextEditor((v) => !v)}
                className="text-xs font-semibold text-blue-300 hover:text-white cursor-pointer"
              >
                {showRawTextEditor ? 'Hide Raw Text' : 'View / Correct OCR Text'}
              </button>
            </div>
            {showRawTextEditor && (
              <div className="space-y-2">
                <textarea
                  value={rawExtractedText}
                  onChange={(e) => setRawExtractedText(e.target.value)}
                  rows={8}
                  className="w-full bg-[#0F1E3D] border border-[#243B6B] rounded-lg p-3 text-xs font-mono text-slate-100 leading-relaxed"
                  placeholder="Fix any OCR spelling issues here, then click Re-parse Text."
                />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-[11px] text-slate-400">
                    Tip: Put one participant per line (e.g. <code className="font-mono">Full Name | email@example.com | phone</code>) for instant parsing.
                  </p>
                  <button
                    type="button"
                    onClick={handleReparseEditedText}
                    className="px-3.5 py-1.5 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold cursor-pointer"
                  >
                    Re-parse Text
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: MANUAL COLUMN MAPPING (EXCEL / CSV / PDF / DOCX / OCR TABLES) */}
      {showMappingStep && rawSpreadsheetMatrix.length > 0 && (
        <div className="bg-[#0B162C] border border-[#B88D18]/60 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-[#E8CE80]">Map Detected Columns — {currentSourceFileName}</h4>
              <p className="text-xs text-slate-300">
                Verify which column maps to each participant field. Dietary, allergy, and emergency contact details are preserved separately from Email and Name.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {sheetNames.length > 1 && (
                <select
                  value={activeSheetName}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="bg-[#081122] border border-[#243B6B] rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>Sheet: {name}</option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => setShowMappingStep(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
            {columnMappings.map((col, idx) => (
              <div key={col.columnIndex} className="bg-[#081122] border border-[#1E335C] rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{col.header}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {Math.round(col.confidence * 100)}%
                  </span>
                </div>
                <select
                  value={col.mappedField}
                  onChange={(e) => {
                    const nextVal = e.target.value as MfmMappableField;
                    setColumnMappings((prev) =>
                      prev.map((m, i) => (i === idx ? { ...m, mappedField: nextVal, confidence: 1 } : m))
                    );
                  }}
                  className="w-full bg-[#0F1E3D] border border-[#2A467D] rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {MAPPABLE_FIELD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                {col.sampleValues.length > 0 && (
                  <p className="text-[10px] text-slate-400 truncate">
                    Sample: {col.sampleValues.slice(0, 2).join(' • ')}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleApplyColumnMapping}
              className="px-4 py-2 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold cursor-pointer"
            >
              Apply Column Mapping & Preview
            </button>
          </div>
        </div>
      )}

      {/* SECTION 3: EXTRACTION RESULTS & EDITABLE PREVIEW */}
      {previewRows.length > 0 && (
        <div className="bg-[#0B162C] border border-[#1E335C] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#E8CE80]" />
                Extracted Participants Preview ({currentSourceFileName || currentImportSource})
              </h4>
              <p className="text-xs text-slate-400">
                Review, fix OCR mistakes inline, add missing rows, choose duplicate handling, then confirm to save.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {rawSpreadsheetMatrix.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMappingStep(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#132547] border border-[#2B4A84] text-xs text-slate-200 hover:bg-[#1A315E] cursor-pointer"
                >
                  Remap Columns
                </button>
              )}
              <button
                type="button"
                onClick={handleAddManualPreviewRow}
                className="px-3 py-1.5 rounded-lg bg-[#132547] border border-[#2B4A84] text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { label: 'Total Detected', val: summary.totalDetected, cls: 'text-white border-[#243B6B]' },
              { label: 'Valid Records', val: summary.successfullyExtracted, cls: 'text-emerald-300 border-emerald-800/60' },
              { label: 'Invalid', val: summary.invalidIncomplete, cls: 'text-rose-300 border-rose-800/60' },
              { label: 'Potential Duplicates', val: summary.duplicateRecords, cls: 'text-amber-300 border-amber-700/60' },
              { label: 'Needs Review', val: summary.requiringReview, cls: 'text-sky-300 border-sky-800/60' },
            ].map((k) => (
              <div key={k.label} className={`bg-[#081122] border ${k.cls} rounded-xl p-3`}>
                <div className="text-[11px] text-slate-400">{k.label}</div>
                <div className="text-xl font-bold mt-0.5">{k.val}</div>
              </div>
            ))}
          </div>

          {/* Search, Filter & Duplicate Strategy */}
          <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  placeholder="Search preview..."
                  className="bg-[#081122] border border-[#243B6B] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white"
                />
              </div>
              <select
                value={previewFilter}
                onChange={(e) => setPreviewFilter(e.target.value as any)}
                className="bg-[#081122] border border-[#243B6B] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">All Rows ({previewRows.length})</option>
                <option value="valid">Clean ({summary.successfullyExtracted})</option>
                <option value="duplicates">Duplicates ({summary.duplicateRecords})</option>
                <option value="review">Needs Review ({summary.requiringReview})</option>
                <option value="invalid">Invalid ({summary.invalidIncomplete})</option>
              </select>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Duplicates:</span>
              <select
                value={duplicateStrategy}
                onChange={(e) => setDuplicateStrategy(e.target.value as MfmParticipantDuplicateAction)}
                className="bg-[#081122] border border-[#B88D18]/50 rounded-lg px-2.5 py-1.5 text-xs text-[#E8CE80]"
              >
                <option value="skip">Skip duplicates</option>
                <option value="update">Update existing records</option>
                <option value="replace">Allow approved replacement</option>
                <option value="keep_review">Keep for manual review</option>
              </select>
            </div>
          </div>

          {/* Editable Table */}
          <div className="overflow-x-auto border border-[#1E335C] rounded-xl">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead className="bg-[#081122] text-slate-300 border-b border-[#1E335C]">
                <tr>
                  <th className="p-2.5 w-9">
                    <input
                      type="checkbox"
                      checked={
                        filteredPreviewRows.length > 0 &&
                        filteredPreviewRows.every((r) => selectedPreviewIds.has(r.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedPreviewIds(new Set([...selectedPreviewIds, ...filteredPreviewRows.map((r) => r.id)]));
                        } else {
                          const next = new Set(selectedPreviewIds);
                          filteredPreviewRows.forEach((r) => next.delete(r.id));
                          setSelectedPreviewIds(next);
                        }
                      }}
                    />
                  </th>
                  <th className="p-2.5">Full Name *</th>
                  <th className="p-2.5">Email Address</th>
                  <th className="p-2.5">Phone</th>
                  <th className="p-2.5">Organisation / Dept</th>
                  <th className="p-2.5">Reg No.</th>
                  <th className="p-2.5">Status / Flags</th>
                  <th className="p-2.5 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#182B4F]">
                {filteredPreviewRows.map((row) => (
                  <tr key={row.id} className="bg-[#0B162C] hover:bg-[#10203F]">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={selectedPreviewIds.has(row.id)}
                        onChange={(e) => {
                          const next = new Set(selectedPreviewIds);
                          if (e.target.checked) next.add(row.id);
                          else next.delete(row.id);
                          setSelectedPreviewIds(next);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.fullName}
                        placeholder="Required for certificate"
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'fullName', e.target.value)}
                        title={row.fieldWarnings?.fullName || ''}
                        className={`w-full bg-[#081122] border rounded px-2 py-1 text-white ${
                          !row.fullName?.trim()
                            ? 'border-rose-500/80 ring-1 ring-rose-500/30'
                            : row.fieldWarnings?.fullName
                            ? 'border-amber-500/80'
                            : 'border-[#243B6B]'
                        }`}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="email"
                        value={row.email}
                        placeholder="Optional"
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'email', e.target.value)}
                        title={row.fieldWarnings?.email || ''}
                        className={`w-full bg-[#081122] border rounded px-2 py-1 text-white ${
                          row.fieldWarnings?.email
                            ? 'border-rose-500/80 ring-1 ring-rose-500/30'
                            : 'border-[#243B6B]'
                        }`}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.phone}
                        placeholder="Optional"
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'phone', e.target.value)}
                        title={row.fieldWarnings?.phone || ''}
                        className={`w-full bg-[#081122] border rounded px-2 py-1 text-white ${
                          row.fieldWarnings?.phone
                            ? 'border-amber-500/80'
                            : 'border-[#243B6B]'
                        }`}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.organisation}
                        placeholder="Org"
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'organisation', e.target.value)}
                        className="w-full bg-[#081122] border border-[#243B6B] rounded px-2 py-1 text-white mb-1"
                      />
                      <input
                        type="text"
                        value={row.department}
                        placeholder="Department"
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'department', e.target.value)}
                        className="w-full bg-[#081122] border border-[#243B6B] rounded px-2 py-1 text-slate-300 text-[11px]"
                      />
                      {(row.dietaryRequirements || row.allergies || row.emergencyContact) && (
                        <div className="mt-1 space-y-0.5 text-[10px] text-sky-300">
                          {row.dietaryRequirements && (
                            <div className="truncate" title={row.dietaryRequirements}>
                              Dietary: {row.dietaryRequirements}
                            </div>
                          )}
                          {row.allergies && (
                            <div className="truncate text-amber-200" title={row.allergies}>
                              Allergies: {row.allergies}
                            </div>
                          )}
                          {row.emergencyContact && (
                            <div className="truncate text-slate-300" title={row.emergencyContact}>
                              Emergency: {row.emergencyContact}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.registrationNumber}
                        placeholder="Reg No."
                        onChange={(e) => handleUpdatePreviewCell(row.id, 'registrationNumber', e.target.value)}
                        title={row.fieldWarnings?.registrationNumber || ''}
                        className={`w-28 bg-[#081122] border rounded px-2 py-1 text-white ${
                          row.fieldWarnings?.registrationNumber
                            ? 'border-amber-500/80'
                            : 'border-[#243B6B]'
                        }`}
                      />
                    </td>
                    <td className="p-2 max-w-[220px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            row.status === 'invalid'
                              ? 'bg-rose-950 text-rose-300 border border-rose-700/50'
                              : row.duplicateType && row.duplicateType !== 'none'
                              ? 'bg-amber-950 text-amber-300 border border-amber-700/50'
                              : row.status === 'needs_review'
                              ? 'bg-sky-950 text-sky-300 border border-sky-700/50'
                              : 'bg-emerald-950 text-emerald-300 border border-emerald-700/50'
                          }`}
                        >
                          {row.duplicateType && row.duplicateType !== 'none'
                            ? row.duplicateType === 'similar_name'
                              ? 'Similar Name'
                              : 'Duplicate'
                            : row.status.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInspectingRowId(row.id)}
                          className="text-[10px] font-semibold text-[#E8CE80] hover:underline cursor-pointer"
                        >
                          Inspect / Edit
                        </button>
                      </div>
                      {(row.extractionErrors || []).map((err, i) => (
                        <div key={i} className="text-[10px] text-rose-300 mt-0.5 flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {err}
                        </div>
                      ))}
                      {(row.extractionWarnings || []).slice(0, 2).map((w, i) => (
                        <div key={i} className="text-[10px] text-amber-200/90 mt-0.5">{w}</div>
                      ))}
                    </td>
                    <td className="p-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewRows((prev) => prev.filter((r) => r.id !== row.id));
                          const next = new Set(selectedPreviewIds);
                          next.delete(row.id);
                          setSelectedPreviewIds(next);
                          if (inspectingRowId === row.id) setInspectingRowId(null);
                        }}
                        className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-300">
              {selectedPreviewIds.size} of {previewRows.length} row(s) selected
              {saveProgress && ` • Saving ${saveProgress.done} / ${saveProgress.total}...`}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSavingBatch || selectedPreviewIds.size === 0}
                onClick={() => void handleConfirmAndSave(false)}
                className="px-4 py-2 rounded-lg bg-[#1A3566] hover:bg-[#234585] border border-[#325A9E] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Confirm & Save Participants
              </button>
              <button
                type="button"
                disabled={isSavingBatch || selectedPreviewIds.size === 0}
                onClick={() => void handleConfirmAndSave(true)}
                className="px-4 py-2 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                Save & Generate Certificates
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: REGISTERED PARTICIPANTS REGISTRY */}
      <div className="bg-[#0B162C] border border-[#1E335C] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#E8CE80]" />
              Registered Participants ({filteredRegistry.length})
            </h4>
            <p className="text-xs text-slate-400">
              Saved participants across all imports. Select any group to generate certificates in bulk or export a register.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadRegistry()}
              className="px-3 py-1.5 rounded-lg bg-[#132547] border border-[#2B4A84] text-xs text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRegistry ? 'animate-spin' : ''}`} /> Refresh
            </button>
            {selectedRegIds.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const selected = registry.filter((p) => selectedRegIds.has(p.id));
                    onSendToCertificateGenerator(selected, {
                      trainingId: targetTrainingId || null,
                      trainingTitle: targetTrainingTitle || selected[0]?.trainingTitle || '',
                      certificateType: targetCertType,
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  Generate Certificates ({selectedRegIds.size})
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const count = await bulkDeleteMfmParticipantsAdmin(Array.from(selectedRegIds));
                      setSelectedRegIds(new Set());
                      await loadRegistry();
                      onNotice({ type: 'success', text: `Deleted ${count} participant record(s).` });
                    } catch (err: any) {
                      onNotice({ type: 'error', text: err?.message || 'Delete failed.' });
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-700/60 text-rose-200 text-xs font-semibold cursor-pointer"
                >
                  Delete Selected
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              placeholder="Search name, email, phone, org, reg no..."
              className="w-full bg-[#081122] border border-[#243B6B] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
          <select
            value={regProgrammeFilter}
            onChange={(e) => setRegProgrammeFilter(e.target.value)}
            className="bg-[#081122] border border-[#243B6B] rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="all">All Programmes</option>
            {uniqueProgrammes.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={regBatchFilter}
            onChange={(e) => setRegBatchFilter(e.target.value)}
            className="bg-[#081122] border border-[#243B6B] rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="all">All Import Batches</option>
            {importBatches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.sourceFileName || b.source} ({b.savedCount + b.updatedCount})
              </option>
            ))}
          </select>
        </div>

        {filteredRegistry.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 bg-[#081122] rounded-xl border border-[#192D52]">
            {loadingRegistry ? 'Loading registered participants...' : 'No saved participants yet. Import a document, spreadsheet, image, or form above to get started.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#1E335C] rounded-xl max-h-[380px]">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-[#081122] text-slate-300 sticky top-0 border-b border-[#1E335C]">
                <tr>
                  <th className="p-2.5 w-9">
                    <input
                      type="checkbox"
                      checked={
                        filteredRegistry.length > 0 &&
                        filteredRegistry.every((r) => selectedRegIds.has(r.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) setSelectedRegIds(new Set(filteredRegistry.map((r) => r.id)));
                        else setSelectedRegIds(new Set());
                      }}
                    />
                  </th>
                  <th className="p-2.5">Participant</th>
                  <th className="p-2.5">Phone / Org</th>
                  <th className="p-2.5">Programme</th>
                  <th className="p-2.5">Source</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#182B4F]">
                {filteredRegistry.map((p) => (
                  <tr key={p.id} className="hover:bg-[#10203F]">
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={selectedRegIds.has(p.id)}
                        onChange={(e) => {
                          const next = new Set(selectedRegIds);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          setSelectedRegIds(next);
                        }}
                      />
                    </td>
                    <td className="p-2.5">
                      {editingRegId === p.id ? (
                        <div className="space-y-1">
                          <input
                            value={editingRegDraft.fullName ?? p.fullName}
                            onChange={(e) => setEditingRegDraft((d) => ({ ...d, fullName: e.target.value }))}
                            className="w-full bg-[#081122] border border-[#243B6B] rounded px-2 py-1 text-white"
                          />
                          <input
                            value={editingRegDraft.email ?? p.email}
                            onChange={(e) => setEditingRegDraft((d) => ({ ...d, email: e.target.value }))}
                            className="w-full bg-[#081122] border border-[#243B6B] rounded px-2 py-1 text-slate-300 text-[11px]"
                          />
                        </div>
                      ) : (
                        <>
                          <div className="font-semibold text-white">{p.fullName}</div>
                          <div className="text-[11px] text-slate-400">{p.email || 'No email'}</div>
                        </>
                      )}
                    </td>
                    <td className="p-2.5 text-slate-300">
                      <div>{p.phone || '—'}</div>
                      <div className="text-[11px] text-slate-400">
                        {[p.organisation, p.department].filter(Boolean).join(' • ') || '—'}
                      </div>
                    </td>
                    <td className="p-2.5 text-slate-200">{p.trainingTitle || '—'}</td>
                    <td className="p-2.5 text-[11px] text-slate-400 uppercase">{p.source.replace('_', ' ')}</td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded bg-[#132547] border border-[#2B4A84] text-[10px] font-semibold text-[#E8CE80] uppercase">
                        {p.certificateNumber || p.status}
                      </span>
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap space-x-2">
                      {editingRegId === p.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void saveInlineRegEdit()}
                            className="text-emerald-300 text-[11px] font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRegId(null)}
                            className="text-slate-400 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRegId(p.id);
                              setEditingRegDraft(p);
                            }}
                            className="text-sky-300 hover:text-sky-200 text-[11px] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteMfmParticipantAdmin(p.id);
                                await loadRegistry();
                                onNotice({ type: 'success', text: `Deleted ${p.fullName}.` });
                              } catch (err: any) {
                                onNotice({ type: 'error', text: err?.message || 'Delete failed.' });
                              }
                            }}
                            className="text-rose-400 hover:text-rose-300 text-[11px] cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION 5: EXPORT PARTICIPANTS' DATA (SEPARATE FROM CERTIFICATE FORMATS) */}
      <div className="bg-[#0B162C] border border-[#1E335C] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-[#E8CE80]" />
              Export Participants' Data
            </h4>
            <p className="text-xs text-slate-400">
              Download stored participant records as Excel, CSV, PDF, or editable Word register tables (separate from certificate PDF/DOCX downloads).
            </p>
          </div>
          <select
            value={exportScope}
            onChange={(e) => setExportScope(e.target.value as any)}
            className="bg-[#081122] border border-[#243B6B] rounded-lg px-3 py-2 text-xs text-white"
          >
            <option value="all">All Registered Participants ({registry.length})</option>
            <option value="selected">Selected Participants ({selectedRegIds.size})</option>
            <option value="programme">Filtered by Programme ({regProgrammeFilter})</option>
            <option value="batch">Filtered by Import Batch ({regBatchFilter})</option>
          </select>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(
            [
              { fmt: 'xlsx', label: 'Export Excel (.xlsx)', cls: 'border-emerald-700/60 hover:bg-emerald-950/40' },
              { fmt: 'csv', label: 'Export CSV (.csv)', cls: 'border-sky-700/60 hover:bg-sky-950/40' },
              { fmt: 'pdf', label: 'Export PDF (.pdf)', cls: 'border-rose-700/60 hover:bg-rose-950/40' },
              { fmt: 'docx', label: 'Export Word (.docx)', cls: 'border-indigo-700/60 hover:bg-indigo-950/40' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.fmt}
              type="button"
              disabled={isExporting !== null || exportTargetRecords.length === 0}
              onClick={() => void handleExport(btn.fmt)}
              className={`px-3 py-2.5 rounded-xl bg-[#081122] border ${btn.cls} text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40`}
            >
              {isExporting === btn.fmt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-[#E8CE80]" />}
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 6: IMPORT HISTORY */}
      <div className="bg-[#0B162C] border border-[#1E335C] rounded-2xl p-5 space-y-3">
        <h4 className="text-base font-bold text-white flex items-center gap-2">
          <History className="w-4 h-4 text-[#E8CE80]" />
          Import History ({importBatches.length})
        </h4>
        {importBatches.length === 0 ? (
          <p className="text-xs text-slate-400">No participant import batches recorded yet.</p>
        ) : (
          <div className="overflow-x-auto border border-[#1E335C] rounded-xl">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-[#081122] text-slate-300 border-b border-[#1E335C]">
                <tr>
                  <th className="p-2.5">Source File / Form</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Programme</th>
                  <th className="p-2.5">Counts</th>
                  <th className="p-2.5">Imported By</th>
                  <th className="p-2.5 text-right">Archive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#182B4F]">
                {importBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-[#10203F]">
                    <td className="p-2.5 text-white font-medium">{b.sourceFileName || b.formsTitle || b.id}</td>
                    <td className="p-2.5 uppercase text-[11px] text-[#E8CE80]">{b.source.replace('_', ' ')}</td>
                    <td className="p-2.5 text-slate-300">{b.trainingTitle || '—'}</td>
                    <td className="p-2.5 text-slate-300">
                      Detected {b.totalDetected} • Saved {b.savedCount} • Updated {b.updatedCount} • Skipped {b.skippedDuplicateCount}
                    </td>
                    <td className="p-2.5 text-slate-400">
                      <div>{b.createdBy}</div>
                      <div className="text-[10px]">{b.createdAt.slice(0, 16).replace('T', ' ')}</div>
                    </td>
                    <td className="p-2.5 text-right">
                      {b.privateStorageKey ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await downloadPrivateImportSourceFile(b);
                            } catch (err: any) {
                              onNotice({ type: 'error', text: err?.message || 'Unable to download source file.' });
                            }
                          }}
                          className="text-sky-300 hover:text-sky-200 text-[11px] font-semibold cursor-pointer"
                        >
                          Download Source
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* FULL-FIELD PARTICIPANT INSPECTOR / EDITOR MODAL */}
      {(() => {
        const inspected = inspectingRowId
          ? previewRows.find((r) => r.id === inspectingRowId) || null
          : null;
        if (!inspected) return null;
        const fields: Array<{ key: keyof MfmParticipantRecord; label: string; placeholder?: string; span2?: boolean }> = [
          { key: 'fullName', label: 'Full Name *', placeholder: 'e.g. John Michael', span2: true },
          { key: 'firstName', label: 'First Name' },
          { key: 'middleName', label: 'Middle Name' },
          { key: 'lastName', label: 'Last Name / Surname' },
          { key: 'email', label: 'Email Address (Optional)', placeholder: 'name@example.com' },
          { key: 'phone', label: 'Phone Number', placeholder: '08012345678' },
          { key: 'registrationNumber', label: 'Registration Number', placeholder: 'DPR-2026121' },
          { key: 'gender', label: 'Gender' },
          { key: 'organisation', label: 'Organisation / Institution' },
          { key: 'department', label: 'Department / Unit' },
          { key: 'position', label: 'Designation / Role' },
          { key: 'state', label: 'State / Region' },
          { key: 'country', label: 'Country' },
          { key: 'trainingTitle', label: 'Programme / Event Name', span2: true },
          { key: 'dietaryRequirements', label: 'Dietary Requirements', placeholder: 'e.g. Vegetarian, No allergies' },
          { key: 'allergies', label: 'Allergies', placeholder: 'e.g. Dairy, soy, peanuts' },
          { key: 'emergencyContact', label: 'Emergency Contact', placeholder: 'Name & phone number', span2: true },
        ];
        const extraCustom = Object.entries(inspected.customFields || {}).filter(
          ([k]) => !['Dietary Requirements', 'Allergies', 'Emergency Contact'].includes(k)
        );
        return (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="bg-[#0B162C] border border-[#2A467D] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-white">Inspect & Edit Participant Record</h4>
                  <p className="text-xs text-slate-400">
                    Review every extracted field and correct any uncertain values before importing. Only Full Name is required for certificates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingRowId(null)}
                  className="text-slate-400 hover:text-white p-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {((inspected.extractionErrors || []).length > 0 || (inspected.extractionWarnings || []).length > 0) && (
                <div className="rounded-xl border border-amber-700/50 bg-[#081122] p-3 space-y-1 text-xs">
                  {(inspected.extractionErrors || []).map((e, idx) => (
                    <div key={`err-${idx}`} className="text-rose-300 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {e}
                    </div>
                  ))}
                  {(inspected.extractionWarnings || []).map((w, idx) => (
                    <div key={`warn-${idx}`} className="text-amber-200 flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {w}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {fields.map((f) => {
                  const warn = inspected.fieldWarnings?.[f.key as string];
                  const val = String((inspected as any)[f.key] ?? '');
                  const isMissingName = f.key === 'fullName' && !val.trim();
                  return (
                    <div key={String(f.key)} className={f.span2 ? 'sm:col-span-2' : ''}>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {f.label}
                      </label>
                      <input
                        type={f.key === 'email' ? 'email' : 'text'}
                        value={val}
                        placeholder={f.placeholder || ''}
                        onChange={(e) => handleUpdatePreviewCell(inspected.id, f.key, e.target.value)}
                        className={`w-full bg-[#081122] border rounded-lg px-3 py-2 text-xs text-white ${
                          isMissingName || (f.key === 'email' && warn)
                            ? 'border-rose-500/80'
                            : warn
                            ? 'border-amber-500/80'
                            : 'border-[#243B6B]'
                        }`}
                      />
                      {warn && (
                        <p className="text-[10px] text-amber-300 mt-0.5">{warn}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              {extraCustom.length > 0 && (
                <div className="bg-[#081122] border border-[#1E335C] rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#E8CE80]">
                    Additional Preserved Fields
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {extraCustom.map(([k, v]) => (
                      <div key={k} className="bg-[#0F1E3D] border border-[#243B6B] rounded-lg px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-400">{k}</div>
                        <div className="text-slate-100 break-words">{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInspectingRowId(null)}
                  className="px-4 py-2 rounded-lg bg-[#B88D18] hover:bg-[#cca022] text-[#081122] text-xs font-bold cursor-pointer"
                >
                  Done Reviewing
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
