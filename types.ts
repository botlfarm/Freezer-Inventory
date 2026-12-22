// Application state & domain types
export interface Freezer {
  id:string;
  name: string;
  isSpecial?: boolean;
  isLooseOnly?: boolean;
  /** @deprecated Legacy in-memory / backward compatibility flag; pallets are stored in dedicated pallets table */
  isPallet?: boolean;
}

export interface ContainerTemplate {
  id: string;
  name: string;
  icon: string;
  imageUrl?: string;
  createdAt?: string;
}

export interface Container {
  id: string;
  name: string;
  freezerId?: string; // Optional: A container without a freezerId is "unplaced"
  templateId?: string; // Optional: Link to a ContainerTemplate catalog definition
  imageUrl?: string;
  deleteOnEmpty?: boolean;
  icon: string;
  isBox?: boolean;
  color?: string;
  isArchived?: boolean;
}

export interface Product {
  id: string;
  name: string;
  primaryCategory: string;
  subCategory: string;
  primalId?: string;
  imageUrl?: string;
  productNumbers?: string[];
  barcode?: string;
  salePrice?: number;
  salePriceUnit?: 'lb' | 'package';
  listThresholds?: { [listId: string]: number };
  listControlSources?: { [listId: string]: ControlSourceType };
  defaultTagIds?: string[];
  listActive?: { [listId: string]: boolean };
  listNotes?: { [listId: string]: string };
  isArchived?: boolean;
}


export interface AppPallet {
  id: string; // Used as the pallet name string
  notes?: string;
  storageLocationId?: string;
  tagIds?: string[];
  isArchived?: boolean;
}

export interface AppBox {
  id: string; // Used as the box name string
  palletId?: string;
  notes?: string;
  tagIds?: string[];
  isArchived?: boolean;
}

export interface OffSiteEntry {
  id: string;
  serial: string;
  cuts?: string;
  originalCutName?: string;
  productId?: string;
    packDate?: string;
  lot?: string;
  pieces: number;
  netWeight: number;
    box?: string;
  /** @deprecated Legacy field - movement destinations are stored in movementOrders */
  moveTo?: string;
  currentLocation?: string; // Pallet e.g. "P3-03262026", "Home", etc.
  pallet?: string; // Explicit Pallet name
  location?: string; // Registered location in catalogue
  notes?: string;
  boxNotes?: string;
  sourceLocation?: string; // Supplier / butcher of origin
  storageLocationId?: string; // Links this entry (and its parent pallet) to a specific AppLocation
  tagIds?: string[];
  historical?: boolean;
  orderId?: string;
  importedToOffSite?: boolean;
  archived?: boolean;
  staged?: boolean;
  wrongLabel?: string;
  isWrongLabel?: boolean;
  wrongLabelOriginal?: string;
}

export type ButcherRecord = OffSiteEntry;

export interface MeatCut {
  id: string;
  productId: string;
  quantity: number;
  containerId: string;
  notes?: string;
  tagIds?: string[];
  originalCutName?: string;
  wrongLabel?: string;
  isWrongLabel?: boolean;
  wrongLabelOriginal?: string;
  serial?: string;
  lot?: string;
  packDate?: string;
  weight?: number;
}

export type HistoryScope = 'onsite' | 'offsite' | 'butcher' | 'system';

export type HistoryUndoMode = 'standard' | 'order_revert' | 'audit_only';

export interface HistoryItemDetail {
  id?: string;
  serial?: string;
  cut: string;
  box?: string;
  pallet?: string;
  location?: string;
  pieces?: number;
  weight?: number;
  note?: string;
  action?: string;
}

export interface HistoryEntryDetails {
  actionType?: string;
  undoMode?: HistoryUndoMode;
  relatedOrderId?: string;
  orderNumber?: string;
  orderName?: string;
  locationName?: string;
  palletName?: string;
  itemCount?: number;
  totalPieces?: number;
  totalWeight?: number;
  changedFields?: string[];
  items?: HistoryItemDetail[];
  truncatedCount?: number;
}

export interface HistoryEntry {
  id: string;
  timestamp: string; // ISO string
  description: string;
  targetId: string; // ID of MeatCut, Container, OffSiteEntry, ButcherOrder, MovementOrder, etc.
  user?: string;
  clientDevice?: string; // e.g. "Desktop Browser", "Mobile Browser", "HA Companion App"
  clientInfo?: string;   // detailed client/OS/browser string e.g. "Desktop Browser (Chrome / macOS)"
  undoData?: any;
  scope?: HistoryScope;
  details?: HistoryEntryDetails;
}

export interface Category {
  id: string;
  name: string;
  type: 'primary' | 'sub';
  parentPrimary?: string; // used if type === 'sub'
  icon?: string;
}

export type SpeciesPrimalType = 'species' | 'primal';

export interface SpeciesPrimal {
  id: string;
  name: string;
  type: SpeciesPrimalType;
  parentSpeciesId?: string; // Required when type === 'primal', referencing a species row's id
  icon?: string;
  description?: string;
  sortOrder?: number;
}

export interface Tag {
  id: string;
  name: string;
  description?: string;
  color?: string;
  textColor?: string;
  excludeFromDisplayRestock?: boolean;
  prioritizeItem?: boolean;
}

export interface AppLocation {
  id: string;
  name: string;
  address?: string;
  contact?: string;
  notes?: string;
  isHome: boolean;
  type: 'storage' | 'delivery_pickup';
  hasPallets?: boolean;
}

export type ControlSourceType =
  | 'onsite_count'
  | 'onsite_weight'
  | 'offsite_count'
  | 'offsite_weight'
  | 'total_count'
  | 'total_weight';

export type NotificationChannelType = 'smtp_email' | 'webhook' | 'in_app';

export interface NotificationChannelConfig {
  // SMTP Email settings
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  smtpTo?: string;
  smtpSecure?: boolean;
  // Webhook settings
  webhookUrl?: string;
  webhookHeaders?: Record<string, string>;
  // Extensible extra gateway properties
  [key: string]: any;
}

export interface NotificationChannel {
  id: string;
  name: string;
  type: NotificationChannelType;
  enabled: boolean;
  config: NotificationChannelConfig;
  createdAt?: string;
  updatedAt?: string;
  lastTestedAt?: string;
  lastTestStatus?: 'success' | 'failed';
}

export interface NotificationSystemRoutes {
  pinResetChannelIds?: string[];
  systemAlertChannelIds?: string[];
}

export type ListDailyDigestMode = 'none' | 'combined' | 'separate';

export interface ListCustomSchedule {
  enabled: boolean;
  cadence: 'daily' | 'weekly' | 'interval';
  time?: string; // HH:mm
  daysOfWeek?: number[]; // 0 (Sun) .. 6 (Sat)
  intervalHours?: number; // e.g. 1, 2, 4, 6, 12
  channelIds?: string[]; // Optional override; falls back to list notificationChannelIds
  lastSentAt?: string;
}

export interface ListImmediateTriggers {
  enabled: boolean;
  onItemAdded?: boolean;
  onThresholdBreach?: boolean;
  channelIds?: string[]; // Optional override; falls back to list notificationChannelIds
  lastTriggeredAt?: string;
}

export type CustomListItemKind = 'product' | 'label';

export type LabelRestockScope = 'global' | 'home' | 'processor';

export interface CustomListItem {
  productId: string;
  itemKind?: CustomListItemKind;
  labelTypeId?: string;
  locationId?: string;
  labelScope?: LabelRestockScope;
  notes?: string;
  addedAt?: string;
  notifyEnabled?: boolean;
  controlSource?: ControlSourceType;
  threshold?: number;
}

export interface CustomList {
  id: string;
  name: string;
  description: string;
  allowNotes: boolean;
  isInventoryControlled: boolean;
  controlType?: 'auto' | 'prompt';
  controlCondition?: 'min' | 'max';
  items: CustomListItem[];
  notificationEnabled?: boolean;
  notificationType?: 'all_items' | 'newly_added_only' | 'item_specific' | 'threshold_breaches';
  notificationChannelIds?: string[];
  notificationRecipientOverride?: string;
  notificationDailyDigestMode?: ListDailyDigestMode;
  notificationDigestChannelIds?: string[];
  notificationCustomSchedule?: ListCustomSchedule;
  notificationImmediate?: ListImmediateTriggers;
  lastNotifiedAt?: string;
}

export interface NotificationSettings {
  id: string;
  digestEnabled: boolean;
  digestMode: 'combined' | 'individual';
  digestTime: string;
  timezone?: string;
  method: 'ha_persistent' | 'ha_notify' | 'smtp_email' | 'webhook' | 'in_app';
  defaultChannelIds?: string[];
  systemRoutes?: NotificationSystemRoutes;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  smtpTo?: string;
  smtpSecure?: boolean;
  webhookUrl?: string;
  haNotifyService?: string;
  haUrl?: string;
  haToken?: string;
  lastDigestSentAt?: string;
}

export interface NotificationLog {
  id: string;
  sentAt: string;
  title: string;
  message: string;
  method: string;
  status: 'success' | 'failed';
  error?: string;
  channelId?: string;
  channelName?: string;
  eventSource?: string;
  listId?: string;
  listName?: string;
}


export interface MovementItem {
  entryId: string;
  targetLocation: string; 
  actualLocation?: string; 
  originalLocation?: string;
  originalCurrentLocation?: string;
}

export interface MovementDestination {
  id: string; // Unique identifier (e.g. locationId + palletName)
  locationId: string;
  locationName: string;
  palletName?: string;
}

export interface MovementOrder {
  id: string;
  name: string;
  description?: string;
  date: string;
  status: 'planning' | 'finalized' | 'completed';
  palletsInPlay: string[];
  locationsInPlay: string[];
  targetDestinations?: MovementDestination[];
  moves: MovementItem[];
  executedAt?: string;
  originalEntries?: OffSiteEntry[];
  pickedBoxIds?: string[];
  deliveredBoxIds?: string[];
  pickedItemIds?: string[];
  deliveredItemIds?: string[];
  flags?: Record<string, string>;
  confirmedPallets?: string[];
  confirmedMoveEntryIds?: string[];
}

export interface ButcherOrderDocument {
  id: string;
  name: string;
  url: string;
  typeId?: string;
  provider?: 'nextcloud' | 'google_docs' | 'link' | string;
  size?: number;
  mimeType?: string;
  updatedAt?: string;
}

export type ButcherTagWeightCheckMode =
  | 'normal'
  | 'separate_baseline'
  | 'exclude_from_baseline';

export interface ButcherOrderTag {
  id: string;
  name: string;
  description?: string;
  color?: string;
  weightCheckMode: ButcherTagWeightCheckMode;
}

export interface ButcherDocumentLinkType {
  id: string;
  name: string;
}

export interface NextcloudFileItem {
  name: string;
  path: string;
  href: string;
  isDirectory: boolean;
  size: number;
  lastModified?: string;
  contentType?: string;
}

export interface NextcloudConnectorStatus {
  enabled: boolean;
  configured: boolean;
  url?: string;
  username?: string;
  defaultFolder?: string;
  lastTested?: string;
  testStatus?: 'success' | 'failed' | 'idle';
  testMessage?: string;
  quota?: string;
}

export interface GoogleConnectorStatus {
  enabled: boolean;
  configured: boolean;
  apiKey?: string;
  clientId?: string;
  defaultSheetUrl?: string;
}

export interface ConnectorsConfigStatus {
  nextcloud: NextcloudConnectorStatus;
  google: GoogleConnectorStatus;
}

export type ButcherWeightField = 'liveWeight' | 'hotWeight' | 'coldWeight' | 'packagedWeight';

export type ButcherWeightAnomalyStatus = 'flagged' | 'dismissed';

export interface ButcherWeightAnomalyFlag {
  status: ButcherWeightAnomalyStatus;
  reason?: string;
  flaggedAt?: string;
  autoDetected?: boolean;
}

export type ButcherWeightAnomaliesMap = Partial<Record<ButcherWeightField, ButcherWeightAnomalyFlag>>;

export interface ButcherEstimatedWeights {
  liveWeight?: number;
  hotWeight?: number;
  coldWeight?: number;
  packagedWeight?: number;
  note?: string;
  updatedAt?: string;
}

export type ButcherReportMode = 'actuals' | 'estimates' | 'exclude_flagged';

export type ButcherBaselineGroupingMode = 'species' | 'species_and_butcher';

export type LabelWasteMode = 'percentage' | 'fixed';

export type LabelTransactionType =
  | 'receive_rolls'
  | 'transfer_out'
  | 'transfer_in'
  | 'order_consumption'
  | 'onsite_usage'
  | 'manual_adjustment'
  | 'zero_out_reconcile';

export interface LabelType {
  id: string;
  name: string;
  rollSize: number;
  supplier?: string;
  sku?: string;
  color?: string;
  notes?: string;
  globalLowStockThreshold?: number;
  homeLowStockThreshold?: number;
  restockListId?: string;
  homeRestockListId?: string;
  autoRemoveFromList?: boolean;
  isArchived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LabelProcessorConfig {
  id: string;
  labelTypeId: string;
  locationId: string;
  wasteMode: LabelWasteMode;
  wasteValue: number;
  lowStockThreshold?: number;
  restockListId?: string;
  autoRemoveFromList?: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface LabelDefaultRule {
  id: string;
  locationId: string;
  speciesId?: string;
  useCustomLabels: boolean;
  labelTypeId?: string;
  updatedAt?: string;
}

export interface LabelBalance {
  id: string;
  labelTypeId: string;
  locationId: string;
  quantityLabels: number;
  lastReconciledAt?: string;
  updatedAt?: string;
}

export interface LabelTransaction {
  id: string;
  labelTypeId: string;
  locationId: string;
  counterpartyLocationId?: string;
  type: LabelTransactionType;
  quantityDelta: number;
  rollsDelta?: number;
  rollSizeSnapshot: number;
  orderId?: string;
  packageCount?: number;
  wasteCount?: number;
  wasteMode?: LabelWasteMode;
  wasteValue?: number;
  balanceAfter: number;
  notes?: string;
  createdAt: string;
  createdBy?: string;
}

export interface ButcherLabelAlertSettings {
  enabled: boolean;
  notifyOnGlobalLow: boolean;
  notifyOnHomeLow: boolean;
  notifyOnLocationLow: boolean;
  includeInDailyDigest: boolean;
  channelIds: string[];
  recipientOverride?: string;
}

export interface ButcherOrder {
  id: string;
  orderNumber: string;
  species: string;
  speciesId?: string;
  killDate?: string;
  pickupDate?: string;
  birthDate?: string;
  notes?: string;
  animalCount?: number;
  liveWeight: number;
  hotWeight: number;
  coldWeight: number;
  locationId?: string;
  targetLocation?: string;
  targetPallet?: string;
  pallet?: string;
  createdAt: number;
  documents?: ButcherOrderDocument[];
  butcherFee?: number;
  weightAnomalies?: ButcherWeightAnomaliesMap;
  estimatedWeights?: ButcherEstimatedWeights;
  reviewIgnoredFields?: string[];
  tagIds?: string[];
  auditClosed?: boolean;
  auditClosedAt?: string;
  useCustomLabels?: boolean;
  labelTypeId?: string;
  labelPackagesCount?: number;
  labelWasteCount?: number;
  labelTotalDeducted?: number;
}


export interface UndoSqlJournalEntry {
  id: string;
  historyId: string;
  description?: string;
  inverseOps: string;
  createdAt: string;
}

export interface AppConfigItem {
  key: string;
  value: string;
  updatedAt?: string;
}

export interface VoiceDictionaryBundleItem {
  productId: string;
  quantity: number;
}

export interface VoiceDictionaryEntry {
  id: string;
  spokenPhrase: string;
  targetType: VoiceDictionaryTargetType;
  targetId?: string;
  replacementText?: string;
  bundleItems?: VoiceDictionaryBundleItem[];
  notes?: string;
  createdAt?: string;
}

export type VoiceDictionaryTargetType = 'product' | 'bundle' | 'container' | 'freezer' | 'command' | 'phrase';

export type InventoryState = {
  freezers: Freezer[];
  containers: Container[];
  containerTemplates?: ContainerTemplate[];
  products: Product[];
  meatCuts: MeatCut[];
  history: HistoryEntry[];
  offSiteEntries?: OffSiteEntry[];
  pallets?: AppPallet[];
  boxes?: AppBox[];
  butcherOrders?: ButcherOrder[];
  butcherRecords?: ButcherRecord[];
  categories?: Category[];
  speciesPrimals?: SpeciesPrimal[];
  customLists?: CustomList[];
  tags?: Tag[];
  locations?: AppLocation[];
  movementOrders?: MovementOrder[];
  voiceDictionary?: VoiceDictionaryEntry[];
  previousState?: InventoryState; // For undo functionality
  isDemoMode?: boolean;
  isPreviewMode?: boolean;
  previewBackupFilename?: string;
  notificationChannels?: NotificationChannel[];
  notificationSettings?: NotificationSettings[];
  notificationLogs?: NotificationLog[];
  appConfig?: AppConfigItem[];
  pwaDevices?: PwaDevice[];
  undoJournal?: UndoSqlJournalEntry[];
  labelTypes?: LabelType[];
  labelProcessorConfigs?: LabelProcessorConfig[];
  labelDefaults?: LabelDefaultRule[];
  labelBalances?: LabelBalance[];
  labelTransactions?: LabelTransaction[];
};

export type View = 'freezer' | 'product' | 'library' | 'history' | 'reconcile' | 'import' | 'display_case' | 'restock' | 'offsite' | 'butcher_records' | 'traceability' | 'voice';

export type Action =
  | { type: 'ADD_FREEZER'; payload: { name: string; isSpecial?: boolean; isLooseOnly?: boolean; isPallet?: boolean } }
  | { type: 'EDIT_FREEZER'; payload: { id: string; name: string; isSpecial?: boolean; isLooseOnly?: boolean; isPallet?: boolean } }
  | { type: 'DELETE_FREEZER'; payload: { id: string } }
  | { type: 'ADD_CONTAINER'; payload: { id?: string; name: string; freezerId?: string; templateId?: string; imageUrl?: string; deleteOnEmpty?: boolean; icon: string; } }
  | { type: 'ADD_CONTAINER_TEMPLATE'; payload: { id?: string; name: string; icon: string; imageUrl?: string } }
  | { type: 'EDIT_CONTAINER_TEMPLATE'; payload: { id: string; updates: Partial<Omit<ContainerTemplate, 'id'>> } }
  | { type: 'DELETE_CONTAINER_TEMPLATE'; payload: { id: string } }
  | { type: 'TOGGLE_CONTAINER_ARCHIVED'; payload: { containerId: string; isArchived: boolean } }
  | { type: 'ADD_PRODUCT'; payload: { product: Product } }
  | { type: 'EDIT_PRODUCT'; payload: { productId: string; updates: Partial<Omit<Product, 'id'>> } }
  | { type: 'ADD_MEAT_CUT'; payload: { id?: string; productId: string; quantity: number; containerId: string; notes?: string; tagIds?: string[]; originalCutName?: string; } }
  | { type: 'BATCH_UPDATE_MEAT_QUANTITY'; payload: { updates: Record<string, number> } }
  | { type: 'UPDATE_MEAT_QUANTITY'; payload: { meatCutId: string; newQuantity: number } }
  | { type: 'UPDATE_MEAT_NOTES'; payload: { meatCutId: string; notes: string; originalCutName?: string } }
  | { type: 'TOGGLE_MEAT_TAG'; payload: { meatCutId: string; tagId: string } }
  | { type: 'TOGGLE_OFFSITE_ENTRY_TAG'; payload: { entryId: string; tagId: string } }
  | { type: 'CLEAR_OFFSITE_ENTRY_TAGS'; payload: { entryId: string } }
  | { type: 'ADD_TAG'; payload: { tag: Tag } }
  | { type: 'EDIT_TAG'; payload: { tagId: string; updates: Partial<Omit<Tag, 'id'>> } }
  | { type: 'DELETE_TAG'; payload: { tagId: string } }
  | { type: 'ADD_LOCATION'; payload: { id?: string; name: string; address?: string; contact?: string; notes?: string; isHome: boolean; type: 'storage' | 'delivery_pickup' } }
  | { type: 'EDIT_LOCATION'; payload: { locationId: string; updates: Partial<Omit<AppLocation, 'id'>> } }
  | { type: 'DELETE_LOCATION'; payload: { locationId: string } }
  | { type: 'SET_HOME_LOCATION'; payload: { locationId: string } }
  | { type: 'EDIT_NOTE'; payload: { meatCutId: string; initialNotes: string } }
  | { type: 'RECONCILE_QUANTITIES'; payload: { updates: Array<{ meatCutId: string; newQuantity: number }> } }
  | { type: 'MOVE_MEAT_QUANTITY'; payload: { meatCutId: string; newContainerId: string; quantity: number; sourceContainerId: string; productId?: string; } }
  | { type: 'MOVE_CONTAINER'; payload: { containerId: string; newFreezerId?: string; emptyCuts?: boolean; deleteCuts?: boolean } }
  | { type: 'DELETE_CONTAINER'; payload: { containerId: string } }
  | { type: 'DELETE_PRODUCT'; payload: { productId: string } }
  | { type: 'BULK_DELETE_PRODUCTS'; payload: { productIds: string[] } }
  | { type: 'BULK_EDIT_PRODUCTS'; payload: { productIds: string[]; updates: { primaryCategory?: string; subCategory?: string; primalId?: string | null; defaultTagIds?: string[]; defaultTagsMode?: 'append' | 'replace'; isArchived?: boolean } } }
  | { type: 'DELETE_CATEGORY'; payload: { name: string; type: 'primary' | 'sub'; parentPrimary?: string } }
  | { type: 'ADD_SPECIES_PRIMAL'; payload: { entry: SpeciesPrimal } }
  | { type: 'EDIT_SPECIES_PRIMAL'; payload: { id: string; updates: Partial<Omit<SpeciesPrimal, 'id' | 'type'>> } }
  | { type: 'DELETE_SPECIES_PRIMAL'; payload: { id: string; reassignToPrimalId?: string | null } }
  | { type: 'REORDER_SPECIES_PRIMALS'; payload: { orderedIds: string[]; parentSpeciesId?: string } }
  | { type: 'EDIT_CONTAINER'; payload: { containerId: string; updates: Partial<Omit<Container, 'id' | 'freezerId'>>; applyGlobally?: boolean } }
  | { type: 'BULK_ADD_MEAT_CUTS'; payload: { items: Array<{ productId: string; quantity: number; notes?: string; tagIds?: string[]; originalCutName?: string; }>, containerId: string } }
  | { type: 'RENAME_CATEGORY'; payload: { oldName: string; newName: string; type: 'primary' | 'sub' } }
  | { type: 'UPDATE_CATEGORY_DECORATION'; payload: { name: string; type: 'primary' | 'sub'; parentPrimary?: string; icon?: string } }
  | { type: 'ADD_OFFSITE_ENTRY'; payload: { entry: OffSiteEntry } }
  | { type: 'UPDATE_OFFSITE_ENTRY'; payload: { id: string; updates: Partial<OffSiteEntry> } }
  | { type: 'DELETE_OFFSITE_ENTRY'; payload: { id: string } }
  | { type: 'BULK_DELETE_OFFSITE_ENTRIES'; payload: { ids: string[] } }
  | { type: 'BULK_EDIT_OFFSITE_ENTRIES'; payload: { ids: string[]; updates: Partial<OffSiteEntry> } }
  | { type: 'IMPORT_OFFSITE_ENTRIES'; payload: { entries: OffSiteEntry[]; replaceAll?: boolean } }
  | { type: 'CLEAR_OFFSITE_ENTRIES' }
  | { type: 'ASSIGN_PALLET_LOCATION'; payload: { palletName: string; storageLocationId: string } }
  | { type: 'RENAME_PALLET'; payload: { oldName: string; newName: string } }
  | { type: 'UPDATE_PALLET_NOTES'; payload: { palletId: string; notes: string } }
  | { type: 'MOVE_STAGING_TO_OFFSITE' }
  | { type: 'FINALIZE_OFFSITE_STAGING'; payload: { entries: OffSiteEntry[]; movementOrderName?: string } }
  | { type: 'REPLACE_STATE'; payload: InventoryState }
  | { type: 'SYNC_APP_CONFIG'; payload: AppConfigItem[] }
  | { type: 'ADD_MOVEMENT_ORDER'; payload: { order: MovementOrder } }
  | { type: 'UPDATE_MOVEMENT_ORDER'; payload: { id: string; updates: Partial<MovementOrder> } }
  | { type: 'APPEND_MOVEMENT_ORDER_IDS'; payload: { id: string; pickedBoxIds?: string[]; pickedItemIds?: string[]; deliveredBoxIds?: string[]; deliveredItemIds?: string[] } }
  | { type: 'REMOVE_MOVEMENT_ORDER_IDS'; payload: { id: string; pickedBoxIds?: string[]; pickedItemIds?: string[]; deliveredBoxIds?: string[]; deliveredItemIds?: string[] } }
  | { type: 'DELETE_MOVEMENT_ORDER'; payload: { id: string } }
  | { type: 'EXECUTE_MOVEMENT_ORDER'; payload: { id: string; moveToStaging?: boolean; removeFromInventoryDestIds?: string[]; palletNames?: string[]; destinationIds?: string[]; entryIds?: string[]; } }
  | { type: 'REVERT_MOVEMENT_ORDER'; payload: { id: string; palletNames?: string[]; destinationIds?: string[]; entryIds?: string[]; } }
  | { type: 'UNDO'; payload?: { snapshotId?: string; historyId?: string } }
  | { type: 'REDO' }
  | {
      type: 'ADD_CUSTOM_LIST';
      payload: {
        name: string;
        description: string;
        allowNotes: boolean;
        isInventoryControlled: boolean;
        controlType?: 'auto' | 'prompt';
        controlCondition?: 'min' | 'max';
        notificationEnabled?: boolean;
        notificationType?: 'all_items' | 'newly_added_only' | 'item_specific' | 'threshold_breaches';
        notificationChannelIds?: string[];
        notificationRecipientOverride?: string;
        notificationDailyDigestMode?: ListDailyDigestMode;
        notificationDigestChannelIds?: string[];
        notificationCustomSchedule?: ListCustomSchedule;
        notificationImmediate?: ListImmediateTriggers;
      };
    }
  | { type: 'EDIT_CUSTOM_LIST'; payload: { listId: string; updates: Partial<Omit<CustomList, 'id' | 'items'>> } }
  | { type: 'DELETE_CUSTOM_LIST'; payload: { listId: string } }
  | { type: 'TOGGLE_PRODUCT_ON_LIST'; payload: { listId: string; productId: string; notes?: string; forceState?: boolean; controlSource?: ControlSourceType; threshold?: number } }
  | { type: 'BATCH_TOGGLE_PRODUCTS_ON_LIST'; payload: { updates: Array<{ listId: string; productId: string; notes?: string; forceState?: boolean; controlSource?: ControlSourceType; threshold?: number }> } }
  | { type: 'UPDATE_LIST_ITEM_CONTROL_SOURCE'; payload: { listId: string; productId: string; controlSource: ControlSourceType } }
  | { type: 'UPDATE_LIST_ITEM_THRESHOLD'; payload: { listId: string; productId: string; threshold: number | null } }
  | { type: 'UPDATE_LIST_ITEM_NOTE'; payload: { listId: string; productId: string; notes: string } }
  | { type: 'TOGGLE_LIST_ITEM_NOTIFICATION'; payload: { listId: string; productId: string; notifyEnabled: boolean } }
  | { type: 'ADD_BUTCHER_ORDER'; payload: { order: ButcherOrder; records: OffSiteEntry[]; targetLocation?: string; targetPallet?: string } }
  | { type: 'DELETE_BUTCHER_ORDER'; payload: { orderId: string } }
  | { type: 'EDIT_BUTCHER_ORDER'; payload: { orderId: string; updates: Partial<ButcherOrder> } }
  | { type: 'RENAME_BUTCHER_SPECIES'; payload: { oldName: string; newName: string } }
  | { type: 'DELETE_BUTCHER_ORDER_TAG'; payload: { tagId: string } }
  | { type: 'RENAME_BUTCHER_DOCUMENT_TYPE'; payload: { typeId: string; newName: string; alsoMatchByName?: boolean } }
  | { type: 'DELETE_BUTCHER_DOCUMENT_TYPE'; payload: { typeId: string } }
  | { type: 'UPDATE_NOTIFICATION_SETTINGS'; payload: Partial<NotificationSettings> }
  | { type: 'CLEAR_NOTIFICATION_LOGS' }
  | { type: 'TOGGLE_CUSTOM_LIST_ITEM_NOTIFY'; payload: { listId: string; productId: string; notifyEnabled: boolean } }
  | { type: 'CORRECT_MEAT_LABEL'; payload: { meatCutId: string; correctProductId: string; notes?: string } }
  | { type: 'CORRECT_OFFSITE_LABEL'; payload: { entryId: string; correctProductId: string; notes?: string } }
  | { type: 'BULK_CORRECT_OFFSITE_LABEL'; payload: { entryIds: string[]; correctProductId: string; notes?: string } }
  | { type: 'REVERT_MEAT_LABEL'; payload: { meatCutId: string } }
  | { type: 'REVERT_OFFSITE_LABEL'; payload: { entryId: string } }
  | { type: 'BULK_REVERT_OFFSITE_LABEL'; payload: { entryIds: string[] } }
  | { type: 'SPLIT_MEAT_CUT'; payload: { meatCutId: string; splitQuantity: number; notes?: string; tagIds?: string[] } }
  | { type: 'ADD_VOICE_DICTIONARY_ENTRY'; payload: { entry: VoiceDictionaryEntry } }
  | { type: 'EDIT_VOICE_DICTIONARY_ENTRY'; payload: { id: string; updates: Partial<Omit<VoiceDictionaryEntry, 'id'>> } }
  | { type: 'DELETE_VOICE_DICTIONARY_ENTRY'; payload: { id: string } }
  | { type: 'PURGE_HISTORY'; payload: { olderThanDays?: number; keepMax?: number; clearAll?: boolean } }
  | { type: 'ADD_LABEL_TYPE'; payload: { labelType: Omit<LabelType, 'id'> & { id?: string } } }
  | { type: 'EDIT_LABEL_TYPE'; payload: { id: string; updates: Partial<Omit<LabelType, 'id'>> } }
  | { type: 'DELETE_LABEL_TYPE'; payload: { id: string } }
  | { type: 'UPSERT_LABEL_PROCESSOR_CONFIG'; payload: { config: Omit<LabelProcessorConfig, 'id'> & { id?: string } } }
  | { type: 'DELETE_LABEL_PROCESSOR_CONFIG'; payload: { id: string } }
  | { type: 'UPSERT_LABEL_DEFAULT_RULE'; payload: { rule: Omit<LabelDefaultRule, 'id'> & { id?: string } } }
  | { type: 'DELETE_LABEL_DEFAULT_RULE'; payload: { id: string } }
  | { type: 'RECEIVE_LABEL_STOCK'; payload: { labelTypeId: string; quantityLabels?: number; rolls?: number; notes?: string } }
  | { type: 'TRANSFER_LABEL_STOCK'; payload: { labelTypeId: string; fromLocationId: string; toLocationId: string; quantityLabels?: number; rolls?: number; notes?: string } }
  | { type: 'ADJUST_LABEL_STOCK'; payload: { labelTypeId: string; locationId: string; mode: 'onsite_usage' | 'manual_adjustment'; quantityDelta: number; rollsDelta?: number; notes?: string } }
  | { type: 'RECONCILE_LABEL_STOCK'; payload: { labelTypeId: string; locationId: string; physicalCountLabels: number; notes?: string; applyRecalculatedWaste?: boolean; wasteModeToApply?: LabelWasteMode; wasteValueToApply?: number } };


export type ModalType =
  | { type: 'ADD_FREEZER' }
  | { type: 'ADD_CONTAINER'; freezerId?: string }
  | { type: 'ADD_MEAT'; containerId: string; productId?: string }
  | { type: 'HISTORY'; targetId: string; targetName: string }
  | { type: 'MOVE_MEAT'; meatCutId: string }
  | { type: 'MOVE_CONTAINER'; containerId: string }
  | { type: 'EDIT_CONTAINER'; containerId: string }
  | { type: 'EDIT_PRODUCT'; productId: string }
  | { type: 'BULK_ADD_MEAT'; productId?: string }
  | { type: 'EDIT_NOTE'; meatCutId: string; initialNotes: string; initialOriginalCutName?: string }
  | { type: 'WRONG_LABEL'; meatCutId: string }
  | { type: 'RESTOCK_PROMPT'; productId: string; actionType: 'add' | 'remove'; productName: string }
  | { type: 'ADD_TO_LIST'; productId: string }
  | { type: 'SELECT_MEAT_TAGS'; meatCutId?: string; offSiteEntryId?: string }
  | { type: 'SPLIT_ITEM'; meatCutId: string }
  | { type: 'CHANGE_CONTAINER_FLOW'; containerId: string }
  | { type: 'LIST_THRESHOLD_ALERT'; listId: string; productId: string; actionType: 'add' | 'remove'; currentValue: number; thresholdValue: number; controlCondition: 'min' | 'max' }
  | { type: 'SORT_ORDER'; initialView?: 'product' | 'display_case' }
  | { type: 'CONNECTED_CLIENTS' }
  | null;

export type OperationalZone = 'onsite' | 'offsite';

export function getOperationalZone(view?: View | string | null): OperationalZone {
  if (view === 'offsite' || view === 'butcher_records' || view === 'traceability') {
    return 'offsite';
  }
  return 'onsite';
}

export interface ZoneClientCounts {
  total: number;
  onsite: number;
  offsite: number;
}

export type AppUserRole = 'admin' | 'user';

export interface AppUserSummary {
  id: string;
  name: string;
  role: AppUserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  deviceCount?: number;
  activeSessionCount?: number;
}

export interface UserSessionSummary {
  id: string;
  userId: string;
  userName?: string;
  userRole?: AppUserRole;
  deviceId?: string;
  deviceName?: string;
  userAgent?: string;
  ip?: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt?: string;
  revokedAt?: string;
  isCurrentSession?: boolean;
}

export interface AuthStatus {
  usersConfigured: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  requireLoginForEdits: boolean;
  currentUser: AppUserSummary | null;
  currentSessionId: string | null;
  currentDeviceId?: string;
  recoveryModeActive: boolean;
  recoveryPinConfigured?: boolean;
  recoverySource?: 'none' | 'env' | 'ha_options';
  availableUsers: Array<{ id: string; name: string }>;
}

export interface FailsafeSnapshotItem {
  filename: string;
  size: number;
  createdAt: string;
  modifiedAt: string;
  type: 'sqlite' | 'zip' | 'json' | 'csv';
  isAutomatic: boolean;
}

export interface FailsafeStatus {
  backupRecoveryMode: boolean;
  adminRecoveryMode: boolean;
  recoveryPinConfigured: boolean;
  recoverySource: 'none' | 'env' | 'ha_options';
  dbHealthy: boolean;
  dbError: string | null;
  dbPath: string;
  authorized: boolean;
  snapshotsCount: number;
  snapshots?: FailsafeSnapshotItem[];
}

export interface LegacyOperatorGroup {
  operatorKey: string; // lowercased operator name or '__unassigned__'
  displayName: string;
  isUnassigned: boolean;
  deviceCount: number;
  devices: PwaDevice[];
  matchingUserId?: string;
  matchingUserName?: string;
}

export interface AppUserBackupRecord {
  id: string;
  name: string;
  role: AppUserRole;
  pinHash: string;
  pinSalt: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface UserSessionBackupRecord {
  id: string;
  userId: string;
  tokenHash: string;
  deviceId?: string;
  deviceName?: string;
  userAgent?: string;
  ip?: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt?: string;
  revokedAt?: string;
}

export interface PwaDevice {
  id: string; // Persistent UUID
  name: string; // Device label e.g. "Nick's iPhone"
  operator?: string; // Operator name e.g. "Nick"
  userId?: string; // Owning app_users.id
  deviceType?: string; // "Standalone PWA (iOS)", "Mobile Browser", etc.
  clientDevice?: string; // "Standalone PWA" | "Mobile Browser" | "Desktop Browser" | "HA Companion App"
  clientInfo?: string; // Detailed browser and OS string
  isPwa?: boolean;
  firstSeen: string; // ISO string
  lastSeen: string; // ISO string
  lastIp?: string;
  userAgent?: string;
  status: 'authorized' | 'revoked';
  autoUpdateCache?: boolean; // Per-device auto-update cache setting controlled by admin (defaults to true)
  notes?: string;
  isCurrentDevice?: boolean;
  isOnline?: boolean;
}

export interface ConnectedClientInfo {
  id: string;
  userName: string;
  device: string;
  browser: string;
  clientDevice?: string; // "Standalone PWA" | "Desktop Browser" | "Mobile Browser" | "HA Companion App"
  clientInfo?: string;   // detailed client info e.g. "Standalone PWA (iOS / Safari)"
  deviceId?: string;
  deviceName?: string;
  isPwa?: boolean;
  ip?: string;
  connectedAt: number;
  lastActive: number;
  zone?: OperationalZone;
  currentView?: string;
  isCurrentClient?: boolean;
}

export interface UndoSnapshotItem {
  id: string;
  historyId: string;
  actionType: string;
  description: string;
  timestamp: string;
  user?: string;
  targetId?: string;
  createdAt: number;
}

export type OperatingMode = 'auto' | 'single';

export interface ForcedMultiUser {
  enabled?: boolean;
  setByClientId: string;
  setByName: string;
  activatedAt: number;
  lastActiveAt?: number;
  scope?: 'all' | 'onsite' | 'offsite';
}

export interface SingleUserLock {
  clientId: string;
  holderName: string;
  acquiredAt: number;
  lastActiveAt: number;
  scope?: 'all' | 'onsite' | 'offsite';
  breakInRequest?: {
    requestedByClientId: string;
    requestedByName: string;
    requestedAt: number;
  } | null;
}

export interface SingleUserLocksState {
  onsite: SingleUserLock | null;
  offsite: SingleUserLock | null;
  all: SingleUserLock | null;
}

export interface ForcedMultiLocksState {
  onsite: ForcedMultiUser | null;
  offsite: ForcedMultiUser | null;
  all: ForcedMultiUser | null;
}

export interface DatabaseTableDefinition {
  name: string;
  label: string;
  category: 'layout' | 'inventory' | 'offsite' | 'catalog' | 'lists' | 'system' | 'media';
  categoryLabel: string;
  iconName: string;
  description: string;
  dependsOn?: {
    table: string;
    foreignKey: string;
    label: string;
  }[];
  dependents?: string[];
}

export interface DependencyIssue {
  sourceTable: string;
  sourceLabel: string;
  targetTable: string;
  targetLabel: string;
  missingCount: number;
  sampleIds: string[];
  sampleItemNames?: string[];
  message: string;
  recommendation: string;
}

export interface DependencyValidationResult {
  hasMissingDependencies: boolean;
  issues: DependencyIssue[];
  suggestedTablesToAdd: string[];
}
