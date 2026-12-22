import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import { InventoryState, ButcherOrder, OffSiteEntry } from '../types';
import {
  backCalculateProcessorWastage,
  calculateOrderLabelUsage,
  computeLabelStockSummaries,
  detectNewlyBreachedLabelAlerts,
  formatLabelLowStockDigestSection,
  getBalanceQuantity,
  getCustomListLabelDisplay,
  LABEL_ALERT_SETTINGS_CONFIG_KEY,
  makeLabelListItemId,
  resolveDefaultLabelForOrder,
  resolveHomeLocationId,
} from '../utils/labelInventory';
import {
  applyLabelAction,
  applyOrderLabelReconciliationHooks,
} from '../utils/labelReducer';
import { formatListItemsReport } from '../utils/notifications';
import { canNonAdminWriteAppConfig } from '../utils/appConfigPermissions';
import { ButcherLabelsWorkspace } from '../components/ButcherLabelsWorkspace';
import { createTestDatabase, TABLE_NAMES } from './test-harness';

function makeBaseState(): InventoryState {
  return {
    freezers: [],
    containers: [],
    containerTemplates: [],
    products: [],
    meatCuts: [],
    categories: [],
    speciesPrimals: [
      { id: 'sp_beef', name: 'Beef', type: 'species' },
      { id: 'sp_pork', name: 'Pork', type: 'species' },
    ],
    pallets: [],
    boxes: [],
    offSiteEntries: [],
    customLists: [
      {
        id: 'list_restock',
        name: 'Need to Restock',
        description: '',
        isInventoryControlled: false,
        controlType: 'auto',
        controlCondition: 'min',
        allowNotes: true,
        items: [],
      },
      {
        id: 'list_butcher_run',
        name: 'Bring to Butcher',
        description: '',
        isInventoryControlled: false,
        controlType: 'auto',
        controlCondition: 'min',
        allowNotes: true,
        items: [],
      },
    ],
    tags: [],
    locations: [
      {
        id: 'loc_home',
        name: 'Farm Home Base',
        isHome: true,
        type: 'storage',
        hasPallets: false,
      },
      {
        id: 'loc_butcher_a',
        name: 'Valley Butcher',
        isHome: false,
        type: 'delivery_pickup',
        hasPallets: false,
      },
      {
        id: 'loc_butcher_b',
        name: 'Hilltop Processing',
        isHome: false,
        type: 'delivery_pickup',
        hasPallets: false,
      },
    ],
    movementOrders: [],
    butcherOrders: [],
    labelTypes: [],
    labelProcessorConfigs: [],
    labelDefaults: [],
    labelBalances: [],
    labelTransactions: [],
    history: [],
    appConfig: [],
    notificationChannels: [
      {
        id: 'ch_inapp',
        name: 'In-App Alerts',
        type: 'in_app',
        enabled: true,
        config: {},
      },
    ],
    notificationSettings: [
      {
        id: 'default',
        digestEnabled: true,
        digestMode: 'combined',
        digestTime: '08:00',
        timezone: 'America/New_York',
        method: 'in_app',
        defaultChannelIds: ['ch_inapp'],
      },
    ],
    notificationLogs: [],
    pwaDevices: [],
    voiceDictionary: [],
  };
}

function makeOrderEntries(orderId: string, count: number): OffSiteEntry[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `entry_${orderId}_${idx + 1}`,
    serial: `${orderId}-${idx + 1}`,
    originalCutName: 'Ribeye Steak',
    packDate: '2026-12-01',
    lot: 'L1',
    pieces: 1,
    netWeight: 1.5,
    box: 'B1',
    location: 'Valley Butcher',
    pallet: '',
    currentLocation: '',
    orderId,
  }));
}

describe('Butcher Label Tracking & Label Inventory', () => {
  it('supports label CRUD, safe archival when referenced, roll receipts, transfers, and on-site usage with notes', () => {
    let state = makeBaseState();

    // 1. Add Label Type
    state = applyLabelAction(
      state,
      {
        type: 'ADD_LABEL_TYPE',
        payload: {
          labelType: {
            id: 'lbl_beef',
            name: 'Beef Custom 2x4',
            rollSize: 1000,
            supplier: 'PrintCo',
            sku: 'BF-24',
            globalLowStockThreshold: 1500,
            restockListId: 'list_restock',
            homeLowStockThreshold: 800,
            homeRestockListId: 'list_restock',
            autoRemoveFromList: true,
          },
        },
      },
      'Farmer Alice',
    )!.nextState;

    expect(state.labelTypes).toHaveLength(1);
    expect(state.labelTypes[0].rollSize).toBe(1000);

    // 2. Receive 3 rolls into Home Base (3,000 labels)
    state = applyLabelAction(
      state,
      {
        type: 'RECEIVE_LABEL_STOCK',
        payload: {
          labelTypeId: 'lbl_beef',
          rolls: 3,
          notes: 'PrintCo invoice #881',
        },
      },
      'Farmer Alice',
    )!.nextState;

    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_home')).toBe(3000);

    // 3. Transfer 1.5 rolls (1,500 labels) to Valley Butcher
    state = applyLabelAction(
      state,
      {
        type: 'TRANSFER_LABEL_STOCK',
        payload: {
          labelTypeId: 'lbl_beef',
          fromLocationId: 'loc_home',
          toLocationId: 'loc_butcher_a',
          rolls: 1.5,
          notes: 'Dropped off with steers',
        },
      },
      'Farmer Alice',
    )!.nextState;

    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_home')).toBe(1500);
    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(1500);

    // 4. Log On-Site Processing Usage at Home Base with explicit comments/notes
    state = applyLabelAction(
      state,
      {
        type: 'ADJUST_LABEL_STOCK',
        payload: {
          labelTypeId: 'lbl_beef',
          locationId: 'loc_home',
          mode: 'onsite_usage',
          quantityDelta: -120,
          notes: 'On-site processing — summer sausage batch #4',
        },
      },
      'Farmer Bob',
    )!.nextState;

    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_home')).toBe(1380);
    const onsiteTx = state.labelTransactions.find((tx) => tx.type === 'onsite_usage');
    expect(onsiteTx).toBeDefined();
    expect(onsiteTx?.quantityDelta).toBe(-120);
    expect(onsiteTx?.balanceAfter).toBe(1380);
    expect(onsiteTx?.notes).toBe('On-site processing — summer sausage batch #4');
    expect(onsiteTx?.createdBy).toBe('Farmer Bob');

    // 5. Deleting a referenced label archives it instead of destroying audit history
    state = applyLabelAction(
      state,
      { type: 'DELETE_LABEL_TYPE', payload: { id: 'lbl_beef' } },
      'Farmer Alice',
    )!.nextState;
    expect(state.labelTypes).toHaveLength(1);
    expect(state.labelTypes[0].isArchived).toBe(true);
    expect(state.labelTransactions.length).toBeGreaterThanOrEqual(4);
  });

  it('resolves Butcher x Species defaults with species priority and butcher-wide fallback', () => {
    let state = makeBaseState();
    state = applyLabelAction(
      state,
      { type: 'ADD_LABEL_TYPE', payload: { labelType: { id: 'lbl_beef', name: 'Beef 2x4', rollSize: 1000 } } },
    )!.nextState;
    state = applyLabelAction(
      state,
      { type: 'ADD_LABEL_TYPE', payload: { labelType: { id: 'lbl_farm', name: 'Generic Farm', rollSize: 500 } } },
    )!.nextState;

    // Butcher-wide fallback -> Generic Farm
    state = applyLabelAction(
      state,
      {
        type: 'UPSERT_LABEL_DEFAULT_RULE',
        payload: {
          rule: {
            locationId: 'loc_butcher_a',
            useCustomLabels: true,
            labelTypeId: 'lbl_farm',
          },
        },
      },
    )!.nextState;

    // Species-specific override for Beef -> Beef 2x4
    state = applyLabelAction(
      state,
      {
        type: 'UPSERT_LABEL_DEFAULT_RULE',
        payload: {
          rule: {
            locationId: 'loc_butcher_a',
            speciesId: 'sp_beef',
            useCustomLabels: true,
            labelTypeId: 'lbl_beef',
          },
        },
      },
    )!.nextState;

    // Explicit opt-out for Pork at Butcher A
    state = applyLabelAction(
      state,
      {
        type: 'UPSERT_LABEL_DEFAULT_RULE',
        payload: {
          rule: {
            locationId: 'loc_butcher_a',
            speciesId: 'sp_pork',
            useCustomLabels: false,
          },
        },
      },
    )!.nextState;

    const beefResolved = resolveDefaultLabelForOrder({
      locationId: 'loc_butcher_a',
      speciesName: 'Beef',
      labelDefaults: state.labelDefaults,
      labelTypes: state.labelTypes,
      speciesPrimals: state.speciesPrimals,
    });
    expect(beefResolved.useCustomLabels).toBe(true);
    expect(beefResolved.labelTypeId).toBe('lbl_beef');
    expect(beefResolved.matchScope).toBe('exact_species');

    const porkResolved = resolveDefaultLabelForOrder({
      locationId: 'loc_butcher_a',
      speciesName: 'Pork',
      labelDefaults: state.labelDefaults,
      labelTypes: state.labelTypes,
      speciesPrimals: state.speciesPrimals,
    });
    expect(porkResolved.useCustomLabels).toBe(false);
    expect(porkResolved.matchScope).toBe('exact_species');

    const lambResolved = resolveDefaultLabelForOrder({
      locationId: 'loc_butcher_a',
      speciesName: 'Lamb',
      labelDefaults: state.labelDefaults,
      labelTypes: state.labelTypes,
      speciesPrimals: state.speciesPrimals,
    });
    expect(lambResolved.useCustomLabels).toBe(true);
    expect(lambResolved.labelTypeId).toBe('lbl_farm');
    expect(lambResolved.matchScope).toBe('butcher_fallback');

    const unconfiguredButcher = resolveDefaultLabelForOrder({
      locationId: 'loc_butcher_b',
      speciesName: 'Beef',
      labelDefaults: state.labelDefaults,
      labelTypes: state.labelTypes,
      speciesPrimals: state.speciesPrimals,
    });
    expect(unconfiguredButcher.useCustomLabels).toBe(false);
    expect(unconfiguredButcher.matchScope).toBe('none');
  });

  it('deducts order labels idempotently for percentage & fixed wastage, updates on edits, and reverses on delete', () => {
    let state = makeBaseState();

    // Setup 2 labels and supply processor
    state = applyLabelAction(state, {
      type: 'ADD_LABEL_TYPE',
      payload: { labelType: { id: 'lbl_beef', name: 'Beef Label', rollSize: 1000 } },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'ADD_LABEL_TYPE',
      payload: { labelType: { id: 'lbl_pork', name: 'Pork Label', rollSize: 1000 } },
    })!.nextState;

    // Configure 5% wastage for Beef @ Butcher A, and fixed 12/order for Pork @ Butcher A
    state = applyLabelAction(state, {
      type: 'UPSERT_LABEL_PROCESSOR_CONFIG',
      payload: {
        config: {
          labelTypeId: 'lbl_beef',
          locationId: 'loc_butcher_a',
          wasteMode: 'percentage',
          wasteValue: 5,
        },
      },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'UPSERT_LABEL_PROCESSOR_CONFIG',
      payload: {
        config: {
          labelTypeId: 'lbl_pork',
          locationId: 'loc_butcher_a',
          wasteMode: 'fixed',
          wasteValue: 12,
        },
      },
    })!.nextState;

    // Receive & transfer 1000 of each to Butcher A
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', quantityLabels: 1000 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'TRANSFER_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', fromLocationId: 'loc_home', toLocationId: 'loc_butcher_a', quantityLabels: 1000 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_pork', quantityLabels: 1000 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'TRANSFER_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_pork', fromLocationId: 'loc_home', toLocationId: 'loc_butcher_a', quantityLabels: 1000 },
    })!.nextState;

    // Add Beef order with 100 packages -> 100 + ceil(5%) = 105 deducted
    const order1: ButcherOrder = {
      id: 'ord_1',
      orderNumber: '1001',
      species: 'Beef',
      killDate: '2026-12-01',
      liveWeight: 1200,
      hotWeight: 720,
      coldWeight: 700,
      locationId: 'loc_butcher_a',
      createdAt: Date.now(),
      useCustomLabels: true,
      labelTypeId: 'lbl_beef',
    };
    state = {
      ...state,
      butcherOrders: [order1],
      offSiteEntries: makeOrderEntries('ord_1', 100),
    };
    state = applyOrderLabelReconciliationHooks(state, ['ord_1'], 'System').nextState;

    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(895);
    expect(state.butcherOrders[0].labelPackagesCount).toBe(100);
    expect(state.butcherOrders[0].labelWasteCount).toBe(5);
    expect(state.butcherOrders[0].labelTotalDeducted).toBe(105);

    // Re-running reconciliation with same cuts is idempotent (no double deduction)
    state = applyOrderLabelReconciliationHooks(state, ['ord_1'], 'System').nextState;
    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(895);
    expect(state.labelTransactions.filter((t) => t.orderId === 'ord_1')).toHaveLength(1);

    // Switch order from Beef label to Pork label (fixed 12 waste -> 112 deducted)
    state = {
      ...state,
      butcherOrders: [{ ...state.butcherOrders[0], labelTypeId: 'lbl_pork' }],
    };
    state = applyOrderLabelReconciliationHooks(state, ['ord_1'], 'System').nextState;
    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(1000);
    expect(getBalanceQuantity(state.labelBalances, 'lbl_pork', 'loc_butcher_a')).toBe(888);
    expect(state.butcherOrders[0].labelWasteCount).toBe(12);
    expect(state.butcherOrders[0].labelTotalDeducted).toBe(112);

    // Delete order -> reverses Pork label deduction cleanly back to 1000
    state = {
      ...state,
      butcherOrders: [],
      offSiteEntries: [],
    };
    state = applyOrderLabelReconciliationHooks(state, ['ord_1'], 'System').nextState;
    expect(getBalanceQuantity(state.labelBalances, 'lbl_pork', 'loc_butcher_a')).toBe(1000);
    expect(state.labelTransactions.filter((t) => t.orderId === 'ord_1')).toHaveLength(0);
  });

  it('back-calculates processor wastage on Zero-Out reconciliation and applies recalculated rate when opted in', () => {
    let state = makeBaseState();
    state = applyLabelAction(state, {
      type: 'ADD_LABEL_TYPE',
      payload: { labelType: { id: 'lbl_beef', name: 'Beef 2x4', rollSize: 1000 } },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'UPSERT_LABEL_PROCESSOR_CONFIG',
      payload: {
        config: {
          labelTypeId: 'lbl_beef',
          locationId: 'loc_butcher_a',
          wasteMode: 'percentage',
          wasteValue: 5, // Initial guess: 5%
        },
      },
    })!.nextState;

    // Receive & send 1 roll (1,000 labels) to Butcher A
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', rolls: 1 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'TRANSFER_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', fromLocationId: 'loc_home', toLocationId: 'loc_butcher_a', rolls: 1 },
    })!.nextState;

    // Complete 2 orders totaling 800 packages (400 each). At 5%, estimated usage = 840, book balance = 160.
    const orders: ButcherOrder[] = [
      {
        id: 'ord_a',
        orderNumber: '2001',
        species: 'Beef',
        killDate: '2026-12-01',
        liveWeight: 1200,
        hotWeight: 720,
        coldWeight: 700,
        locationId: 'loc_butcher_a',
        createdAt: Date.now(),
        useCustomLabels: true,
        labelTypeId: 'lbl_beef',
      },
      {
        id: 'ord_b',
        orderNumber: '2002',
        species: 'Beef',
        killDate: '2026-12-10',
        liveWeight: 1200,
        hotWeight: 720,
        coldWeight: 700,
        locationId: 'loc_butcher_a',
        createdAt: Date.now() + 1000,
        useCustomLabels: true,
        labelTypeId: 'lbl_beef',
      },
    ];
    state = {
      ...state,
      butcherOrders: orders,
      offSiteEntries: [...makeOrderEntries('ord_a', 400), ...makeOrderEntries('ord_b', 400)],
    };
    state = applyOrderLabelReconciliationHooks(state, ['ord_a', 'ord_b'], 'System').nextState;
    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(160);

    // Butcher reports they are completely OUT (0 labels left).
    // Actual consumed = 1000 - 0 = 1000; total packages = 800; implied waste = 200.
    // Suggested percentage = 200 / 800 = 25.0%; suggested fixed/order = 200 / 2 = 100.
    const calc = backCalculateProcessorWastage({
      labelTypeId: 'lbl_beef',
      locationId: 'loc_butcher_a',
      physicalCount: 0,
      transactions: state.labelTransactions,
      currentBookBalance: 160,
    });
    expect(calc.hasEnoughOrderData).toBe(true);
    expect(calc.orderCount).toBe(2);
    expect(calc.totalPackages).toBe(800);
    expect(calc.actualConsumed).toBe(1000);
    expect(calc.impliedWaste).toBe(200);
    expect(calc.varianceLabels).toBe(-160);
    expect(calc.suggestedPercentage).toBe(25);
    expect(calc.suggestedFixedPerOrder).toBe(100);

    // Apply reconciliation & update wastage rate to 25%
    state = applyLabelAction(
      state,
      {
        type: 'RECONCILE_LABEL_STOCK',
        payload: {
          labelTypeId: 'lbl_beef',
          locationId: 'loc_butcher_a',
          physicalCountLabels: 0,
          notes: 'Butcher confirmed completely out',
          applyRecalculatedWaste: true,
          wasteModeToApply: 'percentage',
          wasteValueToApply: calc.suggestedPercentage!,
        },
      },
      'Farmer Alice',
    )!.nextState;

    expect(getBalanceQuantity(state.labelBalances, 'lbl_beef', 'loc_butcher_a')).toBe(0);
    expect(state.labelProcessorConfigs[0].wasteValue).toBe(25);
    const reconcileTx = state.labelTransactions.find((t) => t.type === 'zero_out_reconcile');
    expect(reconcileTx?.quantityDelta).toBe(-160);
    expect(reconcileTx?.balanceAfter).toBe(0);
  });

  it('auto-adds low-stock labels to Custom Lists, formats reports cleanly, auto-removes on restock, and fires edge-triggered alerts', () => {
    let state = makeBaseState();
    state = {
      ...state,
      appConfig: [
        {
          key: LABEL_ALERT_SETTINGS_CONFIG_KEY,
          value: JSON.stringify({
            enabled: true,
            notifyOnGlobalLow: true,
            notifyOnHomeLow: true,
            notifyOnLocationLow: true,
            includeInDailyDigest: true,
            channelIds: ['ch_inapp'],
          }),
        },
      ],
    };

    state = applyLabelAction(state, {
      type: 'ADD_LABEL_TYPE',
      payload: {
        labelType: {
          id: 'lbl_beef',
          name: 'Beef Custom 2x4',
          rollSize: 1000,
          globalLowStockThreshold: 1200,
          restockListId: 'list_restock',
          autoRemoveFromList: true,
        },
      },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'UPSERT_LABEL_PROCESSOR_CONFIG',
      payload: {
        config: {
          labelTypeId: 'lbl_beef',
          locationId: 'loc_butcher_a',
          wasteMode: 'fixed',
          wasteValue: 0,
          lowStockThreshold: 400,
          restockListId: 'list_butcher_run',
          autoRemoveFromList: true,
        },
      },
    })!.nextState;

    // Receive 1,500 at home, transfer 500 to Butcher A -> both healthy (Global 1500 > 1200, Butcher A 500 > 400)
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', quantityLabels: 1500 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'TRANSFER_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', fromLocationId: 'loc_home', toLocationId: 'loc_butcher_a', quantityLabels: 500 },
    })!.nextState;

    expect(state.customLists.find((l) => l.id === 'list_restock')?.items).toHaveLength(0);
    expect(state.customLists.find((l) => l.id === 'list_butcher_run')?.items).toHaveLength(0);

    const healthySnapshot = state;

    // Deduct 350 labels at Butcher A -> Butcher A drops to 150 (<= 400) AND Global drops to 1150 (<= 1200)
    state = applyLabelAction(state, {
      type: 'ADJUST_LABEL_STOCK',
      payload: {
        labelTypeId: 'lbl_beef',
        locationId: 'loc_butcher_a',
        mode: 'manual_adjustment',
        quantityDelta: -350,
        notes: 'Damaged roll',
      },
    })!.nextState;

    const restockList = state.customLists.find((l) => l.id === 'list_restock')!;
    const butcherRunList = state.customLists.find((l) => l.id === 'list_butcher_run')!;
    expect(restockList.items).toHaveLength(1);
    expect(restockList.items[0].productId).toBe(makeLabelListItemId('lbl_beef', 'global'));
    expect(restockList.items[0].itemKind).toBe('label');
    expect(butcherRunList.items).toHaveLength(1);
    expect(butcherRunList.items[0].productId).toBe(makeLabelListItemId('lbl_beef', 'processor', 'loc_butcher_a'));

    // Custom List display helper and notification formatter resolve label cleanly (never "Unknown Product")
    const display = getCustomListLabelDisplay(butcherRunList.items[0], state);
    expect(display?.title).toBe('Beef Custom 2x4');
    expect(display?.subtitle).toBe('Valley Butcher');
    expect(display?.currentLabels).toBe(150);

    const report = formatListItemsReport(butcherRunList, new Map(), state);
    expect(report.hasItems).toBe(true);
    expect(report.text).toContain('[Label] Beef Custom 2x4');
    expect(report.text).not.toContain('Unknown Product');

    // Edge-triggered alert detection detects BOTH newly breached thresholds
    const newAlerts = detectNewlyBreachedLabelAlerts(healthySnapshot, state);
    expect(newAlerts).toHaveLength(2);
    expect(newAlerts.map((a) => a.scope).sort()).toEqual(['global', 'processor']);

    // Daily digest section formats active breaches
    const digestSection = formatLabelLowStockDigestSection(state);
    expect(digestSection.count).toBe(2);
    expect(digestSection.text).toContain('Label Inventory Alerts');
    expect(digestSection.text).toContain('[LOW]');
    expect(digestSection.text).toContain('Beef Custom 2x4');

    // Replenishing Home + transferring to Butcher A auto-removes both items from Custom Lists
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', rolls: 2 },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'TRANSFER_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', fromLocationId: 'loc_home', toLocationId: 'loc_butcher_a', quantityLabels: 500 },
    })!.nextState;
    expect(state.customLists.find((l) => l.id === 'list_restock')?.items).toHaveLength(0);
    expect(state.customLists.find((l) => l.id === 'list_butcher_run')?.items).toHaveLength(0);
  });

  it('allows non-admin signed-in users to persist butcher_label_alert_settings while blocking admin keys', () => {
    expect(
      canNonAdminWriteAppConfig({ configs: { [LABEL_ALERT_SETTINGS_CONFIG_KEY]: '{}' } }),
    ).toBe(true);
    expect(
      canNonAdminWriteAppConfig({ configs: { require_login_for_edits: 'false' } }),
    ).toBe(false);
  });

  it('renders ButcherLabelsWorkspace cleanly via SSR without throwing', () => {
    let state = makeBaseState();
    state = applyLabelAction(state, {
      type: 'ADD_LABEL_TYPE',
      payload: { labelType: { id: 'lbl_beef', name: 'Beef Custom 2x4', rollSize: 1000 } },
    })!.nextState;
    state = applyLabelAction(state, {
      type: 'RECEIVE_LABEL_STOCK',
      payload: { labelTypeId: 'lbl_beef', rolls: 2, notes: 'Initial stock' },
    })!.nextState;

    const html = renderToStaticMarkup(
      React.createElement(ButcherLabelsWorkspace, {
        state,
        dispatch: () => {},
        onOpenLabelSettings: () => {},
      }),
    );
    expect(html).toContain('Beef Custom 2x4');
    expect(html).toContain('Stock Overview');
    expect(html).toContain('Audit Ledger');
    expect(html).toContain('Log On-Site Usage');
  });

  it('preserves all 5 label tables and butcher_orders label columns across 30-table SQLite snapshot & restore', () => {
    expect(TABLE_NAMES).toHaveLength(30);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'label-inv-test-'));
    const livePath = path.join(tmpDir, 'live.db');
    const snapPath = path.join(tmpDir, 'snapshot.db');

    try {
      const liveDb = createTestDatabase(livePath);

      liveDb
        .prepare(
          `INSERT INTO label_types (id, name, rollSize, supplier, sku, color, globalLowStockThreshold, autoRemoveFromList, isArchived)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('lbl_beef', 'Beef 2x4', 1000, 'PrintCo', 'BF-24', '#06b6d4', 1500, 1, 0);

      liveDb
        .prepare(
          `INSERT INTO label_processor_configs (id, labelTypeId, locationId, wasteMode, wasteValue, lowStockThreshold, autoRemoveFromList)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('lpc_1', 'lbl_beef', 'loc_butcher_a', 'percentage', 7.5, 400, 1);

      liveDb
        .prepare(
          `INSERT INTO label_defaults (id, locationId, speciesId, useCustomLabels, labelTypeId)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run('ldef_1', 'loc_butcher_a', 'sp_beef', 1, 'lbl_beef');

      liveDb
        .prepare(
          `INSERT INTO label_balances (id, labelTypeId, locationId, quantityLabels)
           VALUES (?, ?, ?, ?)`,
        )
        .run('lbal_1', 'lbl_beef', 'loc_butcher_a', 625);

      liveDb
        .prepare(
          `INSERT INTO label_transactions (id, labelTypeId, locationId, type, quantityDelta, balanceAfter, notes, createdBy, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('ltx_1', 'lbl_beef', 'loc_home', 'onsite_usage', -50, 950, 'On-site burger grind', 'Alice', '2026-12-22T12:00:00Z');

      liveDb
        .prepare(
          `INSERT INTO butcher_orders (id, orderNumber, species, killDate, liveWeight, hotWeight, coldWeight, locationId, createdAt, useCustomLabels, labelTypeId, labelPackagesCount, labelWasteCount, labelTotalDeducted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('ord_lbl_1', '9001', 'Beef', '2026-12-15', 1200, 720, 700, 'loc_butcher_a', 1700000000000, 1, 'lbl_beef', 200, 15, 215);

      // Take atomic SQLite backup via VACUUM INTO
      liveDb.exec(`VACUUM INTO '${snapPath.replace(/'/g, "''")}'`);
      liveDb.close();

      const restoredDb = new Database(snapPath, { readonly: true });
      const ltRows = restoredDb.prepare('SELECT * FROM label_types').all() as any[];
      const cfgRows = restoredDb.prepare('SELECT * FROM label_processor_configs').all() as any[];
      const defRows = restoredDb.prepare('SELECT * FROM label_defaults').all() as any[];
      const balRows = restoredDb.prepare('SELECT * FROM label_balances').all() as any[];
      const txRows = restoredDb.prepare('SELECT * FROM label_transactions').all() as any[];
      const ordRows = restoredDb.prepare('SELECT * FROM butcher_orders WHERE id = ?').all('ord_lbl_1') as any[];

      expect(ltRows).toHaveLength(1);
      expect(ltRows[0].rollSize).toBe(1000);
      expect(cfgRows[0].wasteValue).toBe(7.5);
      expect(defRows[0].labelTypeId).toBe('lbl_beef');
      expect(balRows[0].quantityLabels).toBe(625);
      expect(txRows[0].notes).toBe('On-site burger grind');
      expect(ordRows[0].useCustomLabels).toBe(1);
      expect(ordRows[0].labelTotalDeducted).toBe(215);
      restoredDb.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('uses browser-valid step attributes on label roll/quantity and settings inputs so whole numbers (e.g. 10 rolls) never trigger step mismatch', () => {
    const workspaceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/ButcherLabelsWorkspace.tsx'),
      'utf8',
    );
    const settingsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/LabelSettingsPanel.tsx'),
      'utf8',
    );

    // Ensure no modal input pairs min="0.01" with a non-"any" step (which shifts valid values to 0.51, 1.01, ..., 9.51, 10.01)
    expect(workspaceSrc).not.toMatch(/min="0\.01"\s+step=\{[^}]*'(0\.5|0\.25|1)'/);
    expect(workspaceSrc).toContain("step={mUnit === 'rolls' ? 'any' : '1'}");
    expect(workspaceSrc).toContain("min={mUnit === 'rolls' ? '0.01' : '1'}");
    expect(workspaceSrc).toContain("step={rPhysicalUnit === 'rolls' ? 'any' : '1'}");

    // Ensure settings thresholds accept any whole number and percentage waste accepts any decimal
    expect(settingsSrc).not.toContain('step={50}');
    expect(settingsSrc).toContain("step={cfgWasteMode === 'percentage' ? 'any' : '1'}");
  });
});

