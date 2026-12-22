import {
  Action,
  InventoryState,
  LabelDefaultRule,
  LabelProcessorConfig,
  LabelTransaction,
  LabelType,
  LabelWasteMode,
} from '../types';
import {
  formatLabelCount,
  formatRollEquivalent,
  getBalanceQuantity,
  getLocationDisplayName,
  makeLabelDefaultRuleId,
  makeLabelProcessorConfigId,
  recalculateRunningBalancesForPair,
  reconcileOrderLabelConsumption,
  resolveHomeLocationId,
  syncLabelLowStockToCustomLists,
  upsertBalanceRecord,
} from './labelInventory';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizePositiveInt(val: unknown, fallback = 1000): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(num, 10_000_000);
}

function sanitizeOptionalNonNegInt(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Math.round(Number(val));
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.min(num, 100_000_000);
}

function sanitizeNonNegNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(Math.round(num * 100) / 100, 100_000);
}

function sanitizeNote(val: unknown, maxLen = 600): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export interface LabelActionResult {
  nextState: InventoryState;
  historyDescription: string;
  targetId: string;
  changed: boolean;
}

export function applyLabelAction(
  state: InventoryState,
  action: Action,
  actorName?: string,
): LabelActionResult | null {
  const nowIso = new Date().toISOString();
  const locations = state.locations || [];
  const homeLocId = resolveHomeLocationId(locations);

  switch (action.type) {
    case 'ADD_LABEL_TYPE': {
      const raw = action.payload?.labelType;
      const name = String(raw?.name || '').trim();
      if (!name) {
        throw new Error('Label type name is required.');
      }
      const existing = state.labelTypes || [];
      if (existing.some((lt) => lt.name.trim().toLowerCase() === name.toLowerCase())) {
        throw new Error(`A label type named "${name}" already exists.`);
      }
      const id = raw?.id && String(raw.id).trim() ? String(raw.id).trim() : makeId('lbl');
      const created: LabelType = {
        id,
        name: name.slice(0, 120),
        rollSize: sanitizePositiveInt(raw?.rollSize, 1000),
        supplier: sanitizeNote(raw?.supplier, 120),
        sku: sanitizeNote(raw?.sku, 80),
        color: typeof raw?.color === 'string' && raw.color.trim() ? raw.color.trim() : '#06b6d4',
        notes: sanitizeNote(raw?.notes, 500),
        globalLowStockThreshold: sanitizeOptionalNonNegInt(raw?.globalLowStockThreshold),
        homeLowStockThreshold: sanitizeOptionalNonNegInt(raw?.homeLowStockThreshold),
        restockListId: raw?.restockListId ? String(raw.restockListId).trim() : undefined,
        homeRestockListId: raw?.homeRestockListId ? String(raw.homeRestockListId).trim() : undefined,
        autoRemoveFromList: raw?.autoRemoveFromList !== false,
        isArchived: Boolean(raw?.isArchived),
        createdAt: raw?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const nextState: InventoryState = {
        ...state,
        labelTypes: [...existing, created],
      };
      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }
      return {
        nextState,
        historyDescription: `Created label type "${created.name}" (${formatLabelCount(created.rollSize)} labels/roll).`,
        targetId: created.id,
        changed: true,
      };
    }

    case 'EDIT_LABEL_TYPE': {
      const id = action.payload?.id;
      const updates = action.payload?.updates || {};
      const existingList = state.labelTypes || [];
      const current = existingList.find((lt) => lt.id === id);
      if (!current) {
        throw new Error('Label type not found.');
      }
      const nextName =
        updates.name !== undefined ? String(updates.name).trim() : current.name;
      if (!nextName) {
        throw new Error('Label type name cannot be empty.');
      }
      if (
        existingList.some(
          (lt) => lt.id !== id && lt.name.trim().toLowerCase() === nextName.toLowerCase(),
        )
      ) {
        throw new Error(`A label type named "${nextName}" already exists.`);
      }
      const updated: LabelType = {
        ...current,
        name: nextName.slice(0, 120),
        rollSize:
          updates.rollSize !== undefined
            ? sanitizePositiveInt(updates.rollSize, current.rollSize)
            : current.rollSize,
        supplier:
          'supplier' in updates ? sanitizeNote(updates.supplier, 120) : current.supplier,
        sku: 'sku' in updates ? sanitizeNote(updates.sku, 80) : current.sku,
        color:
          'color' in updates
            ? typeof updates.color === 'string' && updates.color.trim()
              ? updates.color.trim()
              : current.color
            : current.color,
        notes: 'notes' in updates ? sanitizeNote(updates.notes, 500) : current.notes,
        globalLowStockThreshold:
          'globalLowStockThreshold' in updates
            ? sanitizeOptionalNonNegInt(updates.globalLowStockThreshold)
            : current.globalLowStockThreshold,
        homeLowStockThreshold:
          'homeLowStockThreshold' in updates
            ? sanitizeOptionalNonNegInt(updates.homeLowStockThreshold)
            : current.homeLowStockThreshold,
        restockListId:
          'restockListId' in updates
            ? updates.restockListId
              ? String(updates.restockListId).trim()
              : undefined
            : current.restockListId,
        homeRestockListId:
          'homeRestockListId' in updates
            ? updates.homeRestockListId
              ? String(updates.homeRestockListId).trim()
              : undefined
            : current.homeRestockListId,
        autoRemoveFromList:
          'autoRemoveFromList' in updates
            ? updates.autoRemoveFromList !== false
            : current.autoRemoveFromList,
        isArchived:
          'isArchived' in updates ? Boolean(updates.isArchived) : current.isArchived,
        updatedAt: nowIso,
      };
      const nextState: InventoryState = {
        ...state,
        labelTypes: existingList.map((lt) => (lt.id === id ? updated : lt)),
      };
      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }
      return {
        nextState,
        historyDescription: `Updated label type "${updated.name}" (${formatLabelCount(updated.rollSize)} labels/roll).`,
        targetId: updated.id,
        changed: true,
      };
    }

    case 'DELETE_LABEL_TYPE': {
      const id = action.payload?.id;
      const existingList = state.labelTypes || [];
      const current = existingList.find((lt) => lt.id === id);
      if (!current) {
        return {
          nextState: state,
          historyDescription: '',
          targetId: id || 'labels',
          changed: false,
        };
      }
      const usedInOrders = (state.butcherOrders || []).some((o) => o.labelTypeId === id);
      const usedInTxs = (state.labelTransactions || []).some((tx) => tx.labelTypeId === id);
      const hasNonZeroBalance = (state.labelBalances || []).some(
        (b) => b.labelTypeId === id && Math.round(Number(b.quantityLabels) || 0) !== 0,
      );

      if (usedInOrders || usedInTxs || hasNonZeroBalance) {
        // Safe non-destructive archive instead of breaking ledger/order history
        const nextState: InventoryState = {
          ...state,
          labelTypes: existingList.map((lt) =>
            lt.id === id ? { ...lt, isArchived: true, updatedAt: nowIso } : lt,
          ),
        };
        return {
          nextState,
          historyDescription: `Archived label type "${current.name}" (preserved historical ledger and order records).`,
          targetId: current.id,
          changed: true,
        };
      }

      const nextState: InventoryState = {
        ...state,
        labelTypes: existingList.filter((lt) => lt.id !== id),
        labelProcessorConfigs: (state.labelProcessorConfigs || []).filter(
          (c) => c.labelTypeId !== id,
        ),
        labelDefaults: (state.labelDefaults || []).filter((d) => d.labelTypeId !== id),
        labelBalances: (state.labelBalances || []).filter((b) => b.labelTypeId !== id),
        customLists: (state.customLists || []).map((cl) => ({
          ...cl,
          items: (cl.items || []).filter((item) => item.labelTypeId !== id),
        })),
      };
      return {
        nextState,
        historyDescription: `Deleted unused label type "${current.name}".`,
        targetId: current.id,
        changed: true,
      };
    }

    case 'UPSERT_LABEL_PROCESSOR_CONFIG': {
      const raw = action.payload?.config;
      const labelTypeId = String(raw?.labelTypeId || '').trim();
      const locationId = String(raw?.locationId || '').trim();
      if (!labelTypeId || !locationId) {
        throw new Error('Label type and processor location are required.');
      }
      const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
      if (!labelType) {
        throw new Error('Selected label type does not exist.');
      }
      const wasteMode: LabelWasteMode = raw?.wasteMode === 'fixed' ? 'fixed' : 'percentage';
      const wasteValue = sanitizeNonNegNumber(raw?.wasteValue, 0);
      const id = makeLabelProcessorConfigId(labelTypeId, locationId);

      const nextConfig: LabelProcessorConfig = {
        id,
        labelTypeId,
        locationId,
        wasteMode,
        wasteValue,
        lowStockThreshold: sanitizeOptionalNonNegInt(raw?.lowStockThreshold),
        restockListId: raw?.restockListId ? String(raw.restockListId).trim() : undefined,
        autoRemoveFromList: raw?.autoRemoveFromList !== false,
        notes: sanitizeNote(raw?.notes, 400),
        updatedAt: nowIso,
      };

      const existing = state.labelProcessorConfigs || [];
      const exists = existing.some(
        (c) => c.id === id || (c.labelTypeId === labelTypeId && c.locationId === locationId),
      );
      const nextConfigs = exists
        ? existing.map((c) =>
            c.id === id || (c.labelTypeId === labelTypeId && c.locationId === locationId)
              ? nextConfig
              : c,
          )
        : [...existing, nextConfig];

      const nextState: InventoryState = {
        ...state,
        labelProcessorConfigs: nextConfigs,
      };
      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }

      const locName = getLocationDisplayName(locationId, locations);
      const wasteLabel = wasteMode === 'fixed' ? `${wasteValue} labels/order` : `${wasteValue}%`;
      return {
        nextState,
        historyDescription: `Saved processor label rule for "${labelType.name}" at ${locName} (waste: ${wasteLabel}).`,
        targetId: id,
        changed: true,
      };
    }

    case 'DELETE_LABEL_PROCESSOR_CONFIG': {
      const id = action.payload?.id;
      const existing = state.labelProcessorConfigs || [];
      const target = existing.find((c) => c.id === id);
      if (!target) {
        return { nextState: state, historyDescription: '', targetId: id || 'labels', changed: false };
      }
      const nextState: InventoryState = {
        ...state,
        labelProcessorConfigs: existing.filter((c) => c.id !== id),
      };
      const labelName =
        (state.labelTypes || []).find((lt) => lt.id === target.labelTypeId)?.name || target.labelTypeId;
      const locName = getLocationDisplayName(target.locationId, locations);
      return {
        nextState,
        historyDescription: `Removed processor label rule for "${labelName}" at ${locName}.`,
        targetId: id,
        changed: true,
      };
    }

    case 'UPSERT_LABEL_DEFAULT_RULE': {
      const raw = action.payload?.rule;
      const locationId = String(raw?.locationId || '').trim();
      if (!locationId) {
        throw new Error('Processor location is required for a default label rule.');
      }
      const speciesId = raw?.speciesId && String(raw.speciesId).trim() ? String(raw.speciesId).trim() : undefined;
      const useCustomLabels = Boolean(raw?.useCustomLabels);
      const labelTypeId =
        useCustomLabels && raw?.labelTypeId && String(raw.labelTypeId).trim()
          ? String(raw.labelTypeId).trim()
          : undefined;

      if (useCustomLabels && !labelTypeId) {
        throw new Error('Select a label type when enabling custom labels by default.');
      }

      const id = makeLabelDefaultRuleId(locationId, speciesId);
      const nextRule: LabelDefaultRule = {
        id,
        locationId,
        speciesId,
        useCustomLabels: Boolean(useCustomLabels && labelTypeId),
        labelTypeId,
        updatedAt: nowIso,
      };

      const existing = state.labelDefaults || [];
      const exists = existing.some(
        (r) => r.id === id || (r.locationId === locationId && (r.speciesId || '') === (speciesId || '')),
      );
      const nextDefaults = exists
        ? existing.map((r) =>
            r.id === id || (r.locationId === locationId && (r.speciesId || '') === (speciesId || ''))
              ? nextRule
              : r,
          )
        : [...existing, nextRule];

      const locName = getLocationDisplayName(locationId, locations);
      const spName = speciesId
        ? (state.speciesPrimals || []).find((sp) => sp.id === speciesId)?.name || speciesId
        : 'All Species';
      const labelName = labelTypeId
        ? (state.labelTypes || []).find((lt) => lt.id === labelTypeId)?.name || labelTypeId
        : 'Butcher Standard (No Custom Label)';

      return {
        nextState: {
          ...state,
          labelDefaults: nextDefaults,
        },
        historyDescription: `Set default label for ${locName} (${spName}) to "${labelName}".`,
        targetId: id,
        changed: true,
      };
    }

    case 'DELETE_LABEL_DEFAULT_RULE': {
      const id = action.payload?.id;
      const existing = state.labelDefaults || [];
      const target = existing.find((r) => r.id === id);
      if (!target) {
        return { nextState: state, historyDescription: '', targetId: id || 'labels', changed: false };
      }
      const locName = getLocationDisplayName(target.locationId, locations);
      return {
        nextState: {
          ...state,
          labelDefaults: existing.filter((r) => r.id !== id),
        },
        historyDescription: `Removed default label mapping for ${locName}.`,
        targetId: id,
        changed: true,
      };
    }

    case 'RECEIVE_LABEL_STOCK': {
      const { labelTypeId, quantityLabels, rolls, notes } = action.payload || {};
      const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
      if (!labelType) {
        throw new Error('Label type not found.');
      }
      const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
      const computedLabels =
        quantityLabels !== undefined && quantityLabels !== null && Number(quantityLabels) > 0
          ? Math.round(Number(quantityLabels))
          : rolls !== undefined && rolls !== null && Number(rolls) > 0
            ? Math.round(Number(rolls) * rollSize)
            : 0;

      if (computedLabels <= 0) {
        throw new Error('Enter a positive quantity of labels or rolls to receive.');
      }

      const prevBalance = getBalanceQuantity(state.labelBalances, labelTypeId, homeLocId);
      const nextBalance = prevBalance + computedLabels;
      const rollsDelta = Math.round((computedLabels / rollSize) * 1000) / 1000;

      const tx: LabelTransaction = {
        id: makeId('ltx'),
        labelTypeId,
        locationId: homeLocId,
        type: 'receive_rolls',
        quantityDelta: computedLabels,
        rollsDelta,
        rollSizeSnapshot: rollSize,
        balanceAfter: nextBalance,
        notes: sanitizeNote(notes),
        createdAt: nowIso,
        createdBy: actorName || undefined,
      };

      const nextState: InventoryState = {
        ...state,
        labelBalances: upsertBalanceRecord(
          state.labelBalances || [],
          labelTypeId,
          homeLocId,
          nextBalance,
          { nowIso },
        ),
        labelTransactions: [...(state.labelTransactions || []), tx],
      };

      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }

      const homeName = getLocationDisplayName(homeLocId, locations);
      return {
        nextState,
        historyDescription: `Received ${formatLabelCount(computedLabels)} "${labelType.name}" labels (${formatRollEquivalent(computedLabels, rollSize)}) into ${homeName}.`,
        targetId: tx.id,
        changed: true,
      };
    }

    case 'TRANSFER_LABEL_STOCK': {
      const { labelTypeId, fromLocationId, toLocationId, quantityLabels, rolls, notes } =
        action.payload || {};
      const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
      if (!labelType) {
        throw new Error('Label type not found.');
      }
      if (!fromLocationId || !toLocationId || fromLocationId === toLocationId) {
        throw new Error('Select two different source and destination locations.');
      }
      const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
      const computedLabels =
        quantityLabels !== undefined && quantityLabels !== null && Number(quantityLabels) > 0
          ? Math.round(Number(quantityLabels))
          : rolls !== undefined && rolls !== null && Number(rolls) > 0
            ? Math.round(Number(rolls) * rollSize)
            : 0;

      if (computedLabels <= 0) {
        throw new Error('Enter a positive quantity of labels or rolls to transfer.');
      }

      const prevFrom = getBalanceQuantity(state.labelBalances, labelTypeId, fromLocationId);
      const prevTo = getBalanceQuantity(state.labelBalances, labelTypeId, toLocationId);
      const nextFrom = prevFrom - computedLabels;
      const nextTo = prevTo + computedLabels;
      const rollsMag = Math.round((computedLabels / rollSize) * 1000) / 1000;
      const cleanNotes = sanitizeNote(notes);

      const txOut: LabelTransaction = {
        id: makeId('ltx'),
        labelTypeId,
        locationId: fromLocationId,
        counterpartyLocationId: toLocationId,
        type: 'transfer_out',
        quantityDelta: -computedLabels,
        rollsDelta: -rollsMag,
        rollSizeSnapshot: rollSize,
        balanceAfter: nextFrom,
        notes: cleanNotes,
        createdAt: nowIso,
        createdBy: actorName || undefined,
      };
      const txIn: LabelTransaction = {
        id: makeId('ltx'),
        labelTypeId,
        locationId: toLocationId,
        counterpartyLocationId: fromLocationId,
        type: 'transfer_in',
        quantityDelta: computedLabels,
        rollsDelta: rollsMag,
        rollSizeSnapshot: rollSize,
        balanceAfter: nextTo,
        notes: cleanNotes,
        createdAt: nowIso,
        createdBy: actorName || undefined,
      };

      let nextBalances = upsertBalanceRecord(
        state.labelBalances || [],
        labelTypeId,
        fromLocationId,
        nextFrom,
        { nowIso },
      );
      nextBalances = upsertBalanceRecord(nextBalances, labelTypeId, toLocationId, nextTo, {
        nowIso,
      });

      const nextState: InventoryState = {
        ...state,
        labelBalances: nextBalances,
        labelTransactions: [...(state.labelTransactions || []), txOut, txIn],
      };

      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }

      const fromName = getLocationDisplayName(fromLocationId, locations);
      const toName = getLocationDisplayName(toLocationId, locations);
      return {
        nextState,
        historyDescription: `Transferred ${formatLabelCount(computedLabels)} "${labelType.name}" labels (${formatRollEquivalent(computedLabels, rollSize)}) from ${fromName} to ${toName}.`,
        targetId: txIn.id,
        changed: true,
      };
    }

    case 'ADJUST_LABEL_STOCK': {
      const { labelTypeId, locationId, mode, quantityDelta, rollsDelta, notes } =
        action.payload || {};
      const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
      if (!labelType) {
        throw new Error('Label type not found.');
      }
      if (!locationId) {
        throw new Error('Location is required.');
      }
      const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
      let delta = Math.round(Number(quantityDelta) || 0);
      if (delta === 0 && rollsDelta !== undefined && Number(rollsDelta) !== 0) {
        delta = Math.round(Number(rollsDelta) * rollSize);
      }
      if (delta === 0) {
        throw new Error('Adjustment quantity cannot be zero.');
      }
      const txType = mode === 'onsite_usage' ? 'onsite_usage' : 'manual_adjustment';
      if (txType === 'onsite_usage' && delta > 0) {
        delta = -Math.abs(delta);
      }

      const prevBalance = getBalanceQuantity(state.labelBalances, labelTypeId, locationId);
      const nextBalance = prevBalance + delta;
      const computedRollsDelta = Math.round((delta / rollSize) * 1000) / 1000;
      const cleanNotes = sanitizeNote(notes);

      const tx: LabelTransaction = {
        id: makeId('ltx'),
        labelTypeId,
        locationId,
        type: txType,
        quantityDelta: delta,
        rollsDelta: computedRollsDelta,
        rollSizeSnapshot: rollSize,
        balanceAfter: nextBalance,
        notes: cleanNotes,
        createdAt: nowIso,
        createdBy: actorName || undefined,
      };

      const nextState: InventoryState = {
        ...state,
        labelBalances: upsertBalanceRecord(
          state.labelBalances || [],
          labelTypeId,
          locationId,
          nextBalance,
          { nowIso },
        ),
        labelTransactions: [...(state.labelTransactions || []), tx],
      };

      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }

      const locName = getLocationDisplayName(locationId, locations);
      const sign = delta > 0 ? '+' : '';
      const prefix = txType === 'onsite_usage' ? 'Logged on-site label usage' : 'Adjusted label stock';
      const noteSuffix = cleanNotes ? ` — ${cleanNotes}` : '';
      return {
        nextState,
        historyDescription: `${prefix} for "${labelType.name}" at ${locName}: ${sign}${formatLabelCount(delta)} labels (balance: ${formatLabelCount(nextBalance)})${noteSuffix}.`,
        targetId: tx.id,
        changed: true,
      };
    }

    case 'RECONCILE_LABEL_STOCK': {
      const {
        labelTypeId,
        locationId,
        physicalCountLabels,
        notes,
        applyRecalculatedWaste,
        wasteModeToApply,
        wasteValueToApply,
      } = action.payload || {};

      const labelType = (state.labelTypes || []).find((lt) => lt.id === labelTypeId);
      if (!labelType) {
        throw new Error('Label type not found.');
      }
      if (!locationId) {
        throw new Error('Location is required.');
      }
      const physicalCount = Math.max(0, Math.round(Number(physicalCountLabels) || 0));
      const rollSize = Math.max(1, Math.round(Number(labelType.rollSize) || 1000));
      const prevBalance = getBalanceQuantity(state.labelBalances, labelTypeId, locationId);
      const delta = physicalCount - prevBalance;
      const rollsDelta = Math.round((delta / rollSize) * 1000) / 1000;
      const cleanNotes =
        sanitizeNote(notes) ||
        (physicalCount === 0
          ? 'Marked out of stock (physical count: 0)'
          : `Physical count reconciliation: ${formatLabelCount(physicalCount)} labels on hand`);

      const tx: LabelTransaction = {
        id: makeId('ltx'),
        labelTypeId,
        locationId,
        type: 'zero_out_reconcile',
        quantityDelta: delta,
        rollsDelta,
        rollSizeSnapshot: rollSize,
        balanceAfter: physicalCount,
        notes: cleanNotes,
        createdAt: nowIso,
        createdBy: actorName || undefined,
      };

      let nextConfigs = state.labelProcessorConfigs || [];
      let wasteUpdateSummary = '';
      if (applyRecalculatedWaste && wasteModeToApply && wasteValueToApply !== undefined) {
        const sanitizedWasteVal = sanitizeNonNegNumber(wasteValueToApply, 0);
        const cfgId = makeLabelProcessorConfigId(labelTypeId, locationId);
        const existingCfg = nextConfigs.find(
          (c) => c.id === cfgId || (c.labelTypeId === labelTypeId && c.locationId === locationId),
        );
        const nextCfg: LabelProcessorConfig = {
          id: existingCfg?.id || cfgId,
          labelTypeId,
          locationId,
          wasteMode: wasteModeToApply === 'fixed' ? 'fixed' : 'percentage',
          wasteValue: sanitizedWasteVal,
          lowStockThreshold: existingCfg?.lowStockThreshold,
          restockListId: existingCfg?.restockListId,
          autoRemoveFromList: existingCfg?.autoRemoveFromList ?? true,
          notes: existingCfg?.notes,
          updatedAt: nowIso,
        };
        nextConfigs = existingCfg
          ? nextConfigs.map((c) => (c.id === existingCfg.id ? nextCfg : c))
          : [...nextConfigs, nextCfg];
        wasteUpdateSummary =
          nextCfg.wasteMode === 'fixed'
            ? ` and updated waste rule to ${nextCfg.wasteValue} labels/order`
            : ` and updated waste rule to ${nextCfg.wasteValue}%`;
      }

      const nextState: InventoryState = {
        ...state,
        labelProcessorConfigs: nextConfigs,
        labelBalances: upsertBalanceRecord(
          state.labelBalances || [],
          labelTypeId,
          locationId,
          physicalCount,
          { lastReconciledAt: nowIso, nowIso },
        ),
        labelTransactions: [...(state.labelTransactions || []), tx],
      };

      const listSync = syncLabelLowStockToCustomLists(nextState);
      if (listSync.changed) {
        nextState.customLists = listSync.customLists;
      }

      const locName = getLocationDisplayName(locationId, locations);
      return {
        nextState,
        historyDescription: `Reconciled "${labelType.name}" at ${locName} to ${formatLabelCount(physicalCount)} labels (variance: ${delta >= 0 ? '+' : ''}${formatLabelCount(delta)})${wasteUpdateSummary}.`,
        targetId: tx.id,
        changed: true,
      };
    }

    default:
      return null;
  }
}

export function applyOrderLabelReconciliationHooks(
  state: InventoryState,
  orderIds: string[],
  actorName?: string,
): { nextState: InventoryState; changed: boolean } {
  const uniqueOrderIds = Array.from(new Set(orderIds.filter(Boolean)));
  if (uniqueOrderIds.length === 0) {
    return { nextState: state, changed: false };
  }

  let workingState: InventoryState = state;
  let anyChanged = false;

  for (const orderId of uniqueOrderIds) {
    const rec = reconcileOrderLabelConsumption(workingState, orderId, actorName);
    if (rec.changed) {
      anyChanged = true;
      workingState = {
        ...workingState,
        labelBalances: rec.labelBalances,
        labelTransactions: rec.labelTransactions,
        butcherOrders: rec.butcherOrders,
      };
    }
  }

  if (anyChanged) {
    const listSync = syncLabelLowStockToCustomLists(workingState);
    if (listSync.changed) {
      workingState = {
        ...workingState,
        customLists: listSync.customLists,
      };
    }
  }

  return { nextState: workingState, changed: anyChanged };
}

export { recalculateRunningBalancesForPair };
