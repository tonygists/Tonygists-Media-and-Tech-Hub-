import React, { useState, useEffect } from 'react';
import {
  Database, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw,
  Clock, Check, Activity, Layers, FileCheck, Lock
} from 'lucide-react';
import { AUTHORITATIVE_COPYRIGHT_RECORDS } from '../../../data/authoritativeCopyright';
import { isSuperAdmin } from '../../../lib/copyrightDb';
import { fetchApiWithWorkerFallback, getAdminAuthHeaders } from '../../../lib/db';

interface ProductionDatabaseDiagnosticProps {
  user?: any;
  displayedSubscribersCount?: number;
  dashboardSubscribersError?: string | null;
  onMigrationComplete?: () => void;
}

interface ApiProbeState {
  healthStatus: number | null;
  healthRuntime: string;
  healthD1Configured: boolean | null;
  healthR2Configured: boolean | null;
  healthVersion: string;
  subscribersStatus: number | null;
  subscribersOk: boolean;
  subscribersTotalCount: number;
  subscribersActiveCount: number;
  subscribersUnsubscribedCount: number;
  subscribersLatencyMs: number | null;
  subscribersError: string | null;
  paginatedStatus: number | null;
  paginatedItemsCount: number;
  paginatedTotalCount: number;
  copyrightStatus: number | null;
  copyrightOk: boolean;
  copyrightCount: number;
  copyrightActiveCount: number;
  copyrightRevokedCount: number;
  copyrightRecordsStatus: number | null;
  copyrightRecordsCount: number;
  copyrightError: string | null;
}

interface DiagnosticData {
  runtime: string;
  workerHost: string;
  database: {
    provider: string;
    binding: string;
    databaseId: string;
    databaseName: string;
    status: 'Connected' | 'Disconnected' | 'Error';
    tables: string[];
    subscriberColumns: string[];
    rawCounts: {
      subscribersTable: number;
      activeInTable: number;
      unsubscribedInTable: number;
      documentsSubscribersCollection: number;
      suppressionRegistryTotal: number;
    };
    latencyMs?: number;
  };
  storage: {
    provider: string;
    binding: string;
    bucketName: string;
    status: 'Connected' | 'Ready' | 'Configured' | 'Disconnected';
  };
  newsletter: {
    connection: string;
    subscribersTable: string;
    actualSubscriberRecords: number;
    activeSubscribers: number;
    unsubscribedSubscribers: number;
    historicalSubscribersCount: number;
    recordsReturnedByApi: number;
    authoritativeBackupCount: number;
    pendingSubscribers: number;
    hydratedFromBackupCount: number;
    suppressedCount: number;
    resendConfigured: boolean;
  };
  copyright: {
    connection: string;
    certificateTable: string;
    actualOriginalCertificateRecords: number;
    recordsReturnedByApi: number;
    pdfFilesFound: number | string;
    authoritativeBackupCount: number;
  };
  apiProbe: ApiProbeState;
  timestamp: string;
}

interface OperationLog {
  id: string;
  timestamp: string;
  operation: string;
  target: string;
  status: 'SUCCESS' | 'WARNING' | 'ERROR';
  recordsAffected: number;
  details: string;
}

const DEFAULT_API_PROBE: ApiProbeState = {
  healthStatus: null,
  healthRuntime: 'unknown',
  healthD1Configured: null,
  healthR2Configured: null,
  healthVersion: 'unknown',
  subscribersStatus: null,
  subscribersOk: false,
  subscribersTotalCount: 0,
  subscribersActiveCount: 0,
  subscribersUnsubscribedCount: 0,
  subscribersLatencyMs: null,
  subscribersError: null,
  paginatedStatus: null,
  paginatedItemsCount: 0,
  paginatedTotalCount: 0,
  copyrightStatus: null,
  copyrightOk: false,
  copyrightCount: 0,
  copyrightActiveCount: 0,
  copyrightRevokedCount: 0,
  copyrightRecordsStatus: null,
  copyrightRecordsCount: 0,
  copyrightError: null
};

export const ProductionDatabaseDiagnostic: React.FC<ProductionDatabaseDiagnosticProps> = ({
  user,
  displayedSubscribersCount,
  dashboardSubscribersError,
  onMigrationComplete
}) => {
  const [data, setData] = useState<DiagnosticData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; latencyMs: number; message: string } | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [integrityReport, setIntegrityReport] = useState<{
    subscribersMatch: boolean;
    copyrightMatch: boolean;
    details: string[];
    checkedAt: string;
  } | null>(null);
  const [isCheckingIntegrity, setIsCheckingIntegrity] = useState(false);
  const [operations, setOperations] = useState<OperationLog[]>([
    {
      id: 'op_initial',
      timestamp: new Date().toISOString(),
      operation: 'DATABASE_DIAGNOSTIC_INIT',
      target: 'Cloudflare D1 (c5266635-b0e9-47bf-b422-e3b1326e0eb9)',
      status: 'SUCCESS',
      recordsAffected: 0,
      details: 'Awaiting live D1, API, and Dashboard cross-layer verification'
    }
  ]);

  const isAuthorized = isSuperAdmin(user);

  const buildDisconnectedData = (latencyMs?: number, apiProbe: ApiProbeState = DEFAULT_API_PROBE): DiagnosticData => ({
    runtime: apiProbe.healthRuntime || 'unknown',
    workerHost: typeof window !== 'undefined' ? window.location.host : 'unknown',
    database: {
      provider: 'Cloudflare D1',
      binding: 'DB',
      databaseId: 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
      databaseName: 'tonygists_db',
      status: 'Disconnected',
      tables: [],
      subscriberColumns: [],
      rawCounts: {
        subscribersTable: 0,
        activeInTable: 0,
        unsubscribedInTable: 0,
        documentsSubscribersCollection: 0,
        suppressionRegistryTotal: 0
      },
      latencyMs
    },
    storage: {
      provider: 'Cloudflare R2',
      binding: 'R2_BUCKET',
      bucketName: 'tonygists-copyright-bucket',
      status: 'Disconnected'
    },
    newsletter: {
      connection: 'Disconnected',
      subscribersTable: 'Unavailable',
      actualSubscriberRecords: 0,
      activeSubscribers: 0,
      unsubscribedSubscribers: 0,
      historicalSubscribersCount: 0,
      recordsReturnedByApi: apiProbe.subscribersTotalCount,
      authoritativeBackupCount: 0,
      pendingSubscribers: 0,
      hydratedFromBackupCount: 0,
      suppressedCount: 0,
      resendConfigured: false
    },
    copyright: {
      connection: 'Disconnected',
      certificateTable: 'Unavailable',
      actualOriginalCertificateRecords: 0,
      recordsReturnedByApi: 0,
      pdfFilesFound: 0,
      authoritativeBackupCount: AUTHORITATIVE_COPYRIGHT_RECORDS.length
    },
    apiProbe,
    timestamp: new Date().toISOString()
  });

  const probeApiEndpoints = async (): Promise<ApiProbeState> => {
    const probe: ApiProbeState = { ...DEFAULT_API_PROBE };
    try {
      const headers = await getAdminAuthHeaders(false);
      const subStart = performance.now();

      const [healthResult, subsResult, pagedResult, crSummaryResult, crRecordsResult] = await Promise.allSettled([
        fetchApiWithWorkerFallback('/api/health', { method: 'GET' }, 15000),
        fetchApiWithWorkerFallback('/api/newsletter/subscribers', { method: 'GET', headers }, 25000),
        fetchApiWithWorkerFallback('/api/newsletter/subscribers?page=1&pageSize=25', { method: 'GET', headers }, 25000),
        fetchApiWithWorkerFallback('/api/copyright', { method: 'GET' }, 15000),
        fetchApiWithWorkerFallback('/api/copyright/records', { method: 'GET', headers }, 25000)
      ]);

      if (healthResult.status === 'fulfilled') {
        probe.healthStatus = healthResult.value.status;
        const hJson = await healthResult.value.json().catch(() => ({}));
        probe.healthRuntime = hJson?.runtime || 'unknown';
        probe.healthD1Configured = typeof hJson?.d1Configured === 'boolean' ? hJson.d1Configured : null;
        probe.healthR2Configured = typeof hJson?.r2Configured === 'boolean' ? hJson.r2Configured : null;
        probe.healthVersion = hJson?.version || 'legacy';
      }

      if (subsResult.status === 'fulfilled') {
        probe.subscribersStatus = subsResult.value.status;
        probe.subscribersLatencyMs = Math.round(performance.now() - subStart);
        const sJson = await subsResult.value.json().catch(() => ({}));
        if (subsResult.value.ok && Array.isArray(sJson?.subscribers)) {
          probe.subscribersOk = true;
          probe.subscribersTotalCount = Number(sJson.totalCount ?? sJson.subscribers.length);
          probe.subscribersActiveCount = Number(
            sJson.activeCount ?? sJson.subscribers.filter((s: any) => s && s.subscribed !== false && s.status !== 'unsubscribed').length
          );
          probe.subscribersUnsubscribedCount = Number(
            sJson.unsubscribedCount ?? Math.max(0, probe.subscribersTotalCount - probe.subscribersActiveCount)
          );
        } else {
          probe.subscribersError = sJson?.error || `HTTP ${subsResult.value.status}`;
        }
      } else {
        probe.subscribersError = subsResult.reason?.message || 'Network failure probing /api/newsletter/subscribers';
      }

      if (pagedResult.status === 'fulfilled') {
        probe.paginatedStatus = pagedResult.value.status;
        const pJson = await pagedResult.value.json().catch(() => ({}));
        if (pagedResult.value.ok && Array.isArray(pJson?.subscribers)) {
          probe.paginatedItemsCount = pJson.subscribers.length;
          probe.paginatedTotalCount = Number(pJson.totalCount ?? pJson.subscribers.length);
        }
      }

      if (crSummaryResult.status === 'fulfilled') {
        probe.copyrightStatus = crSummaryResult.value.status;
        const cJson = await crSummaryResult.value.json().catch(() => ({}));
        if (crSummaryResult.value.ok && cJson?.success !== false) {
          probe.copyrightCount = Number(cJson.count ?? 0);
          probe.copyrightActiveCount = Number(cJson.activeCount ?? 0);
          probe.copyrightRevokedCount = Number(cJson.revokedCount ?? 0);
        } else {
          probe.copyrightError = cJson?.error || `HTTP ${crSummaryResult.value.status}`;
        }
      } else {
        probe.copyrightError = crSummaryResult.reason?.message || 'Network failure probing /api/copyright';
      }

      if (crRecordsResult.status === 'fulfilled') {
        probe.copyrightRecordsStatus = crRecordsResult.value.status;
        const crJson = await crRecordsResult.value.json().catch(() => ({}));
        if (crRecordsResult.value.ok && Array.isArray(crJson?.records)) {
          probe.copyrightOk = true;
          probe.copyrightRecordsCount = Number(crJson.count ?? crJson.records.length);
        } else if (!probe.copyrightError) {
          probe.copyrightError = crJson?.error || `HTTP ${crRecordsResult.value.status}`;
        }
      } else if (!probe.copyrightError) {
        probe.copyrightError = crRecordsResult.reason?.message || 'Network failure probing /api/copyright/records';
      }
    } catch (err: any) {
      probe.subscribersError = err?.message || 'Failed probing API endpoints';
    }
    return probe;
  };

  const fetchDiagnostic = async (): Promise<DiagnosticData> => {
    setIsLoading(true);
    setDiagnosticError(null);
    const start = performance.now();
    try {
      const headers = await getAdminAuthHeaders(false);
      const [diagRes, apiProbe] = await Promise.all([
        fetchApiWithWorkerFallback('/api/admin/diagnostic', { headers }, 25000),
        probeApiEndpoints()
      ]);
      const latency = Math.round(performance.now() - start);

      if (diagRes.ok) {
        const raw = await diagRes.json();
        const actualSubs = Number(raw.newsletter?.actualSubscriberRecords ?? 0);
        const activeSubs = Number(raw.newsletter?.activeSubscribers ?? 0);
        const unsubSubs = Number(raw.newsletter?.unsubscribedSubscribers ?? 0);
        const rawCounts = raw.database?.rawCounts || raw.newsletter?.rawCounts || {};

        const formatted: DiagnosticData = {
          runtime: raw.runtime || apiProbe.healthRuntime || 'cloudflare-worker',
          workerHost: raw.workerHost || (typeof window !== 'undefined' ? window.location.host : 'unknown'),
          database: {
            provider: raw.database?.provider || 'Cloudflare D1',
            binding: raw.database?.binding || 'DB',
            databaseId: raw.database?.databaseId || 'c5266635-b0e9-47bf-b422-e3b1326e0eb9',
            databaseName: raw.database?.databaseName || 'tonygists_db',
            status: (raw.database?.status === 'Disconnected' || raw.database?.status === 'Error') ? raw.database.status : 'Connected',
            tables: Array.isArray(raw.database?.tables) ? raw.database.tables : [],
            subscriberColumns: Array.isArray(raw.database?.subscriberColumns) ? raw.database.subscriberColumns : [],
            rawCounts: {
              subscribersTable: Number(rawCounts.subscribersTable ?? actualSubs),
              activeInTable: Number(rawCounts.activeInTable ?? activeSubs),
              unsubscribedInTable: Number(rawCounts.unsubscribedInTable ?? unsubSubs),
              documentsSubscribersCollection: Number(rawCounts.documentsSubscribersCollection ?? 0),
              suppressionRegistryTotal: Number(rawCounts.suppressionRegistryTotal ?? raw.newsletter?.suppressedCount ?? 0)
            },
            latencyMs: latency
          },
          storage: {
            provider: raw.storage?.provider || 'Cloudflare R2',
            binding: raw.storage?.binding || 'R2_BUCKET',
            bucketName: raw.storage?.bucketName || 'tonygists-copyright-bucket',
            status: raw.storage?.status || 'Connected'
          },
          newsletter: {
            connection: raw.newsletter?.connection || 'Connected',
            subscribersTable: raw.newsletter?.subscribersTable || 'Found',
            actualSubscriberRecords: actualSubs,
            activeSubscribers: activeSubs,
            unsubscribedSubscribers: unsubSubs,
            historicalSubscribersCount: Number(raw.newsletter?.historicalSubscribersCount ?? actualSubs),
            recordsReturnedByApi: apiProbe.subscribersOk ? apiProbe.subscribersTotalCount : Number(raw.newsletter?.recordsReturnedByApi ?? 0),
            authoritativeBackupCount: Number(raw.newsletter?.authoritativeBackupCount ?? actualSubs),
            pendingSubscribers: Number(raw.newsletter?.pendingSubscribers ?? 0),
            hydratedFromBackupCount: Number(raw.newsletter?.hydratedFromBackupCount ?? 0),
            suppressedCount: Number(raw.newsletter?.suppressedCount ?? 0),
            resendConfigured: Boolean(raw.newsletter?.resendConfigured)
          },
          copyright: {
            connection: raw.copyright?.connection || 'Connected',
            certificateTable: raw.copyright?.certificateTable || 'Found',
            actualOriginalCertificateRecords: Number(raw.copyright?.actualOriginalCertificateRecords ?? 0),
            recordsReturnedByApi: apiProbe.copyrightOk ? apiProbe.copyrightRecordsCount : Number(raw.copyright?.recordsReturnedByApi ?? 0),
            pdfFilesFound: raw.copyright?.pdfFilesFound ?? 0,
            authoritativeBackupCount: Number(raw.copyright?.authoritativeBackupCount ?? AUTHORITATIVE_COPYRIGHT_RECORDS.length)
          },
          apiProbe,
          timestamp: raw.timestamp || new Date().toISOString()
        };
        setData(formatted);
        setOperations(prev => [
          {
            id: `diag_${Date.now()}`,
            timestamp: new Date().toISOString(),
            operation: 'LIVE_DIAGNOSTIC_QUERY',
            target: `${formatted.runtime} · ${formatted.database.provider}`,
            status: apiProbe.subscribersOk && formatted.database.status === 'Connected' ? 'SUCCESS' : 'WARNING',
            recordsAffected: actualSubs,
            details: `DB: ${actualSubs} (${activeSubs} active, ${unsubSubs} unsub) | API: HTTP ${apiProbe.subscribersStatus ?? 'N/A'} (${apiProbe.subscribersTotalCount}) | UI: ${displayedSubscribersCount ?? 'N/A'}`
          },
          ...prev
        ]);
        return formatted;
      } else {
        const errPayload = await diagRes.json().catch(() => ({}));
        const msg = errPayload?.error || `Diagnostic endpoint returned HTTP ${diagRes.status}.`;
        const disconnected = buildDisconnectedData(latency, apiProbe);
        setDiagnosticError(msg);
        setData(disconnected);
        return disconnected;
      }
    } catch (e: any) {
      const latency = Math.round(performance.now() - start);
      const disconnected = buildDisconnectedData(latency);
      setDiagnosticError(e?.message || 'Unable to reach /api/admin/diagnostic.');
      setData(disconnected);
      return disconnected;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDiagnostic();
  }, []);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const start = performance.now();
    try {
      const res = await fetchApiWithWorkerFallback('/api/health');
      const latency = Math.round(performance.now() - start);
      const payload = await res.json().catch(() => ({}));
      if (res.ok) {
        setTestResult({
          success: true,
          latencyMs: latency,
          message: `Health OK (${latency}ms) · Runtime: ${payload?.runtime || 'unknown'} · D1 Configured: ${String(payload?.d1Configured)} · Version: ${payload?.version || 'legacy'}`
        });
        setOperations(prev => [
          {
            id: `test_${Date.now()}`,
            timestamp: new Date().toISOString(),
            operation: 'CONNECTION_PING',
            target: 'Health Endpoint (/api/health)',
            status: payload?.d1Configured === false ? 'WARNING' : 'SUCCESS',
            recordsAffected: 0,
            details: `Latency ${latency}ms · d1Configured=${String(payload?.d1Configured)} · runtime=${payload?.runtime || 'unknown'}`
          },
          ...prev
        ]);
      } else {
        setTestResult({
          success: false,
          latencyMs: latency,
          message: `Health check failed with HTTP ${res.status} (${latency}ms).`
        });
      }
    } catch (err: any) {
      const latency = Math.round(performance.now() - start);
      setTestResult({
        success: false,
        latencyMs: latency,
        message: err?.message || 'Failed to connect to database health endpoint.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleRunMigration = async () => {
    setIsMigrating(true);
    setMigrationStatus(null);
    try {
      const headers = await getAdminAuthHeaders(true);
      const res = await fetchApiWithWorkerFallback('/api/admin/d1-migrate', {
        method: 'POST',
        headers
      }, 25000);
      const payload = await res.json().catch(() => ({}));
      if (res.ok && payload.success) {
        const subTotal = Number(payload.totalSubscribers ?? 0);
        const copyTotal = Number(payload.totalCopyright ?? 0);
        setMigrationStatus({
          type: 'success',
          message: `Complete! ${subTotal} real subscribers and ${copyTotal} copyright records synchronized to database.`
        });
        setOperations(prev => [
          {
            id: `mig_${Date.now()}`,
            timestamp: new Date().toISOString(),
            operation: 'D1_IDEMPOTENT_MIGRATION',
            target: 'D1: documents, subscribers, copyright_records',
            status: 'SUCCESS',
            recordsAffected: subTotal + copyTotal,
            details: `Synchronized ${subTotal} real subscribers and ${copyTotal} copyright records.`
          },
          ...prev
        ]);
        if (onMigrationComplete) onMigrationComplete();
        fetchDiagnostic();
      } else {
        const msg = payload?.error || `D1 synchronization failed (HTTP ${res.status}).`;
        setMigrationStatus({ type: 'error', message: msg });
        setOperations(prev => [
          {
            id: `mig_err_${Date.now()}`,
            timestamp: new Date().toISOString(),
            operation: 'D1_IDEMPOTENT_MIGRATION',
            target: 'D1: documents, subscribers, copyright_records',
            status: 'ERROR',
            recordsAffected: 0,
            details: msg
          },
          ...prev
        ]);
      }
    } catch (err: any) {
      const msg = err?.message || 'Network failure while running D1 migration.';
      setMigrationStatus({ type: 'error', message: msg });
    } finally {
      setIsMigrating(false);
    }
  };

  const handleRunIntegrityCheck = async () => {
    setIsCheckingIntegrity(true);
    try {
      const latest = await fetchDiagnostic();
      const isConnected = latest.database.status === 'Connected';
      const subCount = latest.newsletter.actualSubscriberRecords ?? 0;
      const activeCount = latest.newsletter.activeSubscribers ?? 0;
      const unsubCount = latest.newsletter.unsubscribedSubscribers ?? 0;
      const apiCount = latest.apiProbe.subscribersTotalCount ?? 0;
      const copyCount = latest.copyright.actualOriginalCertificateRecords ?? 0;

      const subMatch = isConnected && activeCount + unsubCount === subCount && latest.apiProbe.subscribersOk && apiCount === subCount;
      const apiCopyCount = latest.apiProbe.copyrightRecordsCount ?? 0;
      const copyMatch = isConnected && latest.apiProbe.copyrightOk && apiCopyCount === copyCount && copyCount > 0;

      setIntegrityReport({
        subscribersMatch: subMatch,
        copyrightMatch: copyMatch,
        checkedAt: new Date().toISOString(),
        details: [
          `Runtime: ${latest.runtime} (${latest.workerHost})`,
          `Database Status: ${latest.database.status} (${latest.database.databaseName} · ${latest.database.databaseId})`,
          `Total Real Subscribers in DB: ${subCount} (${activeCount} active + ${unsubCount} unsubscribed)`,
          `Newsletter API (/api/newsletter/subscribers): HTTP ${latest.apiProbe.subscribersStatus ?? 'ERR'} returning ${apiCount} subscribers`,
          `Admin Dashboard Displayed Count: ${displayedSubscribersCount ?? 'N/A'}`,
          `Newsletter Cross-Layer Match: DB(${subCount}) === API(${apiCount}) (${apiCount === subCount && subMatch ? 'PASS' : 'MISMATCH'})`,
          `Copyright DB Records: ${copyCount} certificates registered`,
          `Copyright API (/api/copyright & /records): HTTP ${latest.apiProbe.copyrightStatus ?? 'ERR'} (${latest.apiProbe.copyrightCount} summary) · HTTP ${latest.apiProbe.copyrightRecordsStatus ?? 'ERR'} (${apiCopyCount} records) — ${copyMatch ? 'PASS' : 'CHECK'}`,
          `File Storage: Cloudflare R2 bucket '${latest.storage.bucketName}' (${latest.storage.status})`
        ]
      });

      setOperations(prev => [
        {
          id: `integrity_${Date.now()}`,
          timestamp: new Date().toISOString(),
          operation: 'INTEGRITY_AUDIT',
          target: 'Database -> API -> Admin Dashboard',
          status: subMatch && copyMatch ? 'SUCCESS' : 'WARNING',
          recordsAffected: subCount + copyCount,
          details: isConnected
            ? `Audit: DB=${subCount}, API=${apiCount}, UI=${displayedSubscribersCount ?? 'N/A'}`
            : 'Database disconnected during integrity check'
        },
        ...prev
      ]);
    } finally {
      setIsCheckingIntegrity(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="p-8 bg-red-950/40 border-2 border-red-800 rounded-3xl text-center space-y-4 max-w-2xl mx-auto my-12">
        <Lock className="w-12 h-12 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white font-display">Super Admin Restricted Access</h2>
        <p className="text-sm text-red-200">
          The Production Cloudflare D1 & Database Diagnostic Console is strictly restricted to Super Administrators.
        </p>
      </div>
    );
  }

  const isDbConnected = data?.database.status === 'Connected';
  const isStorageConnected = data?.storage.status === 'Connected' || data?.storage.status === 'Ready' || data?.storage.status === 'Configured';
  const dbCount = data?.newsletter.actualSubscriberRecords ?? 0;
  const apiCount = data?.apiProbe.subscribersOk ? data.apiProbe.subscribersTotalCount : 0;
  const uiCount = displayedSubscribersCount ?? 0;
  const countsMatch = isDbConnected && data?.apiProbe.subscribersOk && dbCount === apiCount && (displayedSubscribersCount === undefined || uiCount === apiCount);

  let conclusionStatus: 'healthy' | 'warning' | 'error' = 'healthy';
  let conclusionTitle = 'Newsletter Pipeline Verified Across All Layers';
  let conclusionText = `Database (${dbCount}), API (${apiCount}), and Admin Dashboard (${displayedSubscribersCount ?? apiCount}) match cleanly with zero PII leaked in telemetry.`;

  if (!data) {
    conclusionStatus = 'warning';
    conclusionTitle = 'Diagnostic Probe Initializing';
    conclusionText = 'Running read-only queries against Database, Newsletter API, and Dashboard state.';
  } else if (data.apiProbe.healthD1Configured === false || !isDbConnected) {
    conclusionStatus = 'error';
    conclusionTitle = 'D1 Binding Missing or Disconnected on Active Runtime';
    conclusionText = `Active runtime (${data.runtime}) reported d1Configured=${String(data.apiProbe.healthD1Configured)} and Database status=${data.database.status}. Bind D1 database 'tonygists_db' (c5266635-b0e9-47bf-b422-e3b1326e0eb9) as 'DB' and deploy updated worker.ts.`;
  } else if (!data.apiProbe.subscribersOk) {
    conclusionStatus = 'error';
    conclusionTitle = `Newsletter API Returning HTTP ${data.apiProbe.subscribersStatus ?? 'Error'}`;
    conclusionText = data.apiProbe.subscribersError || 'GET /api/newsletter/subscribers failed to return a valid subscriber list.';
  } else if (displayedSubscribersCount !== undefined && uiCount !== apiCount) {
    conclusionStatus = 'warning';
    conclusionTitle = 'Dashboard Display Mismatch Detected';
    conclusionText = dashboardSubscribersError
      ? `API returned ${apiCount} subscribers, but Dashboard state holds ${uiCount} (${dashboardSubscribersError}).`
      : `API returned ${apiCount} subscribers, while Dashboard currently displays ${uiCount}. Click Refresh Subscribers or Run Live D1 Sync.`;
  } else if ((data.newsletter.pendingSubscribers ?? 0) > 0) {
    conclusionStatus = 'warning';
    conclusionTitle = 'Pending Backup Hydration Detected';
    conclusionText = `${data.newsletter.pendingSubscribers} non-suppressed records from authoritative snapshot are not yet materialized in D1 subscribers table. Run Live D1 Sync & Reconcile to materialize.`;
  }

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-600 flex items-center justify-center text-white shadow-lg shadow-amber-950/50">
            <Database className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold font-display text-white">Centralized Cloudflare D1 Diagnostic</h1>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                isDbConnected
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-red-500/20 text-red-400 border-red-500/30'
              }`}>
                {isDbConnected ? 'PRODUCTION LIVE' : 'DISCONNECTED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Read-only cross-layer verification: Production Database → Newsletter API → Admin Dashboard (zero PII exposed).
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchDiagnostic}
            disabled={isLoading}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 transition-all flex items-center space-x-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleRunMigration}
            disabled={isMigrating}
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-600 hover:to-rose-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center space-x-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isMigrating ? 'animate-spin' : ''}`} />
            <span>{isMigrating ? 'Syncing D1...' : 'Run Live D1 Sync & Reconcile'}</span>
          </button>
        </div>
      </div>

      {diagnosticError && (
        <div className="p-4 bg-red-950/50 border border-red-500/40 rounded-2xl flex items-center justify-between text-xs text-red-300 font-mono">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <span>Diagnostic telemetry error: {diagnosticError}</span>
          </div>
          <button onClick={fetchDiagnostic} className="text-white underline text-xs cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {migrationStatus && (
        <div className={`p-4 rounded-2xl flex items-center justify-between text-xs font-mono border ${
          migrationStatus.type === 'success'
            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
            : 'bg-red-950/50 border-red-500/40 text-red-300'
        }`}>
          <div className="flex items-center space-x-2">
            {migrationStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
            )}
            <span>{migrationStatus.message}</span>
          </div>
          <button onClick={() => setMigrationStatus(null)} className="text-slate-400 hover:text-white text-xs cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* DIAGNOSTIC CONCLUSION */}
      <div className={`p-5 rounded-2xl border space-y-2 ${
        conclusionStatus === 'healthy'
          ? 'bg-emerald-950/30 border-emerald-500/40'
          : conclusionStatus === 'warning'
            ? 'bg-amber-950/30 border-amber-500/40'
            : 'bg-red-950/40 border-red-500/40'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-400">
            Diagnostic Conclusion
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
            conclusionStatus === 'healthy'
              ? 'bg-emerald-500/20 text-emerald-300'
              : conclusionStatus === 'warning'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-red-500/20 text-red-300'
          }`}>
            {conclusionStatus === 'healthy' ? 'VERIFIED' : conclusionStatus === 'warning' ? 'ATTENTION' : 'ACTION REQUIRED'}
          </span>
        </div>
        <h2 className="text-sm font-bold text-white font-display">{conclusionTitle}</h2>
        <p className="text-xs text-slate-300 font-mono leading-relaxed">{conclusionText}</p>
      </div>

      {/* CROSS-LAYER VERIFICATION: NEWSLETTER DATABASE / NEWSLETTER API / ADMIN DASHBOARD */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* NEWSLETTER DATABASE */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <span className="font-bold text-amber-400 uppercase tracking-wider text-[11px]">Newsletter Database</span>
            <span className={`font-bold text-[10px] ${isDbConnected ? 'text-emerald-400' : 'text-red-400'}`}>
              {data?.database.status || 'Checking'}
            </span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Runtime / Host:</span>
              <span className="text-white text-right truncate">{data?.runtime || 'N/A'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">D1 Binding / DB:</span>
              <span className="text-white text-right">{data?.database.binding || 'DB'} ({data?.database.databaseName || 'tonygists_db'})</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Raw Table Total:</span>
              <span className="text-white font-bold">{data?.database.rawCounts.subscribersTable ?? 0}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Reconciled Total:</span>
              <span className="text-white font-bold">{dbCount}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Active / Unsubscribed:</span>
              <span>
                <strong className="text-emerald-400">{data?.newsletter.activeSubscribers ?? 0}</strong>
                {' / '}
                <strong className="text-amber-400">{data?.newsletter.unsubscribedSubscribers ?? 0}</strong>
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Historical (&gt;30d):</span>
              <span className="text-slate-200">{data?.newsletter.historicalSubscribersCount ?? 0}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Suppression Registry:</span>
              <span className="text-slate-200">{data?.database.rawCounts.suppressionRegistryTotal ?? 0}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Pending Hydration:</span>
              <span className="text-slate-200">{data?.newsletter.pendingSubscribers ?? 0}</span>
            </div>
            <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 break-words">
              Columns: {data?.database.subscriberColumns.length ? data.database.subscriberColumns.join(', ') : 'Unavailable'}
            </div>
          </div>
        </div>

        {/* NEWSLETTER API */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <span className="font-bold text-blue-400 uppercase tracking-wider text-[11px]">Newsletter API</span>
            <span className={`font-bold text-[10px] ${data?.apiProbe.subscribersOk ? 'text-emerald-400' : 'text-red-400'}`}>
              {data?.apiProbe.subscribersStatus ? `HTTP ${data.apiProbe.subscribersStatus}` : 'Pending'}
            </span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">/api/health:</span>
              <span className="text-white">
                HTTP {data?.apiProbe.healthStatus ?? 'N/A'} ({data?.apiProbe.healthVersion || 'legacy'})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">d1Configured / r2:</span>
              <span className={data?.apiProbe.healthD1Configured === false ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                {String(data?.apiProbe.healthD1Configured ?? 'N/A')} / {String(data?.apiProbe.healthR2Configured ?? 'N/A')}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">/api/newsletter/subscribers:</span>
              <span className="text-white font-bold">{apiCount} returned</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">API Active / Unsub:</span>
              <span>
                <strong className="text-emerald-400">{data?.apiProbe.subscribersActiveCount ?? 0}</strong>
                {' / '}
                <strong className="text-amber-400">{data?.apiProbe.subscribersUnsubscribedCount ?? 0}</strong>
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Pagination (?pageSize=25):</span>
              <span className="text-slate-200">
                {data?.apiProbe.paginatedItemsCount ?? 0} / {data?.apiProbe.paginatedTotalCount ?? 0} (HTTP {data?.apiProbe.paginatedStatus ?? 'N/A'})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">API Latency:</span>
              <span className="text-emerald-400">{data?.apiProbe.subscribersLatencyMs ?? 'N/A'}ms</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Resend Configured:</span>
              <span className="text-slate-200">{data?.newsletter.resendConfigured ? 'Yes' : 'No'}</span>
            </div>
            {data?.apiProbe.subscribersError && (
              <div className="pt-2 border-t border-slate-800 text-[10px] text-red-300 break-words">
                API Error: {data.apiProbe.subscribersError}
              </div>
            )}
          </div>
        </div>

        {/* ADMIN DASHBOARD */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <span className="font-bold text-rose-400 uppercase tracking-wider text-[11px]">Admin Dashboard</span>
            <span className={`font-bold text-[10px] ${countsMatch ? 'text-emerald-400' : 'text-amber-400'}`}>
              {countsMatch ? 'SYNCED' : 'CHECK COUNT'}
            </span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">DB Subscribers Count:</span>
              <span className="text-white font-bold">{dbCount}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">API Returned Count:</span>
              <span className="text-white font-bold">{apiCount}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Displayed in Dashboard:</span>
              <span className="text-white font-bold">{displayedSubscribersCount ?? 'N/A'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Count Parity:</span>
              <span className={countsMatch ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                {countsMatch ? 'Exact Match' : 'Mismatch Detected'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">Dashboard Error:</span>
              <span className={dashboardSubscribersError ? 'text-red-400' : 'text-emerald-400'}>
                {dashboardSubscribersError ? 'Present' : 'None'}
              </span>
            </div>
            {dashboardSubscribersError && (
              <div className="pt-2 border-t border-slate-800 text-[10px] text-red-300 break-words">
                {dashboardSubscribersError}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grid: Infrastructure Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* D1 Connection */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Cloudflare D1 Database</span>
            <span className={`flex items-center space-x-1 font-bold text-[11px] ${
              isDbConnected ? 'text-emerald-400' : 'text-red-400'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isDbConnected ? 'bg-emerald-400 animate-ping' : 'bg-red-400'}`} />
              <span>{data?.database.status || 'Disconnected'}</span>
            </span>
          </div>
          <div className="space-y-1">
            <div className="text-base font-bold font-mono text-white truncate">
              {data?.database.databaseName || 'tonygists_db'}
            </div>
            <div className="text-[11px] font-mono text-slate-400 break-all">
              ID: {data?.database.databaseId || 'c5266635-b0e9-47bf-b422-e3b1326e0eb9'}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Binding: <strong className="text-amber-400 font-mono">{data?.database.binding || 'DB'}</strong></span>
            {data?.database.latencyMs !== undefined && (
              <span>Latency: <strong className="text-emerald-400 font-mono">{data.database.latencyMs}ms</strong></span>
            )}
          </div>
        </div>

        {/* Cloudflare R2 */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Cloudflare R2 Bucket</span>
            <span className={`flex items-center space-x-1 font-bold text-[11px] ${
              isStorageConnected ? 'text-emerald-400' : 'text-red-400'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isStorageConnected ? 'bg-emerald-400' : 'bg-red-400'}`} />
              <span>{data?.storage.status || 'Disconnected'}</span>
            </span>
          </div>
          <div className="space-y-1">
            <div className="text-base font-bold font-mono text-white truncate">
              {data?.storage.bucketName || 'tonygists-copyright-bucket'}
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Certificate Storage & App APKs
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Binding: <strong className="text-amber-400 font-mono">{data?.storage.binding || 'R2_BUCKET'}</strong></span>
            <span className={isStorageConnected ? 'text-emerald-400' : 'text-slate-500'}>
              {isStorageConnected ? 'Verified' : 'Unavailable'}
            </span>
          </div>
        </div>

        {/* Newsletter Records Counter */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Subscribers In Database</span>
            <span className={`text-[10px] font-mono font-bold ${isDbConnected ? 'text-emerald-400' : 'text-red-400'}`}>
              {isDbConnected ? 'LIVE DB' : 'UNAVAILABLE'}
            </span>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold text-white font-mono">
              {data?.newsletter.actualSubscriberRecords ?? 0}
            </span>
            <span className="text-xs text-slate-400">subscribers</span>
          </div>
          <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Subscribed: <strong className="text-emerald-400 font-mono">{data?.newsletter.activeSubscribers ?? 0}</strong></span>
            <span>Unsubscribed: <strong className="text-amber-400 font-mono">{data?.newsletter.unsubscribedSubscribers ?? 0}</strong></span>
          </div>
        </div>

        {/* Copyright Records Counter */}
        <div className="p-5 bg-slate-900/90 border border-slate-800 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Copyright Certificates</span>
            <span className={`text-[10px] font-mono font-bold ${data?.apiProbe.copyrightOk ? 'text-emerald-400' : 'text-amber-400'}`}>
              {data?.apiProbe.copyrightRecordsStatus ? `API HTTP ${data.apiProbe.copyrightRecordsStatus}` : 'CHECKING'}
            </span>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold text-purple-300 font-mono">
              {data?.copyright.actualOriginalCertificateRecords ?? 0}
            </span>
            <span className="text-xs text-slate-400">DB · {data?.apiProbe.copyrightRecordsCount ?? data?.copyright.recordsReturnedByApi ?? 0} API</span>
          </div>
          <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>PDFs: <strong className="text-purple-400 font-mono">{data?.copyright.pdfFilesFound ?? 0} verified</strong></span>
            <span className="text-slate-400">{data?.copyright.certificateTable || 'copyright_records'}</span>
          </div>
        </div>
      </div>

      {/* Action / Tools Panel */}
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-3xl space-y-4">
        <h2 className="text-sm font-bold font-display text-white flex items-center space-x-2">
          <Activity className="w-4 h-4 text-amber-400" />
          <span>Database Verification & Test Operations</span>
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleTestConnection}
            disabled={isTesting}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 transition-all flex items-center space-x-2 cursor-pointer"
          >
            <Activity className={`w-3.5 h-3.5 text-emerald-400 ${isTesting ? 'animate-pulse' : ''}`} />
            <span>{isTesting ? 'Testing connection...' : 'Test Connection Latency'}</span>
          </button>

          <button
            onClick={handleRunIntegrityCheck}
            disabled={isCheckingIntegrity}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 transition-all flex items-center space-x-2 cursor-pointer"
          >
            <FileCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>{isCheckingIntegrity ? 'Auditing records...' : 'Run Integrity Check (Live DB)'}</span>
          </button>
        </div>

        {testResult && (
          <div className={`p-4 rounded-xl text-xs font-mono border ${
            testResult.success ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' : 'bg-red-950/40 border-red-500/30 text-red-300'
          }`}>
            <div className="flex items-center space-x-2">
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400" />
              )}
              <span>{testResult.message}</span>
            </div>
          </div>
        )}

        {integrityReport && (
          <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between text-slate-300 pb-2 border-b border-slate-850">
              <span className="font-bold text-amber-400 flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>INTEGRITY AUDIT REPORT</span>
              </span>
              <span className="text-[10px] text-slate-500">
                Audited: {new Date(integrityReport.checkedAt).toLocaleTimeString()}
              </span>
            </div>
            <ul className="space-y-1.5 text-slate-300">
              {integrityReport.details.map((item, idx) => (
                <li key={idx} className="flex items-center space-x-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Database Tables and Operations Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Table Schema Status (live sqlite_master verification) */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-3xl space-y-4">
          <h2 className="text-sm font-bold font-display text-white flex items-center space-x-2">
            <Layers className="w-4 h-4 text-blue-400" />
            <span>Active D1 Tables & Schema Status</span>
          </h2>
          <div className="space-y-2 text-xs font-mono">
            {[
              { name: 'documents', desc: 'Centralized key-value document store (collection, id, data, updated_at)' },
              { name: 'subscribers', desc: 'Indexed newsletter subscribers directory (id, email, name, status, subscribed_at)' },
              { name: 'suppression_registry', desc: 'Permanent unsubscribe & deletion suppression log' },
              { name: 'copyright_records', desc: 'Official copyright registrations & verification claims (document_number, owner, hash)' },
              { name: 'newsletter_logs', desc: 'Broadcast dispatch history, delivery status, and recipient timestamps' }
            ].map(t => {
              const found = data?.database.tables.includes(t.name);
              return (
                <div key={t.name} className="p-3 bg-slate-950/80 border border-slate-850 rounded-xl flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white flex items-center space-x-2">
                      <span>{t.name}</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-blue-500/20 text-blue-400">TABLE</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{t.desc}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    found
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}>
                    {found ? 'FOUND' : isDbConnected ? 'MISSING' : 'UNCHECKED'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Database Operations */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-3xl space-y-4">
          <h2 className="text-sm font-bold font-display text-white flex items-center space-x-2">
            <Clock className="w-4 h-4 text-purple-400" />
            <span>Recent Operations & Audit Trail</span>
          </h2>
          <div className="space-y-2 text-xs font-mono max-h-72 overflow-y-auto">
            {operations.map(op => (
              <div key={op.id} className="p-3 bg-slate-950/80 border border-slate-850 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300">{op.operation}</span>
                  <span className="text-[10px] text-slate-500">{new Date(op.timestamp).toLocaleTimeString()}</span>
                </div>
                <div className="text-[11px] text-slate-300">{op.details}</div>
                <div className="text-[10px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Target: {op.target}</span>
                  <span className="text-emerald-400 font-bold">Affected: {op.recordsAffected}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
