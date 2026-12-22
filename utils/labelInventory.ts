import {
  AppConfigItem,
  AppLocation,
  ButcherLabelAlertSettings,
  ButcherOrder,
  CustomList,
  CustomListItem,
  InventoryState,
  LabelBalance,
  LabelDefaultRule,
  LabelProcessorConfig,
  LabelRestockScope,
  LabelTransaction,
  LabelTransactionType,
  LabelType,
  LabelWasteMode,
  OffSiteEntry,
  SpeciesPrimal,
} from '../types';

export const LABEL_ALERT_SETTINGS_CONFIG_KEY = 'butcher_label_alert_settings';
export const HOME_LABEL_LOCATION_ID = '__HOME__';

export const DEFAULT_LABEL_ALERT_SETTINGS: ButcherLabelAlertSettings = {
  enabled: true,
  notifyOnGlobalLow: true,
  notifyOnHomeLow: true,
  notifyOnLocationLow: true,
  includeInDailyDigest: true,
  channelIds: [],
  recipientOverride: '',
};

export const LABEL_COLOR_PRESETS = [
  { label: 'Cyan', value: '#06b6d4' },
  { label: 'Emerald', value: '#10b981' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'Rose', value: '#f43f5e' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Sky', value: '#0ea5e9' },
  { label: 'Orange', value: '#f97316' },
  { label: 'Slate', value: '#94a3b8' },
];

export const ONSITE_USAGE_REASON_PRESETS = [
  'On-site processing',
  'Re-labeling packages',
  'Damaged / spoiled labels',
  'Test print / calibration',
  'Sample / promotional run',
];

export const LABEL_TX_TYPE_META: Record<
  LabelTransactionType,
  { label: string; shortLabel: string; tone: 'positive' | 'negative' | 'neutral' }
> = {
  receive_rolls: { label: 'Received Rolls', shortLabel: 'Received', tone: 'positive' },
  transfer_in: { label: 'Transfer In', shortLabel: 'Transfer In', tone: 'positive' },
  transfer_out: { label: 'Transfer Out', shortLabel: 'Transfer Out', tone: 'negative' },
  order_consumption: { label: 'Butcher Order', shortLabel: 'Butcher Order', tone: 'negative' },
  onsite_usage: { label: 'On-Site Usage', shortLabel: 'On-Site Usage', tone: 'negative' },
  manual_adjustment: { label: 'Manual Adjustment', shortLabel: 'Adjustment', tone: 'neutral' },
  zero_out_reconcile: { label: 'Physical Reconcile', shortLabel: 'Reconcile', tone: 'neutral' },
};

export function makeLabelBalanceId(labelTypeId: string, locationId: string): string {
  return `lbal_${labelTypeId}__${locationId}`;
}

export function makeLabelProcessorConfigId(labelTypeId: string, locationId: string): string {
  return `lpc_${labelTypeId}__${locationId}`;
}

export function makeLabelDefaultRuleId(locationId: string, speciesId?: string | null): string {
  const spKey = speciesId && speciesId.trim() ? speciesId.trim() : '__ALL__';
  return `ldef_${locationId}__${spKey}`;
}

export function makeLabelListItemId(
  labelTypeId: string,
  scope: LabelRestockScope,
  locationId?: string,
): string {
  if (scope === 'global') return `label:${labelTypeId}:global`;
  if (scope === 'home') return `label:${labelTypeId}:home`;
  return `label:${labelTypeId}:loc:${locationId || 'unknown'}`;
}

export function resolveHomeLocationId(locations?: AppLocation[]): string {
  const homeLoc = (locations || []).find((l) => l.isHome);
  return homeLoc ? homeLoc.id : HOME_LABEL_LOCATION_ID;
}

export function isHomeLocationId(locationId: string | undefined, locations?: AppLocation[]): boolean {
  if (!locationId) return false;
  if (locationId === HOME_LABEL_LOCATION_ID) return true;
  const homeLoc = (locations || []).find((l) => l.isHome);
  return Boolean(homeLoc && homeLoc.id === locationId);
}

export function getLocationDisplayName(
  locationId: string | undefined,
  locations?: AppLocation[],
): string {
  if (!locationId) return 'Unknown Location';
  if (locationId === HOME_LABEL_LOCATION_ID) return 'Home Base';
  const found = (locations || []).find((l) => l.id === locationId);
  if (!found) return locationId;
  return found.isHome ? `${found.name} (Home)` : found.name;
}

export function getProcessorLocations(locations?: AppLocation[]): AppLocation[] {
  return (locations || []).filter((l) => !l.isHome);
}

export function formatRollEquivalent(labels: number, rollSize: number): string {
  const safeRollSize = Math.max(1, Math.round(Number(rollSize) || 1));
  const rolls = (Number(labels) || 0) / safeRollSize;
  const rounded = Math.round(rolls * 100) / 100;
  const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
  return `${formatted} ${Math.abs(rounded) === 1 ? 'roll' : 'rolls'}`;
}

export function formatLabelCount(labels: number): string {
  return Math.round(Number(labels) || 0).toLocaleString('en-US');
}

export function parseLabelAlertSettings(
  appConfig?: AppConfigItem[],
): ButcherLabelAlertSettings {
  const entry = (appConfig || []).find((c) => c.key === LABEL_ALERT_SETTINGS_CONFIG_KEY);
  if (!entry || !entry.value) {
    return { ...DEFAULT_LABEL_ALERT_SETTINGS, channelIds: [] };
  }
  try {
    const parsed = JSON.parse(entry.value);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_LABEL_ALERT_SETTINGS, channelIds: [] };
    }
    return {
      enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
      notifyOnGlobalLow: parsed.notifyOnGlobalLow !== undefined ? Boolean(parsed.notifyOnGlobalLow) : true,
      notifyOnHomeLow: parsed.notifyOnHomeLow !== undefined ? Boolean(parsed.notifyOnHomeLow) : true,
      notifyOnLocationLow: parsed.notifyOnLocationLow !== undefined ? Boolean(parsed.notifyOnLocationLow) : true,
      includeInDailyDigest: parsed.includeInDailyDigest !== undefined ? Boolean(parsed.includeInDailyDigest) : true,
      channelIds: Array.isArray(parsed.channelIds)
        ? Array.from(new Set(parsed.channelIds.filter((id: unknown) => typeof id === 'string' && id.trim())))
        : [],
      recipientOverride: typeof parsed.recipientOverride === 'string' ? parsed.recipientOverride.trim() : '',
    };
  } catch {
    return { ...DEFAULT_LABEL_ALERT_SETTINGS, channelIds: [] };
  }
}

export function findProcessorConfig(
  configs: LabelProcessorConfig[] | undefined,
  labelTypeId: string | undefined,
  locationId: string | undefined,
): LabelProcessorConfig | undefined {
  if (!labelTypeId || !locationId) return undefined;
  return (configs || []).find(
    (c) => c.labelTypeId === labelTypeId && c.locationId === locationId,
  );
}

export function resolveSpeciesIdFromOrderInput(
  speciesId: string | undefined,
  speciesName: string | undefined,
  speciesPrimals?: SpeciesPrimal[],
): string | undefined {
  const speciesList = (speciesPrimals || []).filter((sp) => sp.type === 'species');
  if (speciesId) {
    const byId = speciesList.find((sp) => sp.id === speciesId);
    if (byId) return byId.id;
  }
  const cleanName = (speciesName || '').trim().toLowerCase();
  if (cleanName) {
    const byName = speciesList.find((sp) => (sp.name || '').trim().toLowerCase() === cleanName);
    if (byName) return byName.id;
  }
  return speciesId || undefined;
}

export function resolveDefaultLabelForOrder(params: {
  locationId?: string;
  speciesId?: string;
  speciesName?: string;
  labelDefaults?: LabelDefaultRule[];
  labelTypes?: LabelType[];
  speciesPrimals?: SpeciesPrimal[];
}): {
  useCustomLabels: boolean;
  labelTypeId?: string;
  matchedRule?: LabelDefaultRule;
  matchScope: 'exact_species' | 'butcher_fallback' | 'none';
} {
  const { locationId, speciesId, speciesName, labelDefaults, labelTypes, speciesPrimals } = params;
  if (!locationId) {
    return { useCustomLabels: false, matchScope: 'none' };
  }

  const activeLabelIds = new Set(
    (labelTypes || []).filter((lt) => !lt.isArchived).map((lt) => lt.id),
  );
  const rulesForLoc = (labelDefaults || []).filter((r) => r.locationId === locationId);
  if (rulesForLoc.length === 0) {
    return { useCustomLabels: false, matchScope: 'none' };
  }

  const resolvedSpeciesId = resolveSpeciesIdFromOrderInput(speciesId, speciesName, speciesPrimals);

  if (resolvedSpeciesId) {
    const exactRule = rulesForLoc.find((r) => r.speciesId && r.speciesId === resolvedSpeciesId);
    if (exactRule) {
      const validLabelId =
        exactRule.useCustomLabels && exactRule.labelTypeId && activeLabelIds.has(exactRule.labelTypeId)
          ? exactRule.labelTypeId
          : undefined;
      return {
        useCustomLabels: Boolean(exactRule.useCustomLabels && validLabelId),
        labelTypeId: validLabelId,
        matchedRule: exactRule,
        matchScope: 'exact_species',
      };
    }
  }

  const fallbackRule = rulesForLoc.find((r) => !r.speciesId);
  if (fallbackRule) {
    const validLabelId =
      fallbackRule.useCustomLabels && fallbackRule.labelTypeId && activeLabelIds.has(fallbackRule.labelTypeId)
        ? fallbackRule.labelTypeId
        : undefined;
    return {
      useCustomLabels: Boolean(fallbackRule.useCustomLabels && validLabelId),
      labelTypeId: validLabelId,
      matchedRule: fallbackRule,
      matchScope: 'butcher_fallback',
    };
  }

  return { useCustomLabels: false, matchScope: 'none' };
}

export function getOrderPackageCount(
  orderId: string,
  offSiteEntries?: OffSiteEntry[],
): number {
  let total = 0;
  for (const entry of offSiteEntries || []) {
    if (entry.orderId !== orderId) continue;
    const pieces = Number(entry.pieces);
    total += Number.isFinite(pieces) && pieces > 0 ? Math.round(pieces) : 0;
  }
  return total;
}

export function calculateOrderLabelUsage(params: {
  packageCount: number;
  config?: Pick<LabelProcessorConfig, 'wasteMode' | 'wasteValue'>;
}): {
  packageCount: number;
  wasteCount: number;
  totalDeducted: number;
  wasteMode: LabelWasteMode;
  wasteValue: number;
} {
  const safePackages = Math.max(0, Math.round(Number(params.packageCount) || 0));
  const wasteMode: LabelWasteMode = params.config?.wasteMode === 'fixed' ? 'fixed' : 'percentage';
  const rawWasteValue = Number(params.config?.wasteValue);
  const wasteValue = Number.isFinite(rawWasteValue) && rawWasteValue >= 0 ? rawWasteValue : 0;

  let wasteCount = 0;
  if (safePackages > 0) {
    if (wasteMode === 'fixed') {
      wasteCount = Math.round(wasteValue);
    } else {
      wasteCount = Math.round(safePackages * (wasteValue / 100));
    }
  }

  return {
    packageCount: safePackages,
    wasteCount,
    totalDeducted: safePackages + wasteCount,
    wasteMode,
    wasteValue,
  };
}

export function getBalanceQuantity(
  balances: LabelBalance[] | undefined,
  labelTypeId: string,
  locationId: string,
): number {
  const found = (balances || []).find(
    (b) => b.labelTypeId === labelTypeId && b.locationId === locationId,
  );
  return found ? Math.round(Number(found.quantityLabels) || 0) : 0;
}

export function recalculateRunningBalancesForPair(
  transactions: LabelTransaction[],
  labelTypeId: string,
  locationId: string,
): { transactions: LabelTransaction[]; finalBalance: number } {
  const pairIndices: number[] = [];
  transactions.forEach((tx, idx) => {
    if (tx.labelTypeId === labelTypeId && tx.locationId === locationId) {
      pairIndices.push(idx);
    }
  });

  if (pairIndices.length === 0) {
    return { transactions, finalBalance: 0 };
  }

  // Sort pair indices chronologically (createdAt ASC, tie-break by original array order)
  const orderedIndices = [...pairIndices].sort((a, b) => {
    const timeA = new Date(transactions[a].createdAt || 0).getTime();
    const timeB = new Date(transactions[b].createdAt || 0).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return a - b;
  });

  const nextTransactions = [...transactions];
  let running = 0;
  for (const idx of orderedIndices) {
    const tx = nextTransactions[idx];
    const delta = Math.round(Number(tx.quantityDelta) || 0);
    running += delta;
    if (tx.balanceAfter !== running) {
      nextTransactions[idx] = {
        ...tx,
        balanceAfter: running,
      };
    }
  }

  return { transactions: nextTransactions, finalBalance: running };
}

export function upsertBalanceRecord(
  balances: LabelBalance[],
  labelTypeId: string,
  locationId: string,
  quantityLabels: number,
  options?: { lastReconciledAt?: string; nowIso?: string },
): LabelBalance[] {
  const nowIso = options?.nowIso || new Date().toISOString();
  const id = makeLabelBalanceId(labelTypeId, locationId);
  const existingIdx = balances.findIndex(
    (b) => b.labelTypeId === labelTypeId && b.locationId === locationId,
  );

  if (existingIdx >= 0) {
    const existing = balances[existingIdx];
    const updated: LabelBalance = {
      ...existing,
      quantityLabels: Math.round(quantityLabels),
      lastReconciledAt: options?.lastReconciledAt ?? existing.lastReconciledAt,
      updatedAt: nowIso,
    };
    const next = [...balances];
    next[existingIdx] = updated;
    return next;
  }

  return [
    ...balances,
    {
      id,
      labelTypeId,
      locationId,
      quantityLabels: Math.round(quantityLabels),
      lastReconciledAt: options?.lastReconciledAt,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Idempotently reconciles a butcher order's `order_consumption` transaction,
 * affected `(labelTypeId, locationId)` balances, running `balanceAfter` values,
 * and cached order label usage columns.
 */
export function reconcileOrderLabelConsumption(
  state: InventoryState,
  orderId: string,
  actorName?: string,
): {
  changed: boolean;
  labelBalances: LabelBalance[];
  labelTransactions: LabelTransaction[];
  butcherOrders: ButcherOrder[];
} {
  const orders = [...(state.butcherOrders || [])];
  const orderIdx = orders.findIndex((o) => o.id === orderId);
  const order = orderIdx >= 0 ? orders[orderIdx] : undefined;
  let transactions = [...(state.labelTransactions || [])];
  let balances = [...(state.labelBalances || [])];

  const existingTxIdx = transactions.findIndex(
    (tx) => tx.type === 'order_consumption' && tx.orderId === orderId,
  );
  const existingTx = existingTxIdx >= 0 ? transactions[existingTxIdx] : undefined;

  const shouldHaveTx = Boolean(
    order &&
      order.useCustomLabels &&
      order.labelTypeId &&
      order.locationId &&
      (state.labelTypes || []).some((lt) => lt.id === order.labelTypeId),
  );

  const affectedPairs = new Map<string, { labelTypeId: string; locationId: string }>();
  if (existingTx) {
    affectedPairs.set(`${existingTx.labelTypeId}::${existingTx.locationId}`, {
      labelTypeId: existingTx.labelTypeId,
      locationId: existingTx.locationId,
    });
  }

  let changed = false;

  if (!shouldHaveTx) {
    if (existingTxIdx >= 0) {
      transactions.splice(existingTxIdx, 1);
      changed = true;
    }
    if (orderIdx >= 0 && order) {
      if (
        order.labelPackagesCount !== undefined ||
        order.labelWasteCount !== undefined ||
        order.labelTotalDeducted !== undefined
      ) {
        orders[orderIdx] = {
          ...order,
          labelPackagesCount: undefined,
          labelWasteCount: undefined,
          labelTotalDeducted: undefined,
        };
        changed = true;
      }
    }
  } else if (order && order.labelTypeId && order.locationId) {
    const labelType = (state.labelTypes || []).find((lt) => lt.id === order.labelTypeId)!;
    const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
    const processorConfig = findProcessorConfig(
      state.labelProcessorConfigs,
      order.labelTypeId,
      order.locationId,
    );
    const packageCount = getOrderPackageCount(order.id, state.offSiteEntries);
    const usage = calculateOrderLabelUsage({
      packageCount,
      config: processorConfig,
    });

    affectedPairs.set(`${order.labelTypeId}::${order.locationId}`, {
      labelTypeId: order.labelTypeId,
      locationId: order.locationId,
    });

    const quantityDelta = -usage.totalDeducted;
    const rollsDelta = Math.round((quantityDelta / rollSize) * 1000) / 1000;
    const noteText = `Order #${order.orderNumber || order.id} (${order.species || 'Unknown'}): ${usage.packageCount} pkg${usage.packageCount === 1 ? '' : 's'} + ${usage.wasteCount} waste (${usage.wasteMode === 'fixed' ? `${usage.wasteValue} fixed` : `${usage.wasteValue}%`})`;

    if (usage.totalDeducted === 0) {
      if (existingTxIdx >= 0) {
        transactions.splice(existingTxIdx, 1);
        changed = true;
      }
    } else if (existingTx) {
      const needsUpdate =
        existingTx.labelTypeId !== order.labelTypeId ||
        existingTx.locationId !== order.locationId ||
        existingTx.quantityDelta !== quantityDelta ||
        existingTx.packageCount !== usage.packageCount ||
        existingTx.wasteCount !== usage.wasteCount ||
        existingTx.wasteMode !== usage.wasteMode ||
        existingTx.wasteValue !== usage.wasteValue;

      if (needsUpdate) {
        transactions[existingTxIdx] = {
          ...existingTx,
          labelTypeId: order.labelTypeId,
          locationId: order.locationId,
          quantityDelta,
          rollsDelta,
          rollSizeSnapshot: rollSize,
          packageCount: usage.packageCount,
          wasteCount: usage.wasteCount,
          wasteMode: usage.wasteMode,
          wasteValue: usage.wasteValue,
          notes: noteText,
        };
        changed = true;
      }
    } else {
      const createdTx: LabelTransaction = {
        id: `ltx_order_${order.id}`,
        labelTypeId: order.labelTypeId,
        locationId: order.locationId,
        type: 'order_consumption',
        quantityDelta,
        rollsDelta,
        rollSizeSnapshot: rollSize,
        orderId: order.id,
        packageCount: usage.packageCount,
        wasteCount: usage.wasteCount,
        wasteMode: usage.wasteMode,
        wasteValue: usage.wasteValue,
        balanceAfter: 0,
        notes: noteText,
        createdAt: new Date().toISOString(),
        createdBy: actorName || undefined,
      };
      transactions.push(createdTx);
      changed = true;
    }

    if (
      order.labelPackagesCount !== usage.packageCount ||
      order.labelWasteCount !== usage.wasteCount ||
      order.labelTotalDeducted !== usage.totalDeducted
    ) {
      orders[orderIdx] = {
        ...order,
        labelPackagesCount: usage.packageCount,
        labelWasteCount: usage.wasteCount,
        labelTotalDeducted: usage.totalDeducted,
      };
      changed = true;
    }
  }

  if (changed && affectedPairs.size > 0) {
    const nowIso = new Date().toISOString();
    for (const pair of affectedPairs.values()) {
      const rec = recalculateRunningBalancesForPair(
        transactions,
        pair.labelTypeId,
        pair.locationId,
      );
      transactions = rec.transactions;
      balances = upsertBalanceRecord(
        balances,
        pair.labelTypeId,
        pair.locationId,
        rec.finalBalance,
        { nowIso },
      );
    }
  }

  return {
    changed,
    labelBalances: balances,
    labelTransactions: transactions,
    butcherOrders: orders,
  };
}

export interface WastageBackCalculationResult {
  hasEnoughOrderData: boolean;
  periodStartAt?: string;
  anchorBalance: number;
  netSupplied: number;
  totalPackages: number;
  orderCount: number;
  estimatedWaste: number;
  bookBalanceBefore: number;
  physicalCount: number;
  varianceLabels: number;
  actualConsumed: number;
  impliedWaste: number;
  suggestedPercentage: number | null;
  suggestedFixedPerOrder: number | null;
}

/**
 * Period-bounded wastage back-calculation from the latest physical reconciliation anchor
 * (or start of history) up to the newly reported physical count.
 */
export function backCalculateProcessorWastage(params: {
  labelTypeId: string;
  locationId: string;
  physicalCount: number;
  transactions: LabelTransaction[];
  currentBookBalance?: number;
}): WastageBackCalculationResult {
  const { labelTypeId, locationId, transactions } = params;
  const physicalCount = Math.max(0, Math.round(Number(params.physicalCount) || 0));

  const pairTxs = (transactions || [])
    .filter((tx) => tx.labelTypeId === labelTypeId && tx.locationId === locationId)
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

  let lastAnchorIdx = -1;
  for (let i = pairTxs.length - 1; i >= 0; i--) {
    if (pairTxs[i].type === 'zero_out_reconcile') {
      lastAnchorIdx = i;
      break;
    }
  }

  const anchorTx = lastAnchorIdx >= 0 ? pairTxs[lastAnchorIdx] : undefined;
  const anchorBalance = anchorTx ? Math.round(Number(anchorTx.balanceAfter) || 0) : 0;
  const periodTxs = lastAnchorIdx >= 0 ? pairTxs.slice(lastAnchorIdx + 1) : pairTxs;

  let netSupplied = 0;
  let totalPackages = 0;
  let orderCount = 0;
  let estimatedWaste = 0;

  for (const tx of periodTxs) {
    if (tx.type === 'order_consumption') {
      orderCount += 1;
      totalPackages += Math.max(0, Math.round(Number(tx.packageCount) || 0));
      estimatedWaste += Math.max(0, Math.round(Number(tx.wasteCount) || 0));
    } else {
      netSupplied += Math.round(Number(tx.quantityDelta) || 0);
    }
  }

  const derivedBookBalance =
    pairTxs.length > 0
      ? Math.round(Number(pairTxs[pairTxs.length - 1].balanceAfter) || 0)
      : 0;
  const bookBalanceBefore =
    params.currentBookBalance !== undefined
      ? Math.round(Number(params.currentBookBalance) || 0)
      : derivedBookBalance;

  const actualConsumed = Math.max(0, anchorBalance + netSupplied - physicalCount);
  const impliedWaste = Math.max(0, actualConsumed - totalPackages);
  const varianceLabels = physicalCount - bookBalanceBefore;

  const suggestedPercentage =
    totalPackages > 0 ? Math.round((impliedWaste / totalPackages) * 1000) / 10 : null;
  const suggestedFixedPerOrder =
    orderCount > 0 ? Math.round(impliedWaste / orderCount) : null;

  return {
    hasEnoughOrderData: orderCount > 0 && totalPackages > 0,
    periodStartAt: anchorTx?.createdAt || periodTxs[0]?.createdAt,
    anchorBalance,
    netSupplied,
    totalPackages,
    orderCount,
    estimatedWaste,
    bookBalanceBefore,
    physicalCount,
    varianceLabels,
    actualConsumed,
    impliedWaste,
    suggestedPercentage,
    suggestedFixedPerOrder,
  };
}

export type StockHealthStatus = 'healthy' | 'low' | 'out';

export function evaluateStockHealth(
  quantityLabels: number,
  threshold?: number,
): StockHealthStatus {
  const qty = Math.round(Number(quantityLabels) || 0);
  if (qty <= 0) return 'out';
  if (threshold !== undefined && threshold !== null && Number(threshold) > 0 && qty <= Number(threshold)) {
    return 'low';
  }
  return 'healthy';
}

export interface LabelLocationStockSummary {
  locationId: string;
  locationName: string;
  isHome: boolean;
  quantityLabels: number;
  rolls: number;
  threshold?: number;
  status: StockHealthStatus;
  config?: LabelProcessorConfig;
  lastReconciledAt?: string;
}

export interface LabelStockSummaryItem {
  labelType: LabelType;
  homeLocationId: string;
  homeQuantity: number;
  homeRolls: number;
  homeStatus: StockHealthStatus;
  processorsQuantity: number;
  processorsRolls: number;
  globalQuantity: number;
  globalRolls: number;
  globalStatus: StockHealthStatus;
  locations: LabelLocationStockSummary[];
  lowLocationsCount: number;
}

export function computeLabelStockSummaries(
  state: Partial<InventoryState>,
  options?: { includeArchived?: boolean },
): LabelStockSummaryItem[] {
  const labelTypes = (state.labelTypes || []).filter(
    (lt) => options?.includeArchived || !lt.isArchived,
  );
  const locations = state.locations || [];
  const homeLocationId = resolveHomeLocationId(locations);
  const balances = state.labelBalances || [];
  const configs = state.labelProcessorConfigs || [];
  const defaults = state.labelDefaults || [];
  const transactions = state.labelTransactions || [];

  return labelTypes.map((labelType) => {
    const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
    const homeBalanceObj = balances.find(
      (b) => b.labelTypeId === labelType.id && b.locationId === homeLocationId,
    );
    const homeQuantity = homeBalanceObj ? Math.round(Number(homeBalanceObj.quantityLabels) || 0) : 0;
    const homeStatus = evaluateStockHealth(homeQuantity, labelType.homeLowStockThreshold);

    // Collect all relevant processor locationIds for this labelType
    const procIds = new Set<string>();
    balances
      .filter((b) => b.labelTypeId === labelType.id && b.locationId !== homeLocationId)
      .forEach((b) => procIds.add(b.locationId));
    configs
      .filter((c) => c.labelTypeId === labelType.id && c.locationId !== homeLocationId)
      .forEach((c) => procIds.add(c.locationId));
    defaults
      .filter((d) => d.labelTypeId === labelType.id && d.locationId !== homeLocationId)
      .forEach((d) => procIds.add(d.locationId));
    transactions
      .filter((tx) => tx.labelTypeId === labelType.id && tx.locationId !== homeLocationId)
      .forEach((tx) => procIds.add(tx.locationId));

    const procSummaries: LabelLocationStockSummary[] = Array.from(procIds)
      .map((locId) => {
        const bal = balances.find(
          (b) => b.labelTypeId === labelType.id && b.locationId === locId,
        );
        const cfg = configs.find(
          (c) => c.labelTypeId === labelType.id && c.locationId === locId,
        );
        const qty = bal ? Math.round(Number(bal.quantityLabels) || 0) : 0;
        const threshold = cfg?.lowStockThreshold;
        const status = evaluateStockHealth(qty, threshold);
        return {
          locationId: locId,
          locationName: getLocationDisplayName(locId, locations),
          isHome: false,
          quantityLabels: qty,
          rolls: qty / rollSize,
          threshold,
          status,
          config: cfg,
          lastReconciledAt: bal?.lastReconciledAt,
        };
      })
      .sort((a, b) => a.locationName.localeCompare(b.locationName));

    const homeSummary: LabelLocationStockSummary = {
      locationId: homeLocationId,
      locationName: getLocationDisplayName(homeLocationId, locations),
      isHome: true,
      quantityLabels: homeQuantity,
      rolls: homeQuantity / rollSize,
      threshold: labelType.homeLowStockThreshold,
      status: homeStatus,
      lastReconciledAt: homeBalanceObj?.lastReconciledAt,
    };

    const processorsQuantity = procSummaries.reduce((sum, p) => sum + p.quantityLabels, 0);
    const globalQuantity = homeQuantity + processorsQuantity;
    const globalStatus = evaluateStockHealth(globalQuantity, labelType.globalLowStockThreshold);
    const lowLocationsCount = [homeSummary, ...procSummaries].filter(
      (loc) =>
        loc.threshold !== undefined &&
        loc.threshold > 0 &&
        loc.quantityLabels <= loc.threshold,
    ).length;

    return {
      labelType,
      homeLocationId,
      homeQuantity,
      homeRolls: homeQuantity / rollSize,
      homeStatus,
      processorsQuantity,
      processorsRolls: processorsQuantity / rollSize,
      globalQuantity,
      globalRolls: globalQuantity / rollSize,
      globalStatus,
      locations: [homeSummary, ...procSummaries],
      lowLocationsCount,
    };
  });
}

export interface LabelLowStockAlertEvent {
  key: string;
  scope: LabelRestockScope;
  labelTypeId: string;
  labelName: string;
  rollSize: number;
  locationId?: string;
  locationName: string;
  currentLabels: number;
  thresholdLabels: number;
  rollsRemaining: string;
}

export function collectActiveLabelBreaches(
  state: Partial<InventoryState>,
): Map<string, LabelLowStockAlertEvent> {
  const summaries = computeLabelStockSummaries(state, { includeArchived: false });
  const map = new Map<string, LabelLowStockAlertEvent>();

  for (const summary of summaries) {
    const { labelType } = summary;
    const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));

    // Global breach
    if (
      labelType.globalLowStockThreshold !== undefined &&
      labelType.globalLowStockThreshold > 0 &&
      summary.globalQuantity <= labelType.globalLowStockThreshold
    ) {
      const key = `${labelType.id}::global`;
      map.set(key, {
        key,
        scope: 'global',
        labelTypeId: labelType.id,
        labelName: labelType.name,
        rollSize,
        locationName: 'Global (All Locations)',
        currentLabels: summary.globalQuantity,
        thresholdLabels: labelType.globalLowStockThreshold,
        rollsRemaining: formatRollEquivalent(summary.globalQuantity, rollSize),
      });
    }

    // Home Base breach
    if (
      labelType.homeLowStockThreshold !== undefined &&
      labelType.homeLowStockThreshold > 0 &&
      summary.homeQuantity <= labelType.homeLowStockThreshold
    ) {
      const key = `${labelType.id}::home`;
      map.set(key, {
        key,
        scope: 'home',
        labelTypeId: labelType.id,
        labelName: labelType.name,
        rollSize,
        locationId: summary.homeLocationId,
        locationName: getLocationDisplayName(summary.homeLocationId, state.locations),
        currentLabels: summary.homeQuantity,
        thresholdLabels: labelType.homeLowStockThreshold,
        rollsRemaining: formatRollEquivalent(summary.homeQuantity, rollSize),
      });
    }

    // Per-processor breaches
    for (const loc of summary.locations) {
      if (loc.isHome) continue;
      if (
        loc.threshold !== undefined &&
        loc.threshold > 0 &&
        loc.quantityLabels <= loc.threshold
      ) {
        const key = `${labelType.id}::loc::${loc.locationId}`;
        map.set(key, {
          key,
          scope: 'processor',
          labelTypeId: labelType.id,
          labelName: labelType.name,
          rollSize,
          locationId: loc.locationId,
          locationName: loc.locationName,
          currentLabels: loc.quantityLabels,
          thresholdLabels: loc.threshold,
          rollsRemaining: formatRollEquivalent(loc.quantityLabels, rollSize),
        });
      }
    }
  }

  return map;
}

/**
 * Edge-triggered detector comparing previous vs. next inventory state for low-stock label alerts.
 */
export function detectNewlyBreachedLabelAlerts(
  prevState: Partial<InventoryState>,
  nextState: Partial<InventoryState>,
): LabelLowStockAlertEvent[] {
  const alertSettings = parseLabelAlertSettings(nextState.appConfig);
  if (!alertSettings.enabled) return [];

  const prevBreaches = collectActiveLabelBreaches(prevState);
  const nextBreaches = collectActiveLabelBreaches(nextState);
  const triggered: LabelLowStockAlertEvent[] = [];

  for (const [key, nextEvent] of nextBreaches.entries()) {
    if (nextEvent.scope === 'global' && !alertSettings.notifyOnGlobalLow) continue;
    if (nextEvent.scope === 'home' && !alertSettings.notifyOnHomeLow) continue;
    if (nextEvent.scope === 'processor' && !alertSettings.notifyOnLocationLow) continue;

    const prevEvent = prevBreaches.get(key);
    const newlyBreached = !prevEvent;
    const worsened = prevEvent && nextEvent.currentLabels < prevEvent.currentLabels;
    if (newlyBreached || worsened) {
      triggered.push(nextEvent);
    }
  }

  return triggered;
}

export function formatLabelLowStockDigestSection(
  state: Partial<InventoryState>,
): { text: string; count: number } {
  const alertSettings = parseLabelAlertSettings(state.appConfig);
  if (!alertSettings.enabled || !alertSettings.includeInDailyDigest) {
    return { text: '', count: 0 };
  }

  const breaches = Array.from(collectActiveLabelBreaches(state).values()).filter((b) => {
    if (b.scope === 'global') return alertSettings.notifyOnGlobalLow;
    if (b.scope === 'home') return alertSettings.notifyOnHomeLow;
    return alertSettings.notifyOnLocationLow;
  });

  if (breaches.length === 0) {
    return { text: '', count: 0 };
  }

  const lines = breaches.map((b, idx) => {
    const scopeLabel =
      b.scope === 'global'
        ? 'Global Reorder'
        : b.scope === 'home'
          ? 'Home Base Reserve'
          : b.locationName;
    const statusWord = b.currentLabels <= 0 ? 'OUT OF STOCK' : 'LOW';
    return `${idx + 1}. ${b.labelName} [${scopeLabel}] — ${formatLabelCount(b.currentLabels)} labels (${b.rollsRemaining}) | Threshold: ${formatLabelCount(b.thresholdLabels)} [${statusWord}]`;
  });

  const text =
    `Label Inventory Alerts (${breaches.length})\n` +
    `----------------------------------------\n` +
    lines.join('\n') +
    `\n`;

  return { text, count: breaches.length };
}

/**
 * Synchronizes low-stock label rules with linked Custom Lists (auto-adding breached labels
 * and optionally removing them when replenished above threshold).
 */
export function syncLabelLowStockToCustomLists(state: InventoryState): {
  changed: boolean;
  customLists: CustomList[];
  newlyAddedToLists: Array<{ listId: string; item: CustomListItem; labelName: string; locationLabel: string }>;
} {
  const existingLists = state.customLists || [];
  if (existingLists.length === 0) {
    return { changed: false, customLists: existingLists, newlyAddedToLists: [] };
  }

  const summaries = computeLabelStockSummaries(state, { includeArchived: false });
  const listsById = new Map<string, CustomList>(
    existingLists.map((l) => [l.id, { ...l, items: [...(l.items || [])] }]),
  );

  let changed = false;
  const newlyAddedToLists: Array<{
    listId: string;
    item: CustomListItem;
    labelName: string;
    locationLabel: string;
  }> = [];

  const applyRule = (params: {
    listId?: string;
    autoRemove?: boolean;
    labelType: LabelType;
    scope: LabelRestockScope;
    locationId?: string;
    locationLabel: string;
    currentLabels: number;
    threshold?: number;
  }) => {
    const {
      listId,
      autoRemove = true,
      labelType,
      scope,
      locationId,
      locationLabel,
      currentLabels,
      threshold,
    } = params;
    if (!listId || threshold === undefined || threshold <= 0) return;
    const list = listsById.get(listId);
    if (!list) return;

    const syntheticId = makeLabelListItemId(labelType.id, scope, locationId);
    const existingIdx = list.items.findIndex((i) => i.productId === syntheticId);
    const isBreached = currentLabels <= threshold;
    const rollText = formatRollEquivalent(currentLabels, labelType.rollSize);
    const noteText = `${locationLabel}: ${formatLabelCount(currentLabels)} / ${formatLabelCount(threshold)} labels (${rollText})`;

    if (isBreached) {
      if (existingIdx >= 0) {
        const existing = list.items[existingIdx];
        if (existing.notes !== noteText || existing.threshold !== threshold) {
          list.items[existingIdx] = {
            ...existing,
            notes: noteText,
            threshold,
          };
          changed = true;
        }
      } else {
        const newItem: CustomListItem = {
          productId: syntheticId,
          itemKind: 'label',
          labelTypeId: labelType.id,
          locationId: scope === 'global' ? undefined : locationId,
          labelScope: scope,
          notes: noteText,
          threshold,
          addedAt: new Date().toISOString(),
        };
        list.items.push(newItem);
        newlyAddedToLists.push({
          listId: list.id,
          item: newItem,
          labelName: labelType.name,
          locationLabel,
        });
        changed = true;
      }
    } else if (autoRemove && existingIdx >= 0) {
      list.items.splice(existingIdx, 1);
      changed = true;
    }
  };

  for (const summary of summaries) {
    const { labelType } = summary;
    // Global restock list link
    applyRule({
      listId: labelType.restockListId,
      autoRemove: labelType.autoRemoveFromList !== false,
      labelType,
      scope: 'global',
      locationLabel: 'Global Stock (Reorder)',
      currentLabels: summary.globalQuantity,
      threshold: labelType.globalLowStockThreshold,
    });

    // Home Base reserve restock list link
    applyRule({
      listId: labelType.homeRestockListId,
      autoRemove: labelType.autoRemoveFromList !== false,
      labelType,
      scope: 'home',
      locationId: summary.homeLocationId,
      locationLabel: getLocationDisplayName(summary.homeLocationId, state.locations),
      currentLabels: summary.homeQuantity,
      threshold: labelType.homeLowStockThreshold,
    });

    // Per-processor restock list links
    for (const loc of summary.locations) {
      if (loc.isHome || !loc.config) continue;
      applyRule({
        listId: loc.config.restockListId,
        autoRemove: loc.config.autoRemoveFromList !== false,
        labelType,
        scope: 'processor',
        locationId: loc.locationId,
        locationLabel: loc.locationName,
        currentLabels: loc.quantityLabels,
        threshold: loc.config.lowStockThreshold,
      });
    }
  }

  return {
    changed,
    customLists: changed ? existingLists.map((l) => listsById.get(l.id) || l) : existingLists,
    newlyAddedToLists,
  };
}

export function getCustomListLabelDisplay(
  item: CustomListItem,
  state: Partial<InventoryState>,
): {
  isLabel: boolean;
  title: string;
  subtitle: string;
  currentLabels: number;
  thresholdLabels?: number;
  rollsText: string;
  status: StockHealthStatus;
} | null {
  if (item.itemKind !== 'label' && !String(item.productId || '').startsWith('label:')) {
    return null;
  }
  const labelTypeId =
    item.labelTypeId || String(item.productId || '').split(':')[1] || '';
  const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
  const scope: LabelRestockScope =
    item.labelScope ||
    (String(item.productId || '').includes(':global')
      ? 'global'
      : String(item.productId || '').includes(':home')
        ? 'home'
        : 'processor');

  const summaries = computeLabelStockSummaries(state, { includeArchived: true });
  const summary = summaries.find((s) => s.labelType.id === labelTypeId);
  const rollSize = Math.max(1, Math.round(Number(labelType?.rollSize) || 1000));

  let currentLabels = 0;
  let thresholdLabels = item.threshold;
  let subtitle = 'Label Inventory';

  if (scope === 'global') {
    currentLabels = summary?.globalQuantity ?? 0;
    thresholdLabels = thresholdLabels ?? labelType?.globalLowStockThreshold;
    subtitle = 'Global Label Stock';
  } else if (scope === 'home') {
    currentLabels = summary?.homeQuantity ?? 0;
    thresholdLabels = thresholdLabels ?? labelType?.homeLowStockThreshold;
    subtitle = getLocationDisplayName(
      item.locationId || resolveHomeLocationId(state.locations),
      state.locations,
    );
  } else {
    const locSummary = summary?.locations.find((l) => l.locationId === item.locationId);
    currentLabels = locSummary?.quantityLabels ?? 0;
    thresholdLabels = thresholdLabels ?? locSummary?.threshold;
    subtitle = getLocationDisplayName(item.locationId, state.locations);
  }

  return {
    isLabel: true,
    title: labelType ? labelType.name : 'Archived Label',
    subtitle,
    currentLabels,
    thresholdLabels,
    rollsText: formatRollEquivalent(currentLabels, rollSize),
    status: evaluateStockHealth(currentLabels, thresholdLabels),
  };
}
