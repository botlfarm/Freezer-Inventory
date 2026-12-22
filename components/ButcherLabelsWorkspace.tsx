import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  Download,
  History,
  MinusCircle,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Settings,
  SlidersHorizontal,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import {
  Action,
  InventoryState,
  LabelTransactionType,
  LabelWasteMode,
} from '../types';
import {
  backCalculateProcessorWastage,
  computeLabelStockSummaries,
  findProcessorConfig,
  formatLabelCount,
  formatRollEquivalent,
  getBalanceQuantity,
  getLocationDisplayName,
  getProcessorLocations,
  isHomeLocationId,
  LABEL_TX_TYPE_META,
  ONSITE_USAGE_REASON_PRESETS,
  resolveHomeLocationId,
  StockHealthStatus,
} from '../utils/labelInventory';

interface ButcherLabelsWorkspaceProps {
  state: InventoryState;
  dispatch: React.Dispatch<Action>;
  onOpenLabelSettings?: () => void;
}

type WorkspaceMode = 'overview' | 'audit';
type ModalKind =
  | null
  | { type: 'receive'; labelTypeId?: string }
  | { type: 'transfer'; labelTypeId?: string; fromLocationId?: string; toLocationId?: string }
  | {
      type: 'adjust';
      labelTypeId?: string;
      locationId?: string;
      mode?: 'onsite_usage' | 'manual_adjustment';
    }
  | { type: 'reconcile'; labelTypeId: string; locationId: string };

const STATUS_META: Record<StockHealthStatus, { label: string; className: string }> = {
  healthy: { label: 'Healthy', className: 'text-emerald-400' },
  low: { label: 'Low Stock', className: 'text-amber-400' },
  out: { label: 'Out of Stock', className: 'text-rose-400' },
};

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const ButcherLabelsWorkspace: React.FC<ButcherLabelsWorkspaceProps> = ({
  state,
  dispatch,
  onOpenLabelSettings,
}) => {
  const [mode, setMode] = useState<WorkspaceMode>('overview');
  const [modal, setModal] = useState<ModalKind>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const activeLabelTypes = useMemo(
    () => (state.labelTypes || []).filter((lt) => !lt.isArchived),
    [state.labelTypes],
  );
  const allLabelTypesById = useMemo(() => {
    const map = new Map<string, (typeof state.labelTypes)[number]>();
    for (const lt of state.labelTypes || []) map.set(lt.id, lt);
    return map;
  }, [state.labelTypes]);
  const ordersById = useMemo(() => {
    const map = new Map<string, (typeof state.butcherOrders)[number]>();
    for (const o of state.butcherOrders || []) map.set(o.id, o);
    return map;
  }, [state.butcherOrders]);

  const homeLocationId = useMemo(
    () => resolveHomeLocationId(state.locations),
    [state.locations],
  );
  const processorLocations = useMemo(
    () => getProcessorLocations(state.locations),
    [state.locations],
  );
  const allLocationOptions = useMemo(() => {
    const opts: Array<{ id: string; name: string; isHome: boolean }> = [
      {
        id: homeLocationId,
        name: getLocationDisplayName(homeLocationId, state.locations),
        isHome: true,
      },
    ];
    for (const loc of processorLocations) {
      if (loc.id !== homeLocationId) {
        opts.push({ id: loc.id, name: loc.name, isHome: false });
      }
    }
    return opts;
  }, [homeLocationId, processorLocations, state.locations]);

  const summaries = useMemo(() => computeLabelStockSummaries(state), [state]);

  // KPIs
  const kpis = useMemo(() => {
    let totalGlobal = 0;
    let totalHome = 0;
    let totalProcessors = 0;
    let alertCount = 0;
    for (const s of summaries) {
      totalGlobal += s.globalQuantity;
      totalHome += s.homeQuantity;
      totalProcessors += s.processorsQuantity;
      if (
        s.labelType.globalLowStockThreshold &&
        s.globalQuantity <= s.labelType.globalLowStockThreshold
      ) {
        alertCount += 1;
      }
      if (
        s.labelType.homeLowStockThreshold &&
        s.homeQuantity <= s.labelType.homeLowStockThreshold
      ) {
        alertCount += 1;
      }
      alertCount += s.lowLocationsCount;
    }
    return { totalGlobal, totalHome, totalProcessors, alertCount };
  }, [summaries]);

  // ============================================================================
  // OVERVIEW FILTERS
  // ============================================================================
  const [overviewSearch, setOverviewSearch] = useState('');
  const [overviewLabelFilter, setOverviewLabelFilter] = useState('all');
  const [overviewLocationFilter, setOverviewLocationFilter] = useState('all');
  const [overviewStatusFilter, setOverviewStatusFilter] = useState<'all' | 'low' | 'out'>('all');

  const filteredSummaries = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    return summaries.filter((s) => {
      if (overviewLabelFilter !== 'all' && s.labelType.id !== overviewLabelFilter) return false;
      if (q) {
        const matchesName =
          s.labelType.name.toLowerCase().includes(q) ||
          (s.labelType.supplier || '').toLowerCase().includes(q) ||
          (s.labelType.sku || '').toLowerCase().includes(q) ||
          s.locations.some((l) => l.locationName.toLowerCase().includes(q));
        if (!matchesName) return false;
      }
      if (overviewLocationFilter !== 'all') {
        const hasLoc = s.locations.some((l) => l.locationId === overviewLocationFilter);
        if (!hasLoc) return false;
      }
      if (overviewStatusFilter === 'low') {
        const hasLow =
          s.globalStatus === 'low' ||
          s.homeStatus === 'low' ||
          s.locations.some((l) => l.status === 'low');
        if (!hasLow) return false;
      } else if (overviewStatusFilter === 'out') {
        const hasOut =
          s.globalStatus === 'out' ||
          s.homeStatus === 'out' ||
          s.locations.some((l) => l.status === 'out');
        if (!hasOut) return false;
      }
      return true;
    });
  }, [
    summaries,
    overviewSearch,
    overviewLabelFilter,
    overviewLocationFilter,
    overviewStatusFilter,
  ]);

  // ============================================================================
  // AUDIT LEDGER FILTERS
  // ============================================================================
  const [auditLocationId, setAuditLocationId] = useState('all');
  const [auditLabelTypeId, setAuditLabelTypeId] = useState('all');
  const [auditEventType, setAuditEventType] = useState<'all' | LabelTransactionType>('all');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  const openAuditFor = (labelTypeId?: string, locationId?: string) => {
    setAuditLabelTypeId(labelTypeId || 'all');
    setAuditLocationId(locationId || 'all');
    setAuditEventType('all');
    setAuditDateFrom('');
    setAuditDateTo('');
    setAuditSearch('');
    setMode('audit');
  };

  const resetAuditFilters = () => {
    setAuditLocationId('all');
    setAuditLabelTypeId('all');
    setAuditEventType('all');
    setAuditDateFrom('');
    setAuditDateTo('');
    setAuditSearch('');
  };

  const hasActiveAuditFilters =
    auditLocationId !== 'all' ||
    auditLabelTypeId !== 'all' ||
    auditEventType !== 'all' ||
    auditDateFrom !== '' ||
    auditDateTo !== '' ||
    auditSearch.trim() !== '';

  const filteredTransactions = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const fromMs = auditDateFrom ? new Date(`${auditDateFrom}T00:00:00`).getTime() : null;
    const toMs = auditDateTo ? new Date(`${auditDateTo}T23:59:59.999`).getTime() : null;

    return (state.labelTransactions || [])
      .filter((tx) => {
        if (auditLocationId !== 'all' && tx.locationId !== auditLocationId) return false;
        if (auditLabelTypeId !== 'all' && tx.labelTypeId !== auditLabelTypeId) return false;
        if (auditEventType !== 'all' && tx.type !== auditEventType) return false;
        if (fromMs !== null || toMs !== null) {
          const txMs = new Date(tx.createdAt || 0).getTime();
          if (fromMs !== null && txMs < fromMs) return false;
          if (toMs !== null && txMs > toMs) return false;
        }
        if (q) {
          const labelName = allLabelTypesById.get(tx.labelTypeId)?.name || '';
          const locName = getLocationDisplayName(tx.locationId, state.locations);
          const orderNum = tx.orderId
            ? ordersById.get(tx.orderId)?.orderNumber || tx.orderId
            : '';
          const haystack = [
            labelName,
            locName,
            tx.notes || '',
            tx.createdBy || '',
            orderNum,
            LABEL_TX_TYPE_META[tx.type]?.label || tx.type,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
      );
  }, [
    state.labelTransactions,
    state.locations,
    allLabelTypesById,
    ordersById,
    auditLocationId,
    auditLabelTypeId,
    auditEventType,
    auditDateFrom,
    auditDateTo,
    auditSearch,
  ]);

  const auditSummary = useMemo(() => {
    let added = 0;
    let butcherUsed = 0;
    let onsiteAndAdj = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'order_consumption') {
        butcherUsed += Math.abs(tx.quantityDelta);
      } else if (tx.type === 'onsite_usage' || tx.type === 'manual_adjustment') {
        onsiteAndAdj += tx.quantityDelta;
      } else if (tx.quantityDelta > 0) {
        added += tx.quantityDelta;
      }
    }
    const scopedCurrentBalance =
      auditLabelTypeId !== 'all' && auditLocationId !== 'all'
        ? getBalanceQuantity(state.labelBalances, auditLabelTypeId, auditLocationId)
        : null;
    return {
      count: filteredTransactions.length,
      added,
      butcherUsed,
      onsiteAndAdj,
      scopedCurrentBalance,
    };
  }, [filteredTransactions, auditLabelTypeId, auditLocationId, state.labelBalances]);

  // ============================================================================
  // MODAL FORM STATES
  // ============================================================================
  const [mLabelId, setMLabelId] = useState('');
  const [mFromLocId, setMFromLocId] = useState('');
  const [mToLocId, setMToLocId] = useState('');
  const [mLocId, setMLocId] = useState('');
  const [mUnit, setMUnit] = useState<'rolls' | 'labels'>('rolls');
  const [mAmount, setMAmount] = useState('');
  const [mAdjustMode, setMAdjustMode] = useState<'onsite_usage' | 'manual_adjustment'>('onsite_usage');
  const [mAdjustDirection, setMAdjustDirection] = useState<'deduct' | 'add'>('deduct');
  const [mNotes, setMNotes] = useState('');

  // Reconcile modal specific state
  const [rPhysicalUnit, setRPhysicalUnit] = useState<'labels' | 'rolls'>('labels');
  const [rPhysicalInput, setRPhysicalInput] = useState('0');
  const [rApplyWaste, setRApplyWaste] = useState(false);
  const [rWasteMode, setRWasteMode] = useState<LabelWasteMode>('percentage');
  const [rNotes, setRNotes] = useState('');

  const openReceiveModal = (labelTypeId?: string) => {
    setMLabelId(labelTypeId || activeLabelTypes[0]?.id || '');
    setMUnit('rolls');
    setMAmount('1');
    setMNotes('');
    setModal({ type: 'receive', labelTypeId });
  };

  const openTransferModal = (
    labelTypeId?: string,
    fromLocationId?: string,
    toLocationId?: string,
  ) => {
    setMLabelId(labelTypeId || activeLabelTypes[0]?.id || '');
    setMFromLocId(fromLocationId || homeLocationId);
    setMToLocId(
      toLocationId ||
        (fromLocationId && fromLocationId !== homeLocationId
          ? homeLocationId
          : processorLocations[0]?.id || ''),
    );
    setMUnit('rolls');
    setMAmount('1');
    setMNotes('');
    setModal({ type: 'transfer', labelTypeId, fromLocationId, toLocationId });
  };

  const openAdjustModal = (
    labelTypeId?: string,
    locationId?: string,
    adjMode: 'onsite_usage' | 'manual_adjustment' = 'onsite_usage',
  ) => {
    setMLabelId(labelTypeId || activeLabelTypes[0]?.id || '');
    setMLocId(locationId || homeLocationId);
    setMAdjustMode(adjMode);
    setMAdjustDirection('deduct');
    setMUnit('labels');
    setMAmount('');
    setMNotes('');
    setModal({ type: 'adjust', labelTypeId, locationId, mode: adjMode });
  };

  const openReconcileModal = (labelTypeId: string, locationId: string) => {
    const existingCfg = findProcessorConfig(state.labelProcessorConfigs, labelTypeId, locationId);
    setRPhysicalUnit('labels');
    setRPhysicalInput('0');
    setRApplyWaste(false);
    setRWasteMode(existingCfg?.wasteMode || 'percentage');
    setRNotes('');
    setModal({ type: 'reconcile', labelTypeId, locationId });
  };

  const selectedModalLabel = allLabelTypesById.get(
    modal?.type === 'reconcile' ? modal.labelTypeId : mLabelId,
  );
  const modalRollSize = Math.max(1, selectedModalLabel?.rollSize || 1000);

  const computedModalLabels = useMemo(() => {
    const raw = Number(mAmount);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return mUnit === 'rolls' ? Math.round(raw * modalRollSize) : Math.round(raw);
  }, [mAmount, mUnit, modalRollSize]);

  // Live wastage back-calculation preview for Reconcile modal
  const reconcilePhysicalLabels = useMemo(() => {
    const raw = Number(rPhysicalInput);
    if (!Number.isFinite(raw) || raw < 0) return 0;
    return rPhysicalUnit === 'rolls' ? Math.round(raw * modalRollSize) : Math.round(raw);
  }, [rPhysicalInput, rPhysicalUnit, modalRollSize]);

  const reconcileCalc = useMemo(() => {
    if (modal?.type !== 'reconcile') return null;
    const currentBook = getBalanceQuantity(
      state.labelBalances,
      modal.labelTypeId,
      modal.locationId,
    );
    return backCalculateProcessorWastage({
      labelTypeId: modal.labelTypeId,
      locationId: modal.locationId,
      physicalCount: reconcilePhysicalLabels,
      transactions: state.labelTransactions || [],
      currentBookBalance: currentBook,
    });
  }, [modal, state.labelBalances, state.labelTransactions, reconcilePhysicalLabels]);

  const handleSubmitReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mLabelId || computedModalLabels <= 0) return;
    dispatch({
      type: 'RECEIVE_LABEL_STOCK',
      payload: {
        labelTypeId: mLabelId,
        quantityLabels: mUnit === 'labels' ? computedModalLabels : undefined,
        rolls: mUnit === 'rolls' ? Number(mAmount) : undefined,
        notes: mNotes.trim() || undefined,
      },
    });
    setModal(null);
    showToast(`Received ${formatLabelCount(computedModalLabels)} labels into Home Base.`);
  };

  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mLabelId || !mFromLocId || !mToLocId || mFromLocId === mToLocId || computedModalLabels <= 0)
      return;
    dispatch({
      type: 'TRANSFER_LABEL_STOCK',
      payload: {
        labelTypeId: mLabelId,
        fromLocationId: mFromLocId,
        toLocationId: mToLocId,
        quantityLabels: mUnit === 'labels' ? computedModalLabels : undefined,
        rolls: mUnit === 'rolls' ? Number(mAmount) : undefined,
        notes: mNotes.trim() || undefined,
      },
    });
    setModal(null);
    showToast(
      `Transferred ${formatLabelCount(computedModalLabels)} labels to ${getLocationDisplayName(mToLocId, state.locations)}.`,
    );
  };

  const handleSubmitAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mLabelId || !mLocId || computedModalLabels <= 0) return;
    const signedDelta =
      mAdjustMode === 'onsite_usage'
        ? -computedModalLabels
        : mAdjustDirection === 'deduct'
          ? -computedModalLabels
          : computedModalLabels;
    dispatch({
      type: 'ADJUST_LABEL_STOCK',
      payload: {
        labelTypeId: mLabelId,
        locationId: mLocId,
        mode: mAdjustMode,
        quantityDelta: signedDelta,
        notes: mNotes.trim() || undefined,
      },
    });
    setModal(null);
    showToast(
      mAdjustMode === 'onsite_usage'
        ? `Logged ${formatLabelCount(computedModalLabels)} labels of on-site usage.`
        : `Adjusted stock by ${signedDelta > 0 ? '+' : ''}${formatLabelCount(signedDelta)} labels.`,
    );
  };

  const handleSubmitReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (modal?.type !== 'reconcile') return;
    const isProcessor = !isHomeLocationId(modal.locationId, state.locations);
    const suggestedVal =
      rWasteMode === 'percentage'
        ? reconcileCalc?.suggestedPercentage
        : reconcileCalc?.suggestedFixedPerOrder;

    dispatch({
      type: 'RECONCILE_LABEL_STOCK',
      payload: {
        labelTypeId: modal.labelTypeId,
        locationId: modal.locationId,
        physicalCountLabels: reconcilePhysicalLabels,
        notes: rNotes.trim() || undefined,
        applyRecalculatedWaste:
          Boolean(isProcessor && rApplyWaste && reconcileCalc?.hasEnoughOrderData && suggestedVal !== null && suggestedVal !== undefined),
        wasteModeToApply: rWasteMode,
        wasteValueToApply: suggestedVal ?? undefined,
      },
    });
    setModal(null);
    showToast(
      `Reconciled stock to ${formatLabelCount(reconcilePhysicalLabels)} labels${
        rApplyWaste && isProcessor && reconcileCalc?.hasEnoughOrderData
          ? ' and updated processor wastage rate.'
          : '.'
      }`,
    );
  };

  // ============================================================================
  // RENDER
  // ============================================================================
  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Toolbar: Mode Switcher + Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center rounded-lg bg-cool-gray-850 border border-cool-gray-700 p-0.5">
            <button
              type="button"
              onClick={() => setMode('overview')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'overview'
                  ? 'bg-cyan-600 text-white'
                  : 'text-cool-gray-300 hover:text-white'
              }`}
            >
              <TagIcon className="w-3.5 h-3.5" />
              Stock Overview
            </button>
            <button
              type="button"
              onClick={() => setMode('audit')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                mode === 'audit'
                  ? 'bg-cyan-600 text-white'
                  : 'text-cool-gray-300 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Audit Ledger
              <span className="font-mono tabular-nums opacity-80">
                ({(state.labelTransactions || []).length})
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={activeLabelTypes.length === 0}
            onClick={() => openReceiveModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Receive Rolls
          </button>
          <button
            type="button"
            disabled={activeLabelTypes.length === 0}
            onClick={() => openAdjustModal(undefined, homeLocationId, 'onsite_usage')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 disabled:opacity-45 text-cool-gray-100 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <MinusCircle className="w-3.5 h-3.5 text-amber-400" />
            Log On-Site Usage
          </button>
          <button
            type="button"
            disabled={activeLabelTypes.length === 0 || processorLocations.length === 0}
            onClick={() => openTransferModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 disabled:opacity-45 text-cool-gray-100 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-400" />
            Transfer Rolls
          </button>
          {onOpenLabelSettings && (
            <button
              type="button"
              onClick={onOpenLabelSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cool-gray-850 hover:bg-cool-gray-800 border border-cool-gray-700 text-cool-gray-300 hover:text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              Label Settings
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-emerald-300 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Metric Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-cool-gray-400 font-medium">
            Total Global Labels
          </div>
          <div className="mt-1 text-xl font-bold text-white font-mono tabular-nums">
            {formatLabelCount(kpis.totalGlobal)}
          </div>
          <div className="text-[11px] text-cool-gray-400 mt-0.5">
            {activeLabelTypes.length} active label {activeLabelTypes.length === 1 ? 'type' : 'types'}
          </div>
        </div>

        <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-cool-gray-400 font-medium">
            Home Base Reserve
          </div>
          <div className="mt-1 text-xl font-bold text-cyan-300 font-mono tabular-nums">
            {formatLabelCount(kpis.totalHome)}
          </div>
          <div className="text-[11px] text-cool-gray-400 mt-0.5 truncate">
            {getLocationDisplayName(homeLocationId, state.locations)}
          </div>
        </div>

        <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-cool-gray-400 font-medium">
            On-Site at Processors
          </div>
          <div className="mt-1 text-xl font-bold text-white font-mono tabular-nums">
            {formatLabelCount(kpis.totalProcessors)}
          </div>
          <div className="text-[11px] text-cool-gray-400 mt-0.5">
            Across {processorLocations.length} processor {processorLocations.length === 1 ? 'location' : 'locations'}
          </div>
        </div>

        <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5">
          <div className="text-[11px] uppercase tracking-wider text-cool-gray-400 font-medium">
            Active Low-Stock Alerts
          </div>
          <div
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              kpis.alertCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {kpis.alertCount}
          </div>
          <div className="text-[11px] text-cool-gray-400 mt-0.5">
            {kpis.alertCount > 0 ? 'Threshold breaches needing attention' : 'All configured thresholds healthy'}
          </div>
        </div>
      </div>

      {/* Empty Setup State */}
      {activeLabelTypes.length === 0 ? (
        <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-8 text-center space-y-3">
          <TagIcon className="w-8 h-8 text-cyan-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">No Pre-Printed Labels Configured Yet</h3>
            <p className="text-xs text-cool-gray-400 max-w-md mx-auto">
              Define your label rolls, butcher and species defaults, processor wastage rates, and low-stock thresholds in Label Settings to start tracking stock at Home Base and your processors.
            </p>
          </div>
          {onOpenLabelSettings && (
            <button
              type="button"
              onClick={onOpenLabelSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
            >
              <Settings className="w-3.5 h-3.5" />
              Open Label Settings
            </button>
          )}
        </div>
      ) : mode === 'overview' ? (
        /* =================================================================== */
        /* MODE A: STOCK OVERVIEW                                              */
        /* =================================================================== */
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-cool-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={overviewSearch}
                onChange={(e) => setOverviewSearch(e.target.value)}
                placeholder="Search label name, supplier, SKU, or location..."
                className="w-full pl-8 pr-3 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <select
              value={overviewLabelFilter}
              onChange={(e) => setOverviewLabelFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Labels</option>
              {activeLabelTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name}
                </option>
              ))}
            </select>

            <select
              value={overviewLocationFilter}
              onChange={(e) => setOverviewLocationFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Locations</option>
              {allLocationOptions.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>

            <select
              value={overviewStatusFilter}
              onChange={(e) => setOverviewStatusFilter(e.target.value as 'all' | 'low' | 'out')}
              className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="all">All Statuses</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>
          </div>

          {/* Label Cards */}
          {filteredSummaries.length === 0 ? (
            <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-6 text-center text-xs text-cool-gray-400">
              No labels match the current filters.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSummaries.map((summary) => {
                const { labelType } = summary;
                const visibleLocations = summary.locations.filter((loc) => {
                  if (overviewLocationFilter !== 'all' && loc.locationId !== overviewLocationFilter) {
                    return false;
                  }
                  if (overviewStatusFilter === 'low' && loc.status !== 'low') return false;
                  if (overviewStatusFilter === 'out' && loc.status !== 'out') return false;
                  return true;
                });

                return (
                  <div
                    key={labelType.id}
                    className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl overflow-hidden"
                  >
                    {/* Card Header */}
                    <div className="px-4 py-3.5 border-b border-cool-gray-800 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-cool-gray-850/60">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: labelType.color || '#06b6d4' }}
                          />
                          <h4 className="text-sm font-bold text-white">{labelType.name}</h4>
                          <span className="text-xs text-cool-gray-400 font-mono tabular-nums">
                            · {formatLabelCount(labelType.rollSize)} / roll
                          </span>
                          {labelType.supplier && (
                            <span className="text-xs text-cool-gray-400">· {labelType.supplier}</span>
                          )}
                          {labelType.sku && (
                            <span className="text-xs text-cool-gray-500 font-mono">
                              · {labelType.sku}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="text-cool-gray-300">
                            Global:{' '}
                            <strong className="text-white font-mono tabular-nums">
                              {formatLabelCount(summary.globalQuantity)}
                            </strong>{' '}
                            <span className="text-cool-gray-400 font-mono tabular-nums">
                              ({formatRollEquivalent(summary.globalQuantity, labelType.rollSize)})
                            </span>
                          </span>
                          <span className="text-cool-gray-600">·</span>
                          <span className={`font-semibold ${STATUS_META[summary.globalStatus].className}`}>
                            {STATUS_META[summary.globalStatus].label}
                          </span>
                          {labelType.globalLowStockThreshold && (
                            <span className="text-cool-gray-500 font-mono tabular-nums">
                              (min {formatLabelCount(labelType.globalLowStockThreshold)})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openReceiveModal(labelType.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 text-xs text-white font-medium whitespace-nowrap"
                        >
                          + Receive
                        </button>
                        <button
                          type="button"
                          disabled={processorLocations.length === 0}
                          onClick={() => openTransferModal(labelType.id, homeLocationId)}
                          className="px-2.5 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 disabled:opacity-45 text-xs text-cyan-300 font-medium whitespace-nowrap"
                        >
                          Transfer
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuditFor(labelType.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-cool-gray-850 hover:bg-cool-gray-800 border border-cool-gray-700 text-xs text-cool-gray-300 hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <History className="w-3.5 h-3.5" />
                          Audit
                        </button>
                      </div>
                    </div>

                    {/* Location Breakdown Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-cool-gray-800 text-[11px] uppercase tracking-wider text-cool-gray-400">
                          <tr>
                            <th className="py-2.5 px-4">Location</th>
                            <th className="py-2.5 px-3 text-right">Labels</th>
                            <th className="py-2.5 px-3 text-right">Rolls</th>
                            <th className="py-2.5 px-3">Wastage Rule</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-cool-gray-800/80">
                          {visibleLocations.map((loc) => (
                            <tr key={loc.locationId} className="hover:bg-cool-gray-850/50">
                              <td className="py-2.5 px-4">
                                <div className="font-medium text-white">{loc.locationName}</div>
                                {loc.threshold !== undefined && loc.threshold > 0 && (
                                  <div className="text-[11px] text-cool-gray-500 font-mono tabular-nums">
                                    Min threshold: {formatLabelCount(loc.threshold)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">
                                {formatLabelCount(loc.quantityLabels)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-cool-gray-300">
                                {formatRollEquivalent(loc.quantityLabels, labelType.rollSize)}
                              </td>
                              <td className="py-2.5 px-3 text-cool-gray-300 font-mono tabular-nums">
                                {loc.isHome
                                  ? '—'
                                  : loc.config
                                    ? loc.config.wasteMode === 'percentage'
                                      ? `${loc.config.wasteValue}% / pkg`
                                      : `${loc.config.wasteValue} / order`
                                    : '0 (not set)'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className={`font-semibold ${STATUS_META[loc.status].className}`}>
                                  {STATUS_META[loc.status].label}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                                {loc.isHome ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openAdjustModal(labelType.id, loc.locationId, 'onsite_usage')
                                      }
                                      className="text-amber-300 hover:text-amber-200 font-medium"
                                    >
                                      On-Site Usage
                                    </button>
                                    <span className="text-cool-gray-700">·</span>
                                    <button
                                      type="button"
                                      onClick={() => openReconcileModal(labelType.id, loc.locationId)}
                                      className="text-cool-gray-300 hover:text-white"
                                    >
                                      Reconcile
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTransferModal(labelType.id, homeLocationId, loc.locationId)
                                      }
                                      className="text-cyan-400 hover:text-cyan-300 font-medium"
                                    >
                                      Send Rolls
                                    </button>
                                    <span className="text-cool-gray-700">·</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openAdjustModal(
                                          labelType.id,
                                          loc.locationId,
                                          'manual_adjustment',
                                        )
                                      }
                                      className="text-cool-gray-300 hover:text-white"
                                    >
                                      Adjust
                                    </button>
                                    <span className="text-cool-gray-700">·</span>
                                    <button
                                      type="button"
                                      onClick={() => openReconcileModal(labelType.id, loc.locationId)}
                                      className="text-amber-300 hover:text-amber-200 font-medium"
                                    >
                                      Reconcile / Zero Out
                                    </button>
                                  </>
                                )}
                                <span className="text-cool-gray-700">·</span>
                                <button
                                  type="button"
                                  onClick={() => openAuditFor(labelType.id, loc.locationId)}
                                  className="text-cool-gray-400 hover:text-white"
                                >
                                  Audit
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* =================================================================== */
        /* MODE B: FULL-HISTORY AUDIT LEDGER                                   */
        /* =================================================================== */
        <div className="space-y-4">
          {/* Audit Filter Bar */}
          <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-cool-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search notes, order #, user, label..."
                  className="w-full pl-8 pr-3 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <select
                value={auditLocationId}
                onChange={(e) => setAuditLocationId(e.target.value)}
                className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="all">All Locations</option>
                {allLocationOptions.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>

              <select
                value={auditLabelTypeId}
                onChange={(e) => setAuditLabelTypeId(e.target.value)}
                className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="all">All Labels</option>
                {(state.labelTypes || []).map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                    {lt.isArchived ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>

              <select
                value={auditEventType}
                onChange={(e) =>
                  setAuditEventType(e.target.value as 'all' | LabelTransactionType)
                }
                className="px-2.5 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="all">All Event Types</option>
                {(Object.keys(LABEL_TX_TYPE_META) as LabelTransactionType[]).map((key) => (
                  <option key={key} value={key}>
                    {LABEL_TX_TYPE_META[key].label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={auditDateFrom}
                  onChange={(e) => setAuditDateFrom(e.target.value)}
                  title="From date"
                  className="w-1/2 px-2 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <input
                  type="date"
                  value={auditDateTo}
                  onChange={(e) => setAuditDateTo(e.target.value)}
                  title="To date"
                  className="w-1/2 px-2 py-1.5 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Inline Audit Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-cool-gray-800 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-cool-gray-300">
                <span>
                  Showing{' '}
                  <strong className="text-white font-mono tabular-nums">
                    {auditSummary.count}
                  </strong>{' '}
                  {auditSummary.count === 1 ? 'record' : 'records'}
                </span>
                <span className="text-cool-gray-600">·</span>
                <span>
                  Added:{' '}
                  <strong className="text-emerald-400 font-mono tabular-nums">
                    +{formatLabelCount(auditSummary.added)}
                  </strong>
                </span>
                <span className="text-cool-gray-600">·</span>
                <span>
                  Butcher Orders:{' '}
                  <strong className="text-rose-400 font-mono tabular-nums">
                    -{formatLabelCount(auditSummary.butcherUsed)}
                  </strong>
                </span>
                <span className="text-cool-gray-600">·</span>
                <span>
                  On-Site & Adj:{' '}
                  <strong className="text-amber-300 font-mono tabular-nums">
                    {auditSummary.onsiteAndAdj > 0 ? '+' : ''}
                    {formatLabelCount(auditSummary.onsiteAndAdj)}
                  </strong>
                </span>
                {auditSummary.scopedCurrentBalance !== null && (
                  <>
                    <span className="text-cool-gray-600">·</span>
                    <span>
                      Current Balance:{' '}
                      <strong className="text-cyan-300 font-mono tabular-nums">
                        {formatLabelCount(auditSummary.scopedCurrentBalance)}
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {hasActiveAuditFilters && (
                <button
                  type="button"
                  onClick={resetAuditFilters}
                  className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Ledger Table */}
          {filteredTransactions.length === 0 ? (
            <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-8 text-center text-xs text-cool-gray-400">
              {hasActiveAuditFilters
                ? 'No label transactions match your current audit filters.'
                : 'No label transactions recorded yet. Receive rolls, log on-site usage, or complete a butcher order to build your audit trail.'}
            </div>
          ) : (
            <div className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-cool-gray-750 text-[11px] uppercase tracking-wider text-cool-gray-400 bg-cool-gray-850/80">
                    <tr>
                      <th className="py-2.5 px-3.5">Date & Time</th>
                      <th className="py-2.5 px-3">Location</th>
                      <th className="py-2.5 px-3">Label</th>
                      <th className="py-2.5 px-3">Event</th>
                      <th className="py-2.5 px-3 text-right">Change</th>
                      <th className="py-2.5 px-3 text-right">Balance</th>
                      <th className="py-2.5 px-3">Notes / Order Reference</th>
                      <th className="py-2.5 px-3.5">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cool-gray-800/80">
                    {filteredTransactions.map((tx) => {
                      const lt = allLabelTypesById.get(tx.labelTypeId);
                      const meta = LABEL_TX_TYPE_META[tx.type] || {
                        label: tx.type,
                        shortLabel: tx.type,
                        tone: 'neutral',
                      };
                      const order = tx.orderId
                        ? ordersById.get(tx.orderId)
                        : undefined;
                      const deltaClass =
                        tx.quantityDelta > 0
                          ? 'text-emerald-400'
                          : tx.quantityDelta < 0
                            ? 'text-rose-400'
                            : 'text-cool-gray-400';

                      return (
                        <tr key={tx.id} className="hover:bg-cool-gray-850/50 align-top">
                          <td className="py-2.5 px-3.5 text-cool-gray-300 font-mono tabular-nums whitespace-nowrap">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="py-2.5 px-3 text-white font-medium whitespace-nowrap">
                            {getLocationDisplayName(tx.locationId, state.locations)}
                          </td>
                          <td className="py-2.5 px-3 text-cool-gray-200 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {lt && (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: lt.color || '#06b6d4' }}
                                />
                              )}
                              <span>{lt ? lt.name : tx.labelTypeId}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-cool-gray-300">
                            {meta.shortLabel}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${deltaClass}`}>
                            {tx.quantityDelta > 0 ? '+' : ''}
                            {formatLabelCount(tx.quantityDelta)}
                            {lt && Math.abs(tx.quantityDelta) >= lt.rollSize && (
                              <div className="text-[10px] text-cool-gray-500 font-normal">
                                {formatRollEquivalent(Math.abs(tx.quantityDelta), lt.rollSize)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-cool-gray-200 whitespace-nowrap">
                            {formatLabelCount(tx.balanceAfter)}
                          </td>
                          <td className="py-2.5 px-3 text-cool-gray-300 min-w-[220px] max-w-[380px]">
                            {order && (
                              <div className="text-cyan-300 font-medium">
                                Order #{order.orderNumber}
                                {tx.packageCount !== undefined && (
                                  <span className="text-cool-gray-400 font-mono tabular-nums font-normal">
                                    {' '}
                                    · {tx.packageCount} pkgs + {tx.wasteCount || 0} waste
                                  </span>
                                )}
                              </div>
                            )}
                            {tx.notes ? (
                              <div className="text-cool-gray-200 break-words">{tx.notes}</div>
                            ) : !order ? (
                              <span className="text-cool-gray-600">—</span>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-3.5 text-cool-gray-400 whitespace-nowrap">
                            {tx.createdBy || 'System'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: RECEIVE ROLLS                                                  */}
      {/* ===================================================================== */}
      {modal?.type === 'receive' && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitReceive}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-cool-gray-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-cyan-400" />
                Receive Label Stock (Home Base)
              </h3>
              <button type="button" onClick={() => setModal(null)} className="text-cool-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">Label Type</label>
                <select
                  value={mLabelId}
                  onChange={(e) => setMLabelId(e.target.value)}
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                  required
                >
                  {activeLabelTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name} ({formatLabelCount(lt.rollSize)} / roll)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Input Unit</label>
                  <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setMUnit('rolls')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'rolls' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Rolls
                    </button>
                    <button
                      type="button"
                      onClick={() => setMUnit('labels')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'labels' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Labels
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                    Quantity ({mUnit})
                  </label>
                  <input
                    type="number"
                    min={mUnit === 'rolls' ? '0.01' : '1'}
                    step={mUnit === 'rolls' ? 'any' : '1'}
                    inputMode={mUnit === 'rolls' ? 'decimal' : 'numeric'}
                    value={mAmount}
                    onChange={(e) => setMAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              {computedModalLabels > 0 && (
                <div className="bg-cool-gray-850 border border-cool-gray-750 rounded-lg px-3 py-2 text-xs text-cool-gray-300 font-mono tabular-nums">
                  Adding <strong className="text-emerald-400">+{formatLabelCount(computedModalLabels)} labels</strong> (
                  {formatRollEquivalent(computedModalLabels, modalRollSize)}) to{' '}
                  {getLocationDisplayName(homeLocationId, state.locations)}.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                  Notes / PO Reference
                </label>
                <textarea
                  rows={2}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="e.g. Print shop shipment #402, new batch..."
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cool-gray-800">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-3.5 py-2 rounded-lg bg-cool-gray-800 text-xs text-cool-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={computedModalLabels <= 0}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-xs font-semibold text-white"
              >
                Receive Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: TRANSFER STOCK                                                 */}
      {/* ===================================================================== */}
      {modal?.type === 'transfer' && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitTransfer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-cool-gray-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
                Transfer Label Stock
              </h3>
              <button type="button" onClick={() => setModal(null)} className="text-cool-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">Label Type</label>
                <select
                  value={mLabelId}
                  onChange={(e) => setMLabelId(e.target.value)}
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                  required
                >
                  {activeLabelTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name} ({formatLabelCount(lt.rollSize)} / roll)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">From</label>
                  <select
                    value={mFromLocId}
                    onChange={(e) => setMFromLocId(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  >
                    {allLocationOptions.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-cool-gray-400 mt-1 font-mono tabular-nums">
                    On hand: {formatLabelCount(getBalanceQuantity(state.labelBalances, mLabelId, mFromLocId))}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">To</label>
                  <select
                    value={mToLocId}
                    onChange={(e) => setMToLocId(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  >
                    <option value="">Select destination...</option>
                    {allLocationOptions
                      .filter((loc) => loc.id !== mFromLocId)
                      .map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                  </select>
                  {mToLocId && (
                    <p className="text-[11px] text-cool-gray-400 mt-1 font-mono tabular-nums">
                      On hand: {formatLabelCount(getBalanceQuantity(state.labelBalances, mLabelId, mToLocId))}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Input Unit</label>
                  <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setMUnit('rolls')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'rolls' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Rolls
                    </button>
                    <button
                      type="button"
                      onClick={() => setMUnit('labels')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'labels' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Labels
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                    Quantity ({mUnit})
                  </label>
                  <input
                    type="number"
                    min={mUnit === 'rolls' ? '0.01' : '1'}
                    step={mUnit === 'rolls' ? 'any' : '1'}
                    inputMode={mUnit === 'rolls' ? 'decimal' : 'numeric'}
                    value={mAmount}
                    onChange={(e) => setMAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              {computedModalLabels >
                getBalanceQuantity(state.labelBalances, mLabelId, mFromLocId) && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Transfer exceeds recorded source balance (source will floor at 0). You can still proceed or receive stock first.
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                  Notes / Delivery Details
                </label>
                <textarea
                  rows={2}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="e.g. Dropped off 2 rolls with steer drop-off..."
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cool-gray-800">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-3.5 py-2 rounded-lg bg-cool-gray-800 text-xs text-cool-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!mToLocId || mFromLocId === mToLocId || computedModalLabels <= 0}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-xs font-semibold text-white"
              >
                Transfer {computedModalLabels > 0 ? formatLabelCount(computedModalLabels) : ''}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ON-SITE USAGE & MANUAL ADJUSTMENT                              */}
      {/* ===================================================================== */}
      {modal?.type === 'adjust' && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitAdjust}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-cool-gray-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-amber-400" />
                On-Site Usage & Manual Adjustment
              </h3>
              <button type="button" onClick={() => setModal(null)} className="text-cool-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMAdjustMode('onsite_usage');
                    setMLocId(homeLocationId);
                  }}
                  className={`py-1.5 rounded text-xs font-semibold ${
                    mAdjustMode === 'onsite_usage'
                      ? 'bg-cyan-600 text-white'
                      : 'text-cool-gray-400 hover:text-white'
                  }`}
                >
                  On-Site Usage (-)
                </button>
                <button
                  type="button"
                  onClick={() => setMAdjustMode('manual_adjustment')}
                  className={`py-1.5 rounded text-xs font-semibold ${
                    mAdjustMode === 'manual_adjustment'
                      ? 'bg-cyan-600 text-white'
                      : 'text-cool-gray-400 hover:text-white'
                  }`}
                >
                  Manual Adjustment (+/-)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Label Type</label>
                  <select
                    value={mLabelId}
                    onChange={(e) => setMLabelId(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  >
                    {activeLabelTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Location</label>
                  <select
                    value={mLocId}
                    onChange={(e) => setMLocId(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                    required
                  >
                    {allLocationOptions.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {mAdjustMode === 'manual_adjustment' && (
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Direction</label>
                  <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setMAdjustDirection('deduct')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mAdjustDirection === 'deduct'
                          ? 'bg-rose-600/80 text-white'
                          : 'text-cool-gray-400'
                      }`}
                    >
                      Subtract (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMAdjustDirection('add')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mAdjustDirection === 'add'
                          ? 'bg-emerald-600/80 text-white'
                          : 'text-cool-gray-400'
                      }`}
                    >
                      Add (+)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Unit</label>
                  <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setMUnit('labels')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'labels' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Labels
                    </button>
                    <button
                      type="button"
                      onClick={() => setMUnit('rolls')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        mUnit === 'rolls' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Rolls
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                    Quantity ({mUnit})
                  </label>
                  <input
                    type="number"
                    min={mUnit === 'rolls' ? '0.01' : '1'}
                    step={mUnit === 'rolls' ? 'any' : '1'}
                    inputMode={mUnit === 'rolls' ? 'decimal' : 'numeric'}
                    value={mAmount}
                    onChange={(e) => setMAmount(e.target.value)}
                    placeholder={mUnit === 'labels' ? 'e.g. 85' : 'e.g. 0.5'}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              {/* Current vs New Balance Preview */}
              {(() => {
                const cur = getBalanceQuantity(state.labelBalances, mLabelId, mLocId);
                const signed =
                  mAdjustMode === 'onsite_usage' || mAdjustDirection === 'deduct'
                    ? -computedModalLabels
                    : computedModalLabels;
                const next = Math.max(0, cur + signed);
                return (
                  <div className="bg-cool-gray-850 border border-cool-gray-750 rounded-lg px-3 py-2 text-xs flex items-center justify-between font-mono tabular-nums">
                    <span className="text-cool-gray-400">Balance Preview:</span>
                    <span className="text-white">
                      {formatLabelCount(cur)} →{' '}
                      <strong className="text-cyan-300">{formatLabelCount(next)}</strong>
                    </span>
                  </div>
                );
              })()}

              {/* Quick Reason Presets */}
              {mAdjustMode === 'onsite_usage' && (
                <div>
                  <label className="block text-[11px] font-medium text-cool-gray-400 mb-1.5">
                    Quick Reason (click to insert into notes)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ONSITE_USAGE_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setMNotes((prev) =>
                            prev.trim()
                              ? prev.includes(preset)
                                ? prev
                                : `${preset} — ${prev}`
                              : preset,
                          )
                        }
                        className="px-2 py-1 rounded bg-cool-gray-850 hover:bg-cool-gray-800 border border-cool-gray-700 text-[11px] text-cool-gray-300 hover:text-white"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                  Notes / Comments (saved in Audit Ledger)
                </label>
                <textarea
                  rows={3}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Describe why these labels were used or adjusted (e.g. On-site sausage grind batch #12, relabeled torn vacuum bags)..."
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cool-gray-800">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-3.5 py-2 rounded-lg bg-cool-gray-800 text-xs text-cool-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={computedModalLabels <= 0}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-xs font-semibold text-white"
              >
                {mAdjustMode === 'onsite_usage' ? 'Record On-Site Usage' : 'Save Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: RECONCILE / ZERO OUT & WASTAGE BACK-CALCULATION                */}
      {/* ===================================================================== */}
      {modal?.type === 'reconcile' && reconcileCalc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmitReconcile}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-cool-gray-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-400" />
                  Physical Reconcile & Wastage Calibration
                </h3>
                <p className="text-xs text-cool-gray-400 mt-0.5">
                  {selectedModalLabel?.name} · {getLocationDisplayName(modal.locationId, state.locations)}
                </p>
              </div>
              <button type="button" onClick={() => setModal(null)} className="text-cool-gray-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Current Book vs Physical Input */}
              <div className="flex items-center justify-between bg-cool-gray-850 border border-cool-gray-750 rounded-lg px-3.5 py-2.5 text-xs">
                <span className="text-cool-gray-400">Current Estimated Balance:</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {formatLabelCount(reconcileCalc.bookBalanceBefore)} labels (
                  {formatRollEquivalent(reconcileCalc.bookBalanceBefore, modalRollSize)})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">Unit</label>
                  <div className="grid grid-cols-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setRPhysicalUnit('labels')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        rPhysicalUnit === 'labels' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Labels
                    </button>
                    <button
                      type="button"
                      onClick={() => setRPhysicalUnit('rolls')}
                      className={`py-1.5 rounded text-xs font-semibold ${
                        rPhysicalUnit === 'rolls' ? 'bg-cyan-600 text-white' : 'text-cool-gray-400'
                      }`}
                    >
                      Rolls
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                    Actual Physical Count
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={rPhysicalUnit === 'rolls' ? 'any' : '1'}
                    inputMode={rPhysicalUnit === 'rolls' ? 'decimal' : 'numeric'}
                    value={rPhysicalInput}
                    onChange={(e) => setRPhysicalInput(e.target.value)}
                    className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRPhysicalUnit('labels');
                    setRPhysicalInput('0');
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 text-xs font-semibold whitespace-nowrap"
                >
                  Set to 0 (Out)
                </button>
              </div>

              {/* Wastage Back-Calculation Card (for Processors) */}
              {!isHomeLocationId(modal.locationId, state.locations) && (
                <div className="bg-cool-gray-850 border border-cool-gray-750 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Wastage Back-Calculation
                    </span>
                    <span className="text-[11px] text-cool-gray-400 font-mono tabular-nums">
                      Variance:{' '}
                      <strong
                        className={
                          reconcileCalc.varianceLabels < 0
                            ? 'text-rose-400'
                            : reconcileCalc.varianceLabels > 0
                              ? 'text-emerald-400'
                              : 'text-cool-gray-200'
                        }
                      >
                        {reconcileCalc.varianceLabels > 0 ? '+' : ''}
                        {formatLabelCount(reconcileCalc.varianceLabels)}
                      </strong>
                    </span>
                  </div>

                  {!reconcileCalc.hasEnoughOrderData ? (
                    <p className="text-xs text-cool-gray-400">
                      No butcher orders using this label have been recorded since the last reconciliation, so a wastage rate cannot be back-calculated yet. You can still reconcile the physical balance.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="bg-cool-gray-900 border border-cool-gray-800 rounded-lg p-2">
                          <div className="text-[10px] uppercase text-cool-gray-500">Orders</div>
                          <div className="font-mono tabular-nums font-bold text-white">
                            {reconcileCalc.orderCount}
                          </div>
                        </div>
                        <div className="bg-cool-gray-900 border border-cool-gray-800 rounded-lg p-2">
                          <div className="text-[10px] uppercase text-cool-gray-500">Packages</div>
                          <div className="font-mono tabular-nums font-bold text-white">
                            {formatLabelCount(reconcileCalc.totalPackages)}
                          </div>
                        </div>
                        <div className="bg-cool-gray-900 border border-cool-gray-800 rounded-lg p-2">
                          <div className="text-[10px] uppercase text-cool-gray-500">Actual Used</div>
                          <div className="font-mono tabular-nums font-bold text-white">
                            {formatLabelCount(reconcileCalc.actualConsumed)}
                          </div>
                        </div>
                        <div className="bg-cool-gray-900 border border-cool-gray-800 rounded-lg p-2">
                          <div className="text-[10px] uppercase text-cool-gray-500">Implied Waste</div>
                          <div className="font-mono tabular-nums font-bold text-amber-300">
                            {formatLabelCount(reconcileCalc.impliedWaste)}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div
                          className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                            rWasteMode === 'percentage'
                              ? 'bg-cyan-950/35 border-cyan-500/60'
                              : 'bg-cool-gray-900 border-cool-gray-800'
                          }`}
                          onClick={() => setRWasteMode('percentage')}
                        >
                          <div className="text-[11px] text-cool-gray-400">Suggested Percentage</div>
                          <div className="text-base font-bold font-mono tabular-nums text-cyan-300">
                            {reconcileCalc.suggestedPercentage ?? 0}%
                          </div>
                        </div>

                        <div
                          className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                            rWasteMode === 'fixed'
                              ? 'bg-cyan-950/35 border-cyan-500/60'
                              : 'bg-cool-gray-900 border-cool-gray-800'
                          }`}
                          onClick={() => setRWasteMode('fixed')}
                        >
                          <div className="text-[11px] text-cool-gray-400">Suggested Fixed / Order</div>
                          <div className="text-base font-bold font-mono tabular-nums text-cyan-300">
                            {reconcileCalc.suggestedFixedPerOrder ?? 0} labels
                          </div>
                        </div>
                      </div>

                      <label className="flex items-start gap-2 text-xs text-cool-gray-200 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={rApplyWaste}
                          onChange={(e) => setRApplyWaste(e.target.checked)}
                          className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500"
                        />
                        <span>
                          Update this processor's wastage rule to{' '}
                          <strong className="text-white font-mono tabular-nums">
                            {rWasteMode === 'percentage'
                              ? `${reconcileCalc.suggestedPercentage ?? 0}% of packages`
                              : `${reconcileCalc.suggestedFixedPerOrder ?? 0} labels / order`}
                          </strong>{' '}
                          for future orders.
                        </span>
                      </label>
                    </>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-cool-gray-300 mb-1">
                  Reconciliation Notes
                </label>
                <textarea
                  rows={2}
                  value={rNotes}
                  onChange={(e) => setRNotes(e.target.value)}
                  placeholder="e.g. Butcher confirmed completely out of beef rolls during pickup..."
                  className="w-full px-3 py-2 bg-cool-gray-850 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cool-gray-800">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="px-3.5 py-2 rounded-lg bg-cool-gray-800 text-xs text-cool-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
              >
                Save Physical Count
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
