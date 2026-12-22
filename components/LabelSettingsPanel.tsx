import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  Check,
  CheckCircle2,
  Edit3,
  KeyRound,
  Percent,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import {
  Action,
  ButcherLabelAlertSettings,
  InventoryState,
  LabelDefaultRule,
  LabelProcessorConfig,
  LabelType,
  LabelWasteMode,
} from '../types';
import { getApiUrl } from '../hooks/apiUrl';
import { authFetch } from '../utils/clientDevice';
import { useUserAuth } from '../hooks/useUserAuth';
import {
  formatLabelCount,
  formatRollEquivalent,
  getLocationDisplayName,
  getProcessorLocations,
  LABEL_ALERT_SETTINGS_CONFIG_KEY,
  LABEL_COLOR_PRESETS,
  parseLabelAlertSettings,
} from '../utils/labelInventory';
import { getChannelTypeLabel } from '../utils/notifications';

interface LabelSettingsPanelProps {
  state: InventoryState;
  dispatch: React.Dispatch<Action>;
  onNavigateToNotifications?: () => void;
  onNavigateToLocations?: () => void;
}

export const LabelSettingsPanel: React.FC<LabelSettingsPanelProps> = ({
  state,
  dispatch,
  onNavigateToNotifications,
  onNavigateToLocations,
}) => {
  const { usersConfigured, isAuthenticated, requireLoginForEdits, openAccountModal } = useUserAuth();
  const isLoginRequiredForWrite = usersConfigured && requireLoginForEdits && !isAuthenticated;

  const labelTypes = state.labelTypes || [];
  const activeLabelTypes = useMemo(() => labelTypes.filter((lt) => !lt.isArchived), [labelTypes]);
  const archivedLabelTypes = useMemo(() => labelTypes.filter((lt) => lt.isArchived), [labelTypes]);
  const processorLocations = useMemo(() => getProcessorLocations(state.locations), [state.locations]);
  const speciesList = useMemo(
    () => (state.speciesPrimals || []).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [state.speciesPrimals],
  );
  const customLists = state.customLists || [];
  const channels = state.notificationChannels || [];

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    authRequired?: boolean;
  } | null>(null);

  const showFeedback = (type: 'success' | 'error', text: string, authRequired?: boolean) => {
    setFeedback({ type, text, authRequired });
    if (type === 'success') {
      setTimeout(() => {
        setFeedback((prev) => (prev?.text === text ? null : prev));
      }, 4500);
    }
  };

  // ============================================================================
  // 1. LABEL TYPES FORM STATE
  // ============================================================================
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [showArchivedLabels, setShowArchivedLabels] = useState(false);
  const [confirmDeleteLabelId, setConfirmDeleteLabelId] = useState<string | null>(null);

  const [ltName, setLtName] = useState('');
  const [ltRollSize, setLtRollSize] = useState('1000');
  const [ltSupplier, setLtSupplier] = useState('');
  const [ltSku, setLtSku] = useState('');
  const [ltColor, setLtColor] = useState(LABEL_COLOR_PRESETS[0].value);
  const [ltGlobalThreshold, setLtGlobalThreshold] = useState('');
  const [ltGlobalListId, setLtGlobalListId] = useState('');
  const [ltHomeThreshold, setLtHomeThreshold] = useState('');
  const [ltHomeListId, setLtHomeListId] = useState('');
  const [ltAutoRemove, setLtAutoRemove] = useState(true);
  const [ltNotes, setLtNotes] = useState('');

  const resetLabelTypeForm = () => {
    setEditingLabelId(null);
    setLtName('');
    setLtRollSize('1000');
    setLtSupplier('');
    setLtSku('');
    setLtColor(LABEL_COLOR_PRESETS[0].value);
    setLtGlobalThreshold('');
    setLtGlobalListId('');
    setLtHomeThreshold('');
    setLtHomeListId('');
    setLtAutoRemove(true);
    setLtNotes('');
  };

  const startEditLabelType = (lt: LabelType) => {
    setEditingLabelId(lt.id);
    setLtName(lt.name);
    setLtRollSize(String(lt.rollSize || 1000));
    setLtSupplier(lt.supplier || '');
    setLtSku(lt.sku || '');
    setLtColor(lt.color || LABEL_COLOR_PRESETS[0].value);
    setLtGlobalThreshold(
      lt.globalLowStockThreshold !== undefined && lt.globalLowStockThreshold !== null
        ? String(lt.globalLowStockThreshold)
        : '',
    );
    setLtGlobalListId(lt.restockListId || '');
    setLtHomeThreshold(
      lt.homeLowStockThreshold !== undefined && lt.homeLowStockThreshold !== null
        ? String(lt.homeLowStockThreshold)
        : '',
    );
    setLtHomeListId(lt.homeRestockListId || '');
    setLtAutoRemove(lt.autoRemoveFromList !== false);
    setLtNotes(lt.notes || '');
  };

  const handleSaveLabelType = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = ltName.trim();
    if (!cleanName) {
      showFeedback('error', 'Enter a label name before saving.');
      return;
    }
    const parsedRollSize = Math.max(1, Math.round(Number(ltRollSize) || 1000));
    const parsedGlobalThreshold =
      ltGlobalThreshold.trim() !== '' && Number(ltGlobalThreshold) > 0
        ? Math.round(Number(ltGlobalThreshold))
        : undefined;
    const parsedHomeThreshold =
      ltHomeThreshold.trim() !== '' && Number(ltHomeThreshold) > 0
        ? Math.round(Number(ltHomeThreshold))
        : undefined;

    const payloadFields = {
      name: cleanName,
      rollSize: parsedRollSize,
      supplier: ltSupplier.trim() || undefined,
      sku: ltSku.trim() || undefined,
      color: ltColor || LABEL_COLOR_PRESETS[0].value,
      globalLowStockThreshold: parsedGlobalThreshold,
      restockListId: ltGlobalListId || undefined,
      homeLowStockThreshold: parsedHomeThreshold,
      homeRestockListId: ltHomeListId || undefined,
      autoRemoveFromList: ltAutoRemove,
      notes: ltNotes.trim() || undefined,
    };

    if (editingLabelId) {
      dispatch({
        type: 'EDIT_LABEL_TYPE',
        payload: { id: editingLabelId, updates: payloadFields },
      });
      showFeedback('success', `Updated label type "${cleanName}".`);
    } else {
      dispatch({
        type: 'ADD_LABEL_TYPE',
        payload: { labelType: payloadFields },
      });
      showFeedback('success', `Created label type "${cleanName}".`);
    }
    resetLabelTypeForm();
  };

  const handleToggleArchiveLabelType = (lt: LabelType) => {
    dispatch({
      type: 'EDIT_LABEL_TYPE',
      payload: { id: lt.id, updates: { isArchived: !lt.isArchived } },
    });
    showFeedback(
      'success',
      lt.isArchived ? `Restored "${lt.name}".` : `Archived "${lt.name}".`,
    );
  };

  const handleDeleteLabelType = (lt: LabelType) => {
    dispatch({ type: 'DELETE_LABEL_TYPE', payload: { id: lt.id } });
    setConfirmDeleteLabelId(null);
    if (editingLabelId === lt.id) resetLabelTypeForm();
    showFeedback(
      'success',
      `Removed "${lt.name}" (archived automatically if referenced by history or orders).`,
    );
  };

  // ============================================================================
  // 2. BUTCHER × SPECIES DEFAULT RULES STATE
  // ============================================================================
  const [defLocationId, setDefLocationId] = useState('');
  const [defSpeciesId, setDefSpeciesId] = useState(''); // '' = All Species fallback
  const [defUseCustom, setDefUseCustom] = useState(true);
  const [defLabelTypeId, setDefLabelTypeId] = useState('');

  const handleSaveDefaultRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!defLocationId) {
      showFeedback('error', 'Select a butcher / processor location.');
      return;
    }
    if (defUseCustom && !defLabelTypeId) {
      showFeedback('error', 'Select a default label type when Custom Labels is enabled.');
      return;
    }
    dispatch({
      type: 'UPSERT_LABEL_DEFAULT_RULE',
      payload: {
        rule: {
          locationId: defLocationId,
          speciesId: defSpeciesId || undefined,
          useCustomLabels: defUseCustom,
          labelTypeId: defUseCustom ? defLabelTypeId : undefined,
        },
      },
    });
    showFeedback('success', 'Saved butcher label default rule.');
  };

  const handleEditDefaultRule = (rule: LabelDefaultRule) => {
    setDefLocationId(rule.locationId);
    setDefSpeciesId(rule.speciesId || '');
    setDefUseCustom(Boolean(rule.useCustomLabels));
    setDefLabelTypeId(rule.labelTypeId || '');
  };

  const handleDeleteDefaultRule = (id: string) => {
    dispatch({ type: 'DELETE_LABEL_DEFAULT_RULE', payload: { id } });
    showFeedback('success', 'Removed butcher label default rule.');
  };

  // ============================================================================
  // 3. PROCESSOR × LABEL WASTAGE & THRESHOLD CONFIG STATE
  // ============================================================================
  const [cfgLabelTypeId, setCfgLabelTypeId] = useState('');
  const [cfgLocationId, setCfgLocationId] = useState('');
  const [cfgWasteMode, setCfgWasteMode] = useState<LabelWasteMode>('percentage');
  const [cfgWasteValue, setCfgWasteValue] = useState('5');
  const [cfgLowThreshold, setCfgLowThreshold] = useState('');
  const [cfgRestockListId, setCfgRestockListId] = useState('');
  const [cfgAutoRemove, setCfgAutoRemove] = useState(true);
  const [cfgNotes, setCfgNotes] = useState('');

  const handleSaveProcessorConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfgLabelTypeId || !cfgLocationId) {
      showFeedback('error', 'Select both a label type and a processor location.');
      return;
    }
    const parsedWasteValue = Math.max(0, Number(cfgWasteValue) || 0);
    const parsedThreshold =
      cfgLowThreshold.trim() !== '' && Number(cfgLowThreshold) > 0
        ? Math.round(Number(cfgLowThreshold))
        : undefined;

    dispatch({
      type: 'UPSERT_LABEL_PROCESSOR_CONFIG',
      payload: {
        config: {
          labelTypeId: cfgLabelTypeId,
          locationId: cfgLocationId,
          wasteMode: cfgWasteMode,
          wasteValue:
            cfgWasteMode === 'percentage'
              ? Math.round(parsedWasteValue * 100) / 100
              : Math.round(parsedWasteValue),
          lowStockThreshold: parsedThreshold,
          restockListId: cfgRestockListId || undefined,
          autoRemoveFromList: cfgAutoRemove,
          notes: cfgNotes.trim() || undefined,
        },
      },
    });
    showFeedback('success', 'Saved processor wastage and restock rule.');
  };

  const handleEditProcessorConfig = (cfg: LabelProcessorConfig) => {
    setCfgLabelTypeId(cfg.labelTypeId);
    setCfgLocationId(cfg.locationId);
    setCfgWasteMode(cfg.wasteMode);
    setCfgWasteValue(String(cfg.wasteValue ?? 0));
    setCfgLowThreshold(
      cfg.lowStockThreshold !== undefined && cfg.lowStockThreshold !== null
        ? String(cfg.lowStockThreshold)
        : '',
    );
    setCfgRestockListId(cfg.restockListId || '');
    setCfgAutoRemove(cfg.autoRemoveFromList !== false);
    setCfgNotes(cfg.notes || '');
  };

  const handleDeleteProcessorConfig = (id: string) => {
    dispatch({ type: 'DELETE_LABEL_PROCESSOR_CONFIG', payload: { id } });
    showFeedback('success', 'Removed processor wastage rule.');
  };

  // ============================================================================
  // 4. SYSTEM-WIDE LOW-STOCK ALERT SETTINGS (APP_CONFIG)
  // ============================================================================
  const savedAlertSettings = useMemo(
    () => parseLabelAlertSettings(state.appConfig),
    [state.appConfig],
  );
  const [alertDraft, setAlertDraft] = useState<ButcherLabelAlertSettings>(savedAlertSettings);
  const [isSavingAlerts, setIsSavingAlerts] = useState(false);

  useEffect(() => {
    setAlertDraft(savedAlertSettings);
  }, [savedAlertSettings]);

  const toggleAlertChannel = (channelId: string) => {
    setAlertDraft((prev) => {
      const exists = prev.channelIds.includes(channelId);
      return {
        ...prev,
        channelIds: exists
          ? prev.channelIds.filter((id) => id !== channelId)
          : [...prev.channelIds, channelId],
      };
    });
  };

  const handleSaveAlertSettings = async () => {
    setIsSavingAlerts(true);
    setFeedback(null);
    try {
      const res = await authFetch(getApiUrl('api/app-config'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          configs: {
            [LABEL_ALERT_SETTINGS_CONFIG_KEY]: JSON.stringify(alertDraft),
          },
        }),
      });
      if (res.status === 401) {
        showFeedback(
          'error',
          'Sign in with your user PIN to save Label Alert settings.',
          true,
        );
        return;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        showFeedback('error', errBody?.message || 'Failed to save label alert settings.');
        return;
      }
      const data = await res.json().catch(() => ({}));
      const nextAppConfig = Array.isArray(data?.appConfig)
        ? data.appConfig
        : data?.configs
          ? Object.entries(data.configs).map(([k, v]) => ({
              key: k,
              value: String(v ?? ''),
              updatedAt: new Date().toISOString(),
            }))
          : null;
      if (nextAppConfig) {
        dispatch({ type: 'SYNC_APP_CONFIG', payload: nextAppConfig });
      }
      showFeedback('success', 'Saved label low-stock notification settings.');
    } catch {
      showFeedback('error', 'Network unavailable — label alert settings could not be saved.');
    } finally {
      setIsSavingAlerts(false);
    }
  };

  const getSpeciesName = (speciesId?: string) => {
    if (!speciesId) return 'All Species (Fallback)';
    return speciesList.find((s) => s.id === speciesId)?.name || speciesId;
  };

  const getListName = (listId?: string) => {
    if (!listId) return null;
    return customLists.find((l) => l.id === listId)?.name || 'Unknown List';
  };

  const getLabelName = (labelTypeId?: string) => {
    if (!labelTypeId) return '—';
    return labelTypes.find((lt) => lt.id === labelTypeId)?.name || 'Unknown Label';
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Auth / Feedback Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-cool-gray-750 pb-4">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <TagIcon className="w-5 h-5 text-cyan-400 shrink-0" />
            <span>Label Settings</span>
          </h3>
          <p className="text-xs text-cool-gray-400 mt-1">
            Configure pre-printed label rolls, butcher and species defaults, processor wastage rates, and low-stock triggers.
          </p>
        </div>
        {isLoginRequiredForWrite && (
          <button
            type="button"
            onClick={() => openAccountModal?.()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Sign in to Edit
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {feedback.authRequired && (
              <button
                type="button"
                onClick={() => openAccountModal?.()}
                className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 font-semibold hover:bg-amber-500/30 whitespace-nowrap"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-cool-gray-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: LABEL TYPES CATALOG                                        */}
      {/* ===================================================================== */}
      <section className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">
              1. Label Types & Roll Specifications
            </h4>
            <p className="text-xs text-cool-gray-400 mt-0.5">
              Define each pre-printed label roll you stock, its roll size, and optional global or Home Base low-stock thresholds.
            </p>
          </div>
          {archivedLabelTypes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowArchivedLabels((v) => !v)}
              className="text-xs text-cool-gray-300 hover:text-white border border-cool-gray-700 bg-cool-gray-850 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0"
            >
              {showArchivedLabels
                ? `Hide Archived (${archivedLabelTypes.length})`
                : `Show Archived (${archivedLabelTypes.length})`}
            </button>
          )}
        </div>

        {/* Create / Edit Label Type Form */}
        <form
          onSubmit={handleSaveLabelType}
          className="bg-cool-gray-850 border border-cool-gray-750 rounded-xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              {editingLabelId ? 'Edit Label Type' : 'Add Label Type'}
            </span>
            {editingLabelId && (
              <button
                type="button"
                onClick={resetLabelTypeForm}
                className="text-xs text-cool-gray-400 hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Label Name *
              </label>
              <input
                type="text"
                value={ltName}
                onChange={(e) => setLtName(e.target.value)}
                placeholder="e.g. Beef Custom 2x4"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Labels per Roll *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={ltRollSize}
                onChange={(e) => setLtRollSize(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Supplier / Print Shop
              </label>
              <input
                type="text"
                value={ltSupplier}
                onChange={(e) => setLtSupplier(e.target.value)}
                placeholder="Optional vendor"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                SKU / Part Number
              </label>
              <input
                type="text"
                value={ltSku}
                onChange={(e) => setLtSku(e.target.value)}
                placeholder="Optional SKU"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Global Low-Stock Threshold (labels)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={ltGlobalThreshold}
                onChange={(e) => setLtGlobalThreshold(e.target.value)}
                placeholder="e.g. 2000"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
              />
              {Number(ltGlobalThreshold) > 0 && Number(ltRollSize) > 0 && (
                <p className="text-[11px] text-cool-gray-400 mt-0.5 font-mono tabular-nums">
                  = {formatRollEquivalent(Number(ltGlobalThreshold), Number(ltRollSize))} across all locations
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Global Restock Custom List
              </label>
              <select
                value={ltGlobalListId}
                onChange={(e) => setLtGlobalListId(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="">None (alerts only)</option>
                {customLists.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Home Reserve Threshold (labels)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={ltHomeThreshold}
                onChange={(e) => setLtHomeThreshold(e.target.value)}
                placeholder="e.g. 1000"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
              />
              {Number(ltHomeThreshold) > 0 && Number(ltRollSize) > 0 && (
                <p className="text-[11px] text-cool-gray-400 mt-0.5 font-mono tabular-nums">
                  = {formatRollEquivalent(Number(ltHomeThreshold), Number(ltRollSize))} at Home Base
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Home Reserve Custom List
              </label>
              <select
                value={ltHomeListId}
                onChange={(e) => setLtHomeListId(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="">None (alerts only)</option>
                {customLists.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Notes
              </label>
              <input
                type="text"
                value={ltNotes}
                onChange={(e) => setLtNotes(e.target.value)}
                placeholder="Core size, finish, printer compatibility, or reorder lead time..."
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Color Marker
              </label>
              <div className="flex items-center gap-1.5 py-1">
                {LABEL_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    title={preset.label}
                    onClick={() => setLtColor(preset.value)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      ltColor === preset.value
                        ? 'border-white scale-110'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: preset.value }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-cool-gray-800">
            <label className="inline-flex items-center gap-2 text-xs text-cool-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={ltAutoRemove}
                onChange={(e) => setLtAutoRemove(e.target.checked)}
                className="rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500"
              />
              Auto-remove from Custom List once stock rises above threshold
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {editingLabelId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {editingLabelId ? 'Update Label Type' : 'Add Label Type'}
            </button>
          </div>
        </form>

        {/* Existing Label Types List */}
        {activeLabelTypes.length === 0 && (!showArchivedLabels || archivedLabelTypes.length === 0) ? (
          <div className="text-center py-6 text-xs text-cool-gray-400 border border-dashed border-cool-gray-750 rounded-xl">
            No label types configured yet. Create your first label roll above (e.g. Beef 2×4, Pork Custom, Farm Brand).
          </div>
        ) : (
          <div className="divide-y divide-cool-gray-800 border border-cool-gray-750 rounded-xl overflow-hidden bg-cool-gray-850/60">
            {[...activeLabelTypes, ...(showArchivedLabels ? archivedLabelTypes : [])].map((lt) => (
              <div
                key={lt.id}
                className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  lt.isArchived ? 'opacity-65' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: lt.color || '#06b6d4' }}
                    />
                    <span className="text-sm font-semibold text-white">{lt.name}</span>
                    {lt.isArchived && (
                      <span className="text-[11px] text-amber-400 font-medium">Archived</span>
                    )}
                    <span className="text-xs text-cool-gray-400 font-mono tabular-nums">
                      · {formatLabelCount(lt.rollSize)} labels/roll
                    </span>
                    {lt.supplier && (
                      <span className="text-xs text-cool-gray-400">· {lt.supplier}</span>
                    )}
                    {lt.sku && (
                      <span className="text-xs text-cool-gray-500 font-mono">· {lt.sku}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-cool-gray-400">
                    <span>
                      Global alert:{' '}
                      <span className="text-cool-gray-200 font-mono tabular-nums">
                        {lt.globalLowStockThreshold
                          ? `≤ ${formatLabelCount(lt.globalLowStockThreshold)} (${formatRollEquivalent(lt.globalLowStockThreshold, lt.rollSize)})`
                          : 'Off'}
                      </span>
                      {lt.restockListId && ` → ${getListName(lt.restockListId)}`}
                    </span>
                    <span>·</span>
                    <span>
                      Home reserve:{' '}
                      <span className="text-cool-gray-200 font-mono tabular-nums">
                        {lt.homeLowStockThreshold
                          ? `≤ ${formatLabelCount(lt.homeLowStockThreshold)} (${formatRollEquivalent(lt.homeLowStockThreshold, lt.rollSize)})`
                          : 'Off'}
                      </span>
                      {lt.homeRestockListId && ` → ${getListName(lt.homeRestockListId)}`}
                    </span>
                  </div>
                  {lt.notes && (
                    <p className="text-[11px] text-cool-gray-500 truncate">{lt.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditLabelType(lt)}
                    className="px-2.5 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 text-xs text-cool-gray-200 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveLabelType(lt)}
                    className="px-2.5 py-1.5 rounded-lg bg-cool-gray-800 hover:bg-cool-gray-700 border border-cool-gray-700 text-xs text-cool-gray-300 inline-flex items-center gap-1 whitespace-nowrap"
                    title={lt.isArchived ? 'Restore label type' : 'Archive label type'}
                  >
                    {lt.isArchived ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" /> Archive
                      </>
                    )}
                  </button>
                  {confirmDeleteLabelId === lt.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteLabelType(lt)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs text-white font-semibold whitespace-nowrap"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLabelId(null)}
                        className="px-2 py-1.5 rounded-lg bg-cool-gray-800 text-xs text-cool-gray-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLabelId(lt.id)}
                      className="p-1.5 rounded-lg bg-cool-gray-800 hover:bg-rose-950/60 border border-cool-gray-700 hover:border-rose-500/40 text-cool-gray-400 hover:text-rose-300"
                      title="Delete label type"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: BUTCHER × SPECIES DEFAULT LABELS                           */}
      {/* ===================================================================== */}
      <section className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">
              2. Butcher & Species Default Labels
            </h4>
            <p className="text-xs text-cool-gray-400 mt-0.5">
              Automatically pre-select custom labels when receiving a butcher order. Species-specific rules override the butcher-wide fallback.
            </p>
          </div>
          {processorLocations.length === 0 && onNavigateToLocations && (
            <button
              type="button"
              onClick={onNavigateToLocations}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline whitespace-nowrap"
            >
              Add Processor Locations →
            </button>
          )}
        </div>

        <form
          onSubmit={handleSaveDefaultRule}
          className="bg-cool-gray-850 border border-cool-gray-750 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
              Processor / Butcher *
            </label>
            <select
              value={defLocationId}
              onChange={(e) => setDefLocationId(e.target.value)}
              className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              required
            >
              <option value="">Select processor...</option>
              {processorLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
              Species Scope
            </label>
            <select
              value={defSpeciesId}
              onChange={(e) => setDefSpeciesId(e.target.value)}
              className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="">All Species (Butcher Fallback)</option>
              {speciesList.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
              Default Behavior
            </label>
            <select
              value={defUseCustom ? 'custom' : 'standard'}
              onChange={(e) => setDefUseCustom(e.target.value === 'custom')}
              className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="custom">Use Custom Label</option>
              <option value="standard">Butcher Standard (No Custom Label)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
              Default Label Type
            </label>
            <select
              value={defLabelTypeId}
              onChange={(e) => setDefLabelTypeId(e.target.value)}
              disabled={!defUseCustom}
              className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white disabled:opacity-45 focus:outline-none focus:border-cyan-500"
            >
              <option value="">Select label...</option>
              {activeLabelTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" /> Save Default
            </button>
          </div>
        </form>

        {(state.labelDefaults || []).length === 0 ? (
          <div className="text-center py-5 text-xs text-cool-gray-400 border border-dashed border-cool-gray-750 rounded-xl">
            No butcher default rules yet. Orders will default to no custom label until configured or toggled per order.
          </div>
        ) : (
          <div className="overflow-x-auto border border-cool-gray-750 rounded-xl bg-cool-gray-850/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-cool-gray-750 text-[11px] uppercase tracking-wider text-cool-gray-400 bg-cool-gray-900/70">
                <tr>
                  <th className="py-2.5 px-3.5">Processor</th>
                  <th className="py-2.5 px-3.5">Species</th>
                  <th className="py-2.5 px-3.5">Default Setting</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cool-gray-800">
                {(state.labelDefaults || []).map((rule) => (
                  <tr key={rule.id} className="hover:bg-cool-gray-800/40">
                    <td className="py-2.5 px-3.5 font-medium text-white">
                      {getLocationDisplayName(rule.locationId, state.locations)}
                    </td>
                    <td className="py-2.5 px-3.5 text-cool-gray-300">
                      {getSpeciesName(rule.speciesId)}
                    </td>
                    <td className="py-2.5 px-3.5">
                      {rule.useCustomLabels ? (
                        <span className="text-cyan-300 font-medium">
                          {getLabelName(rule.labelTypeId)}
                        </span>
                      ) : (
                        <span className="text-cool-gray-400">Butcher Standard (No Custom Label)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditDefaultRule(rule)}
                        className="text-cool-gray-300 hover:text-white mr-3"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDefaultRule(rule.id)}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: PROCESSOR × LABEL WASTAGE & THRESHOLD RULES                */}
      {/* ===================================================================== */}
      <section className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-4 sm:p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
            <span>3. Processor Wastage Rates & On-Site Low-Stock Rules</span>
          </h4>
          <p className="text-xs text-cool-gray-400 mt-0.5">
            Set either a percentage waste rate or a fixed waste count per order for each processor and label pair, plus optional on-site restock list triggers.
          </p>
        </div>

        <form
          onSubmit={handleSaveProcessorConfig}
          className="bg-cool-gray-850 border border-cool-gray-750 rounded-xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Label Type *
              </label>
              <select
                value={cfgLabelTypeId}
                onChange={(e) => setCfgLabelTypeId(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                required
              >
                <option value="">Select label...</option>
                {activeLabelTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Processor / Butcher *
              </label>
              <select
                value={cfgLocationId}
                onChange={(e) => setCfgLocationId(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
                required
              >
                <option value="">Select processor...</option>
                {processorLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Wastage Mode
              </label>
              <div className="grid grid-cols-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setCfgWasteMode('percentage')}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    cfgWasteMode === 'percentage'
                      ? 'bg-cyan-600 text-white'
                      : 'text-cool-gray-400 hover:text-white'
                  }`}
                >
                  % of Pkgs
                </button>
                <button
                  type="button"
                  onClick={() => setCfgWasteMode('fixed')}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    cfgWasteMode === 'fixed'
                      ? 'bg-cyan-600 text-white'
                      : 'text-cool-gray-400 hover:text-white'
                  }`}
                >
                  Fixed / Order
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                {cfgWasteMode === 'percentage' ? 'Waste Percentage (%)' : 'Fixed Waste (labels / order)'}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  step={cfgWasteMode === 'percentage' ? 'any' : '1'}
                  value={cfgWasteValue}
                  onChange={(e) => setCfgWasteValue(e.target.value)}
                  className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
                />
                {cfgWasteMode === 'percentage' && (
                  <Percent className="w-3.5 h-3.5 text-cool-gray-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Processor Low-Stock Threshold (labels)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={cfgLowThreshold}
                onChange={(e) => setCfgLowThreshold(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white font-mono tabular-nums focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Auto-Add to Custom List When Low
              </label>
              <select
                value={cfgRestockListId}
                onChange={(e) => setCfgRestockListId(e.target.value)}
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="">None (alerts only)</option>
                {customLists.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Notes
              </label>
              <input
                type="text"
                value={cfgNotes}
                onChange={(e) => setCfgNotes(e.target.value)}
                placeholder="e.g. Leader tape & printer feed waste"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-cool-gray-800">
            <label className="inline-flex items-center gap-2 text-xs text-cool-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfgAutoRemove}
                onChange={(e) => setCfgAutoRemove(e.target.checked)}
                className="rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500"
              />
              Auto-remove from Custom List after replenishment
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" /> Save Processor Rule
            </button>
          </div>
        </form>

        {(state.labelProcessorConfigs || []).length === 0 ? (
          <div className="text-center py-5 text-xs text-cool-gray-400 border border-dashed border-cool-gray-750 rounded-xl">
            No processor wastage rules configured yet. Unconfigured pairs default to 0 waste until calibrated or configured here.
          </div>
        ) : (
          <div className="overflow-x-auto border border-cool-gray-750 rounded-xl bg-cool-gray-850/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-cool-gray-750 text-[11px] uppercase tracking-wider text-cool-gray-400 bg-cool-gray-900/70">
                <tr>
                  <th className="py-2.5 px-3.5">Processor</th>
                  <th className="py-2.5 px-3.5">Label Type</th>
                  <th className="py-2.5 px-3.5">Wastage Rule</th>
                  <th className="py-2.5 px-3.5">Low-Stock Trigger</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cool-gray-800">
                {(state.labelProcessorConfigs || []).map((cfg) => (
                  <tr key={cfg.id} className="hover:bg-cool-gray-800/40">
                    <td className="py-2.5 px-3.5 font-medium text-white">
                      {getLocationDisplayName(cfg.locationId, state.locations)}
                    </td>
                    <td className="py-2.5 px-3.5 text-cool-gray-200">
                      {getLabelName(cfg.labelTypeId)}
                    </td>
                    <td className="py-2.5 px-3.5 font-mono tabular-nums text-cyan-300">
                      {cfg.wasteMode === 'percentage'
                        ? `${cfg.wasteValue}% of packages`
                        : `${cfg.wasteValue} labels / order`}
                    </td>
                    <td className="py-2.5 px-3.5 text-cool-gray-300">
                      <span className="font-mono tabular-nums">
                        {cfg.lowStockThreshold
                          ? `≤ ${formatLabelCount(cfg.lowStockThreshold)}`
                          : 'Off'}
                      </span>
                      {cfg.restockListId && (
                        <span className="text-cool-gray-400">
                          {' '}
                          · {getListName(cfg.restockListId)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditProcessorConfig(cfg)}
                        className="text-cool-gray-300 hover:text-white mr-3"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProcessorConfig(cfg.id)}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: SYSTEM-WIDE LOW-STOCK ALERT NOTIFICATIONS                  */}
      {/* ===================================================================== */}
      <section className="bg-cool-gray-900 border border-cool-gray-750 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-400" />
              <span>4. Label Low-Stock Alert Notifications</span>
            </h4>
            <p className="text-xs text-cool-gray-400 mt-0.5">
              Send alerts through your Notification Center channels whenever a label drops to or below its configured threshold.
            </p>
          </div>
          {onNavigateToNotifications && (
            <button
              type="button"
              onClick={onNavigateToNotifications}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline whitespace-nowrap"
            >
              Manage Delivery Channels →
            </button>
          )}
        </div>

        <div className="bg-cool-gray-850 border border-cool-gray-750 rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="flex items-start gap-2.5 text-xs text-cool-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alertDraft.enabled}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                }
                className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500"
              />
              <span>
                <strong className="block text-white">Enable Immediate Label Alerts</strong>
                <span className="text-cool-gray-400">
                  Fire when stock crosses from healthy into low stock
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-cool-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alertDraft.notifyOnGlobalLow}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, notifyOnGlobalLow: e.target.checked }))
                }
                disabled={!alertDraft.enabled}
                className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-45"
              />
              <span>
                <strong className="block text-white">Global Low-Stock Alerts</strong>
                <span className="text-cool-gray-400">
                  Reorder from print shop across all locations
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-cool-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alertDraft.notifyOnHomeLow}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, notifyOnHomeLow: e.target.checked }))
                }
                disabled={!alertDraft.enabled}
                className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-45"
              />
              <span>
                <strong className="block text-white">Home Base Reserve Alerts</strong>
                <span className="text-cool-gray-400">
                  Alert when your on-hand home rolls run low
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-cool-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alertDraft.notifyOnLocationLow}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, notifyOnLocationLow: e.target.checked }))
                }
                disabled={!alertDraft.enabled}
                className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-45"
              />
              <span>
                <strong className="block text-white">Per-Processor Alerts</strong>
                <span className="text-cool-gray-400">
                  Alert when a specific butcher needs more rolls
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-cool-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={alertDraft.includeInDailyDigest}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, includeInDailyDigest: e.target.checked }))
                }
                className="mt-0.5 rounded border-cool-gray-600 bg-cool-gray-900 text-cyan-500 focus:ring-cyan-500"
              />
              <span>
                <strong className="block text-white">Include in Daily Digest</strong>
                <span className="text-cool-gray-400">
                  Append active low-stock labels to scheduled digests
                </span>
              </span>
            </label>
          </div>

          <div className="border-t border-cool-gray-800 pt-3 space-y-2">
            <label className="block text-[11px] font-medium text-cool-gray-300">
              Delivery Channels (leave unchecked to use all enabled channels)
            </label>
            {channels.length === 0 ? (
              <p className="text-xs text-cool-gray-500">
                No notification channels configured yet. Configure Email, Webhook, or In-App channels in Notification Center.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {channels.map((ch) => {
                  const selected = alertDraft.channelIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleAlertChannel(ch.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-cyan-600/20 border-cyan-500 text-cyan-200'
                          : 'bg-cool-gray-900 border-cool-gray-700 text-cool-gray-300 hover:border-cool-gray-500'
                      }`}
                    >
                      {ch.name} · {getChannelTypeLabel(ch.type)}
                      {!ch.enabled ? ' (Disabled)' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
            <div className="flex-1 max-w-md">
              <label className="block text-[11px] font-medium text-cool-gray-300 mb-1">
                Optional Email Recipient Override
              </label>
              <input
                type="text"
                value={alertDraft.recipientOverride || ''}
                onChange={(e) =>
                  setAlertDraft((prev) => ({ ...prev, recipientOverride: e.target.value }))
                }
                placeholder="Leave blank to use channel default recipients"
                className="w-full px-3 py-2 bg-cool-gray-900 border border-cool-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveAlertSettings}
              disabled={isSavingAlerts}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {isSavingAlerts ? 'Saving...' : 'Save Alert Settings'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
