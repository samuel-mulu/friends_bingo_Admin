export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: {
    pagination?: {
      page: number;
      pageSize: number;
      totalItems: number;
      totalPages: number;
    };
    summary?: unknown;
  };
  timestamp?: string;
  path?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResult<T, TSummary = undefined> {
  items: T[];
  pagination: PaginationMeta;
  summary?: TSummary;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    statusCode: number;
    error: string;
    message: string | string[];
    details?: Record<string, unknown>;
  };
  timestamp?: string;
  path?: string;
}

export interface AdminUser {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: "ADMIN" | "PLAYER";
  status: "ACTIVE" | "BLOCKED";
  createdAt: string;
  updatedAt: string;
}

export interface AdminSession {
  accessToken: string;
  refreshToken?: string;
  user: AdminUser;
}

export interface LoginPayload {
  phoneNumber: string;
  password: string;
}

export interface OverviewReport {
  totalPlayers: number;
  activePlayers: number;
  blockedPlayers: number;
  totalSlots: number;
  activeSessions: number;
  finishedSessionsToday: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
  depositsTodayTotal: string;
  withdrawalsTodayTotal: string;
  gameEntryTodayTotal: string;
  prizePaidTodayTotal: string;
  bonusGamePrizePaidTodayTotal: string;
  netToday: string;
  bonusCartelasUsedToday: number;
}

export interface AdminUserListItem {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: "ADMIN" | "PLAYER";
  status: "ACTIVE" | "BLOCKED";
  blockReason: string | null;
  blockedAt: string | null;
  autoMarkGranted?: boolean;
  autoBingoGranted?: boolean;
  autoMarkEnabled?: boolean;
  autoBingoEnabled?: boolean;
  effectiveAutoMark?: boolean;
  effectiveAutoBingo?: boolean;
  featureSettingsVersion?: number;
  walletBalance: string;
  createdAt: string;
}

export interface AdminDeviceAccount {
  userId: string;
  fullName: string;
  phoneNumber: string;
  status: "ACTIVE" | "BLOCKED";
}

export interface AdminDeviceWelcomeBonus {
  granted: boolean;
  phoneNumber: string | null;
  userId: string | null;
  bonusAmount: number | null;
  grantedAt: string | null;
}

export interface AdminDeviceListItem {
  deviceId: string;
  accountCount: number;
  isDuplicate: boolean;
  phoneNumbers: string[];
  accounts: AdminDeviceAccount[];
  welcomeBonus: AdminDeviceWelcomeBonus;
  recommendationCode: "NORMAL" | "NORMAL_NO_BONUS" | "REVIEW_MULTI_ACCOUNT";
  recommendation: string;
  lastSeenAt: string | null;
}

export interface AdminDevicesSummary {
  totalDevices: number;
  duplicateDevices: number;
}

export interface WalletSummary {
  id: string;
  userId: string;
  balance: string;
  lockedBalance: string;
  bonusCartelaBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserFeatureSettingsSnapshot {
  autoMarkGranted: boolean;
  autoBingoGranted: boolean;
  autoMarkEnabled: boolean;
  autoBingoEnabled: boolean;
  effectiveAutoMark: boolean;
  effectiveAutoBingo: boolean;
  featureSettingsVersion: number;
  updatedAt: string;
}

export interface AdminUserDetail {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: "ADMIN" | "PLAYER";
  status: "ACTIVE" | "BLOCKED";
  blockReason: string | null;
  blockedAt: string | null;
  blockedById: string | null;
  autoMarkGranted?: boolean;
  autoBingoGranted?: boolean;
  autoMarkEnabled?: boolean;
  autoBingoEnabled?: boolean;
  effectiveAutoMark?: boolean;
  effectiveAutoBingo?: boolean;
  featureSettingsVersion?: number;
  createdAt: string;
  updatedAt: string;
  wallet: WalletSummary | null;
  counts: {
    deposits: number;
    withdrawals: number;
    gameCartelas: number;
    winnerCartelas: number;
    transactions: number;
  };
}

export interface AdminUserAuthSession {
  id: string;
  deviceId: string | null;
  platform: string | null;
  deviceLabel: string | null;
  userAgent: string | null;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
}

export interface AdminUserAuthDetails {
  userId: string;
  fullName: string;
  phoneNumber: string;
  isLoggedIn: boolean;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  activeSessionCount: number;
  sessions: AdminUserAuthSession[];
}

export type UpdateAdminUserFeatureGrantsPayload = {
  autoMarkGranted?: boolean;
  autoBingoGranted?: boolean;
};

export type BulkAdminUserFeatureGrantsFilter = {
  search?: string;
  role?: "ADMIN" | "PLAYER";
  status?: "ACTIVE" | "BLOCKED";
  autoMarkGranted?: boolean;
  autoBingoGranted?: boolean;
};

export type BulkAdminUserFeatureGrantsPayload = {
  userIds?: string[];
  filter?: BulkAdminUserFeatureGrantsFilter;
  patch: UpdateAdminUserFeatureGrantsPayload;
  operationId?: string;
  dryRun?: boolean;
};

export type BulkAdminUserFeatureGrantsResult = {
  operationId: string;
  dryRun: boolean;
  targetingMode: "ids" | "filter";
  matched: number;
  changed: number;
  unchanged: number;
  failed: number;
  failures: Array<{ userId: string; reason: string }>;
  idempotentReplay?: boolean;
};

export interface AdminPlayerGameCartela {
  id: string;
  gameSessionId: string;
  userId: string;
  cartelaId: string;
  status: string;
  isWinner: boolean;
  blockedAt: string | null;
  blockReason: string | null;
  blockCheckedAt: string | null;
  activeNumberWhenBlocked: {
    letter: string;
    number: number;
  } | null;
  cartela: {
    id: string;
    number: number;
    b: Array<number | string>;
    i: Array<number | string>;
    n: Array<number | string>;
    g: Array<number | string>;
    o: Array<number | string>;
  };
}

export interface AdminPlayerGameHistoryItem {
  id: string;
  sessionId: string;
  playCode: string;
  name: string;
  gameType: string;
  entryFee: string;
  prizePerCartela: string;
  prizeAmount: string;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  registeredCartelasCount: number;
  calledNumbersCount: number;
  myCartelas: AdminPlayerGameCartela[];
  category?: string;
  roundCount?: number | null;
  roundIndex?: number | null;
  roundResults?: ChainRoundResult[];
}

export interface SessionWinnerCompletedPattern {
  type: string;
  key?: string;
  numbers: number[];
  cells: [number, number][];
}

export interface SessionWinnerResultItem {
  gameCartelaId: string;
  cartelaId: string;
  cartelaNumber: number;
  owner?: "ME" | "OTHER";
  amount: string;
  b: Array<number | string>;
  i: Array<number | string>;
  n: Array<number | string>;
  g: Array<number | string>;
  o: Array<number | string>;
  completedPatterns: SessionWinnerCompletedPattern[];
  winningBallCellIndex?: number | null;
  lastCalledNumber?: { letter: string; number: number } | null;
}

export interface SessionWinnerResultsResponse {
  sessionId: string;
  winnerResults: SessionWinnerResultItem[];
}

export type WalletTransactionType =
  | "DEPOSIT"
  | "WITHDRAW_REQUEST"
  | "WITHDRAW_PAID"
  | "WITHDRAW_REFUND"
  | "GAME_ENTRY"
  | "PRIZE_WIN"
  | "REFUND"
  | "ADMIN_ADJUSTMENT";

export type AdminWalletTransactionCategory =
  | "ALL"
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "GAME"
  | "PRIZE"
  | "OTHER";

export type AdminWalletTransactionReferenceStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "PAID";

export interface AdminWalletTransaction {
  id: string;
  userId: string;
  type: WalletTransactionType;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  referenceType: string | null;
  referenceId: string | null;
  referenceStatus: DepositStatus | WithdrawalStatus | null;
  description: string | null;
  createdAt: string;
}

export interface PlayerDepositHistoryItem {
  id: string;
  userId: string;
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
  receiptUrl: string | null;
  walletTransactionId: string | null;
  status: DepositStatus;
  rejectionReason: string | null;
  verifiedAmount: string | null;
  verifiedReceiverName: string | null;
  createdAt: string;
  verifiedAt: string | null;
  updatedAt: string;
}

export interface PlayerWithdrawalHistoryItem {
  id: string;
  userId: string;
  provider: PaymentProvider;
  amount: string;
  receiverPhone: string | null;
  receiverAccount: string | null;
  payoutRef: string | null;
  status: WithdrawalStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

export interface AdminUserFinancialHistory {
  user: AdminUserDetail;
  wallet: WalletSummary | null;
  summary: {
    totalDeposited: string;
    approvedDepositCount: number;
    totalWithdrawn: string;
    paidWithdrawalCount: number;
    totalPrizeWon: string;
    prizeWinCount: number;
    totalGameEntry: string;
    gameEntryCount: number;
    pendingWithdrawalTotal: string;
    pendingWithdrawalCount: number;
  };
  deposits: PlayerDepositHistoryItem[];
  withdrawals: PlayerWithdrawalHistoryItem[];
  transactions: AdminWalletTransaction[];
}

export type PaymentProvider = "CBE" | "TELEBIRR" | "AWASH" | "BOA";

export type DepositStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface AdminDepositProviderOption {
  key: PaymentProvider;
  name: string;
}

export interface AdminDepositsSummary {
  providers: AdminDepositProviderOption[];
}

export interface AdminDepositVerifiedData {
  verificationSource?: string;
  decision?: string;
  approvalModeAtSubmit?: string;
  /** Reference exactly as the player typed it (CBE mobile tokens are case-sensitive). */
  originalTransactionRef?: string;
}

export type DepositApprovalMode =
  | "automatic"
  | "manual"
  | "local"
  | "local_with_fallback";

export interface DepositApprovalProviderConfig {
  provider: PaymentProvider;
  enabled: boolean;
  approvalMode: DepositApprovalMode;
  effectiveApprovalMode?: DepositApprovalMode;
  allowedModes: DepositApprovalMode[];
  fallbackThreshold?: number;
  fallbackWindowMinutes?: number;
  fallbackDurationMinutes?: number;
  fallbackUntil?: string | null;
  fallbackReason?: string | null;
  isFallbackActive?: boolean;
  updatedAt: string;
  updatedById: string | null;
}

export interface DepositApprovalConfig {
  providers: DepositApprovalProviderConfig[];
}

export interface UpdateDepositApprovalConfigPayload {
  providers: Array<{
    provider: PaymentProvider;
    enabled: boolean;
    approvalMode: DepositApprovalMode;
    fallbackThreshold?: number;
    fallbackWindowMinutes?: number;
    fallbackDurationMinutes?: number;
  }>;
}

export interface DepositManualApprovalPinConfig {
  id: string;
  updatedAt: string;
  updatedById: string | null;
  storedInDatabase: boolean;
}

export type DepositAccountStatus = "ACTIVE" | "ACCEPTING" | "RETIRED";

export interface AdminDepositAccount {
  id: string;
  provider: PaymentProvider;
  label: string | null;
  accountNumber: string;
  receiverName: string;
  receiverPhoneLast4: string | null;
  accountSuffix: string | null;
  /** Last-4 actually used for local Telebirr checks (explicit or derived). */
  resolvedReceiverPhoneLast4: string;
  /** Suffix actually sent to Verify.ET (CBE 8 / BOA 5 digits). */
  resolvedAccountSuffix: string | null;
  sortOrder: number;
  isActive: boolean;
  deactivatedAt: string | null;
  status: DepositAccountStatus;
  /** While ACCEPTING: receipts to this account verify until this time. */
  acceptedUntil: string | null;
  updatedAt: string;
  updatedById: string | null;
}

export interface AdminDepositAccountsResponse {
  accounts: AdminDepositAccount[];
  /** Providers with no saved accounts, still served from server .env. */
  envFallback: Array<{
    provider: PaymentProvider;
    accounts: Array<{
      label: string | null;
      accountNumber: string;
      receiverName: string;
      receiverPhoneLast4: string;
      accountSuffix: string | null;
    }>;
  }>;
  retireGraceHours: number;
}

export interface CreateDepositAccountPayload {
  provider: PaymentProvider;
  label?: string;
  accountNumber: string;
  receiverName: string;
  receiverPhoneLast4?: string;
  accountSuffix?: string;
  isActive?: boolean;
  approvalPin: string;
}

export interface UpdateDepositAccountPayload {
  label?: string;
  receiverName?: string;
  /** Empty string clears it (derived from the number again). */
  receiverPhoneLast4?: string;
  /** Empty string clears it (derived from the number again). */
  accountSuffix?: string;
  approvalPin: string;
}

export interface ChangeDepositManualApprovalPinPayload {
  currentPin: string;
  newPin: string;
}

export type WinnerPhoneDisplayMode = "HIDDEN" | "FULL" | "MASKED";

export interface AppDisplayConfig {
  id: string;
  winnerPhoneDisplayMode: WinnerPhoneDisplayMode;
  bigGamePromotionCardEnabled: boolean;
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateAppDisplayConfigPayload {
  winnerPhoneDisplayMode?: WinnerPhoneDisplayMode;
  bigGamePromotionCardEnabled?: boolean;
}

export interface AppSupportConfig {
  id: string;
  phoneNumber1: string;
  phoneNumber2: string;
  telegramUsername: string;
  termsBody: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateAppSupportConfigPayload {
  phoneNumber1?: string;
  phoneNumber2?: string;
  telegramUsername?: string;
  termsBody?: string;
}

export interface AppVersionConfig {
  id: string;
  releaseNotes: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateAppVersionConfigPayload {
  releaseNotes: string;
}

export interface NotificationConfig {
  id: string;
  pushNotificationsEnabled: boolean;
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateNotificationConfigPayload {
  pushNotificationsEnabled: boolean;
}

export interface ChangeAdminPasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ChangeAdminPasswordResult {
  message: string;
}

export interface AdminDeposit {
  id: string;
  userId: string;
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
  receiptUrl: string | null;
  walletTransactionId: string | null;
  status: DepositStatus;
  rejectionReason: string | null;
  verifyEtRequestId?: string | null;
  verifiedAmount?: string | null;
  verifiedReceiverName?: string | null;
  verifiedData?: AdminDepositVerifiedData | null;
  approvalSource: WithdrawalApprovalSource | null;
  approvedBy: WithdrawalApprover | null;
  /** Receiving account the money arrived in (settlement report); null when unknown. */
  receivingAccountId?: string | null;
  createdAt: string;
  verifiedAt: string | null;
  updatedAt: string;
  user: AdminUser;
}

export type WithdrawalStatus =
  "PENDING" | "APPROVED" | "PAID" | "REJECTED" | "FAILED" | "REFUNDED";

export type WithdrawalApprovalSource = "MANUAL" | "LOCAL" | "AUTOMATIC";

export interface WithdrawalApprover {
  id: string;
  fullName: string;
}

export interface AdminWithdrawal {
  id: string;
  userId: string;
  provider: PaymentProvider;
  amount: string;
  receiverPhone: string | null;
  receiverAccount: string | null;
  payoutRef: string | null;
  payoutTransactionUrl: string | null;
  status: WithdrawalStatus;
  adminNote: string | null;
  approvalSource: WithdrawalApprovalSource | null;
  approvedBy: WithdrawalApprover | null;
  approvedAt: string | null;
  /** Our account the payout was sent from (settlement report); null when not recorded. */
  payoutAccountId?: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  user: AdminUser;
}

/** Money in and out of one receiving account (or the unassigned bucket). */
export interface SettlementTotals {
  depositsTotal: string;
  depositCount: number;
  withdrawalsTotal: string;
  withdrawalCount: number;
  /** Deposits in minus withdrawals paid out. */
  net: string;
}

export interface SettlementAccountInfo {
  /** Receiving-account id (or a legacy env key while a provider has no saved accounts). */
  key: string;
  id: string | null;
  label: string;
  account: string;
  provider: PaymentProvider;
  isActive: boolean;
  deactivatedAt: string | null;
}

export type SettlementAccountRow = SettlementAccountInfo & SettlementTotals;

export type SettlementProviderTotals = SettlementTotals & {
  provider: PaymentProvider;
};

/** 'unassigned' is the bucket for money not tied to an account. */
export const UNASSIGNED_SETTLEMENT_KEY = "unassigned";

export interface SettlementSummaryReport {
  from: string | null;
  to: string | null;
  accounts: SettlementAccountRow[];
  unassigned: SettlementTotals & {
    key: typeof UNASSIGNED_SETTLEMENT_KEY;
    byProvider: SettlementProviderTotals[];
  };
  totals: SettlementTotals;
}

export interface SettlementDailyTotals extends SettlementTotals {
  date: string;
}

export interface SettlementSourceTotal {
  source: WithdrawalApprovalSource | "UNKNOWN";
  total: string;
  count: number;
}

export interface SettlementAccountDetailReport {
  key: string;
  /** null for the unassigned bucket. */
  account: SettlementAccountInfo | null;
  from: string | null;
  to: string | null;
  summary: SettlementTotals;
  /** Unassigned bucket only: split by payment method. */
  byProvider: SettlementProviderTotals[] | null;
  dailyTotals: SettlementDailyTotals[];
  approvalSources: {
    deposits: SettlementSourceTotal[];
    withdrawals: SettlementSourceTotal[];
  };
}

export type SettlementTransactionType = "deposit" | "withdrawal";

export interface SettlementTransactionUser {
  id: string;
  fullName: string;
  phoneNumber: string;
}

export interface SettlementDepositItem {
  id: string;
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
  verifiedAt: string | null;
  createdAt: string;
  approvalSource: WithdrawalApprovalSource | null;
  receivingAccountId: string | null;
  /** stored: linked at approval or by the backfill; inferred: matched when the report ran. */
  attribution: "stored" | "inferred";
  approvedBy: WithdrawalApprover | null;
  user: SettlementTransactionUser;
}

export interface SettlementWithdrawalItem {
  id: string;
  provider: PaymentProvider;
  amount: string;
  receiverPhone: string | null;
  receiverAccount: string | null;
  paidAt: string | null;
  createdAt: string;
  approvalSource: WithdrawalApprovalSource | null;
  payoutAccountId: string | null;
  payoutTransactionUrl: string | null;
  payoutRef: string | null;
  approvedBy: WithdrawalApprover | null;
  user: SettlementTransactionUser;
}

export type GameStatus =
  | "NEXT"
  | "READY"
  | "CHECKING"
  | "PLAYING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type GameCategory =
  | "NORMAL"
  | "BONUS"
  | "BIG_GOTD"
  | "BIG_GAME"
  | "CHAIN_GAME";

export type ChainRoundOutcome = "WON" | "FORFEITED";

/** CHAIN_GAME: one finished round of a chain session. Empty for other categories. */
export interface ChainRoundResult {
  id: string;
  roundIndex: number;
  gameRuleId: string | null;
  gameRuleKey: string | null;
  gameRuleName: string | null;
  prizeAmount: string;
  paidAmount: string;
  outcome: ChainRoundOutcome;
  winningBallLetter: string | null;
  winningBallNumber: number | null;
  finalizedAt: string | null;
  winners: Array<{
    gameCartelaId: string;
    cartelaNumber: number;
    amount: string;
  }>;
}

export interface GameRuleSummary {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface AdminGame {
  id: string;
  staticCode: string;
  playCode: string | null;
  sessionId: string | null;
  name: string;
  gameRuleId: string | null;
  gameRule: GameRuleSummary | null;
  gameType: string;
  status: GameStatus;
  category: GameCategory;
  isBonus: boolean;
  fixedPrizeAmount: string | null;
  maxCartelasPerPlayer: number | null;
  sortOrder: number | null;
  playOrder: number | null;
  entryFee: string;
  prizePerCartela: string;
  companyFeePerCartela: string;
  prizeAmount: string;
  companyRevenue: string;
  startedAt: string | null;
  finishedAt: string | null;
  winnerCartelaId: string | null;
  noWinnerGraceEndsAt?: string | null;
  noWinnerReason?: string | null;
  registeredCartelasCount: number;
  calledNumbersCount: number;
  registrationOpen: boolean;
  latestSession: {
    id: string;
    sessionId: string;
    playCode: string;
    entryFee: string;
    prizePerCartela: string;
    companyFeePerCartela: string;
    prizeAmount: string;
    companyRevenue: string;
    status: GameStatus;
    startedAt: string | null;
    finishedAt: string | null;
    winnerCartelaId: string | null;
    noWinnerGraceEndsAt?: string | null;
    noWinnerReason?: string | null;
    registeredCartelasCount: number;
    calledNumbersCount: number;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export type GameOperationMode = "MANUAL" | "AUTO";

export interface CreateGamePayload {
  gameRuleId: string;
  category?: GameCategory;
  fixedPrizeAmount?: string;
  entryFee?: string;
  /** BONUS / BIG_GOTD / CHAIN_GAME per-player cap. Ignored for BIG_GAME (unlimited). */
  maxCartelasPerPlayer?: number;
  registrationOpensAt?: string;
  playStartAt?: string;
  /** BIG_GAME: number of rounds (1–10). */
  roundCount?: number;
  /** BIG_GAME: prize per round; length must equal roundCount; sum must equal fixedPrizeAmount. */
  roundPrizes?: string[];
  /** BIG_GAME: GameRule id per round; length must equal roundCount; [0] must equal gameRuleId. */
  roundGameRuleIds?: string[];
  /** CHAIN_GAME: pause between rounds. Not used for Big Game (Round 2+ uses Game Timing). */
  interRoundDelaySeconds?: number;
  /** NORMAL / BONUS / BIG_GOTD: force-grant Big Tickets from winner prizes into the active Big Game. */
  forceBigGameEnabled?: boolean;
  /** NORMAL / BONUS / BIG_GOTD: total Big Tickets pool (1 winner gets all; 2 winners split, except pool 1 gives 1 each; 3+ get none). 1, or even integer 2–10. */
  forceBigGameCartelaCount?: number;
  operationMode?: GameOperationMode;
  registrationDurationSeconds?: number;
  autoCallIntervalSeconds?: number;
}

export interface UpdateGameStatusPayload {
  status: GameStatus;
}

export interface CalledNumber {
  id: string;
  gameSessionId: string;
  letter: string;
  number: number;
  order: number;
  createdAt: string;
}

export interface CalledNumbersResponse {
  totalCount: number;
  calledNumbers: CalledNumber[];
}

export interface CallNumberPayload {
  letter: string;
  number: number;
}

/**
 * "all", or a key from the report's settlementAccounts: a receiving-account id,
 * or a legacy key (telebirr_1, telebirr_2, cbe) while accounts still come from .env.
 */
export type FinancialSettlementAccountKey = string;

export interface ReportDateRangeParams {
  from?: string;
  to?: string;
  settlementAccount?: FinancialSettlementAccountKey;
}

export interface AdminExpense {
  id: string;
  amount: string;
  reason: string;
  note: string | null;
  expenseDate: string;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdminBroadcastCategory = "DISMISSIBLE" | "PERSISTENT" | "FORCED";

export interface AdminBroadcast {
  id: string;
  title: string;
  body: string;
  category: AdminBroadcastCategory;
  forcedLive?: boolean;
  createdAt: string;
  createdById?: string | null;
}

export interface CreateAdminBroadcastPayload {
  title: string;
  body: string;
  category: AdminBroadcastCategory;
}

export interface RegistrationCashbackTier {
  minCartelasInSession: number;
  rewardEtb: string;
}

export interface RegistrationCashbackConfig {
  id: string;
  enabled: boolean;
  tiers: RegistrationCashbackTier[];
  updatedAt: string;
  updatedById?: string | null;
}

export interface UpdateRegistrationCashbackConfigPayload {
  enabled?: boolean;
  tiers?: RegistrationCashbackTier[];
}

export interface CreateExpensePayload {
  amount: string;
  reason: string;
  note?: string;
  expenseDate?: string;
}

export interface FinancialDailyTotal {
  date: string;
  depositsTotal: string;
  withdrawalsTotal: string;
  gameEntryTotal: string;
  prizePaidTotal: string;
  bonusGamePrizePaidTotal: string;
  netRevenue: string;
  companyFeeTotal: string;
  expensesTotal: string;
  profitNet: string;
}

export interface FinancialReport {
  depositsTotal: string;
  withdrawalsTotal: string;
  gameEntryTotal: string;
  prizePaidTotal: string;
  bonusGamePrizePaidTotal: string;
  netRevenue: string;
  registeredCartelasCount: number;
  registrationCashbackPaidTotal?: string;
  registrationCashbackGrantCount?: number;
  companyFeeTotal: string;
  bonusEntryValueTotal: string;
  bonusCompanyFeeTotal: string;
  bonusCartelasUsed: number;
  expensesTotal: string;
  profitNet: string;
  revenueBreakdown?: FinancialRevenueBreakdown;
  transactionCount: number;
  expenses: AdminExpense[];
  dailyTotals: FinancialDailyTotal[];
  totalWalletsBalance: string;
  totalWalletsLocked: string;
  totalWalletsLiability: string;
  settlementAccount: FinancialSettlementAccountKey;
  settlementAccounts: FinancialSettlementAccount[];
  settlementBreakdown: FinancialSettlementBreakdownItem[];
}

export interface FinancialRevenueBreakdown {
  normalCommission: string;
  bonusPrizeCost: string;
  bigGotdNet: string;
  bigGameNet: string;
  chainGameNet: string;
}

export interface FinancialSettlementAccount {
  key: Exclude<FinancialSettlementAccountKey, "all">;
  label: string;
  account: string;
  provider: PaymentProvider;
}

export interface FinancialSettlementBreakdownItem {
  key: Exclude<FinancialSettlementAccountKey, "all">;
  label: string;
  account: string;
  provider: PaymentProvider;
  depositsTotal: string;
  depositCount: number;
}

export interface GamesReportWinner {
  gameId: string;
  gameCode: string;
  gameName: string;
  gameType: string;
  category?: GameCategory | string;
  roundIndex?: number;
  roundCount?: number;
  finishedAt: string | null;
  /** Prize share credited to this winning cartela. */
  prizeAmount: string;
  /** Full session prize pool (before split). */
  sessionPrizeAmount?: string;
  /** How many winning cartelas shared this game. */
  winnersInGame?: number;
  winnerCartelaId: string | null;
  winnerUser: AdminUser | null;
  cartelaNumber: string | number | null;
  /** Ball that completed the win (per round for chain games); null for older games. */
  winningBall?: GamesReportWinningBall | null;
}

export interface GamesReportWinningBall {
  letter: string;
  number: number;
  /** Position of the ball in the game's call sequence (1-based). */
  callOrder: number | null;
}

export interface GamesReport {
  gamesCreated: number;
  gamesFinished: number;
  totalRegistrations: number;
  registrationCashbackPaidTotal?: string;
  registrationCashbackGrantCount?: number;
  totalEntryFees: string;
  bonusEntryValueTotal: string;
  bonusCartelasUsed: number;
  totalPrizeAmount: string;
  /** CHAIN_GAME rounds that were configured but never played (no winner mid-chain). */
  forfeitedPrizeTotal?: string;
  averagePlayersPerGame: number;
  winners: GamesReportWinner[];
}

export type BingoClaimStatus =
  | "PENDING"
  | "CHECKING"
  | "VALID"
  | "INVALID"
  | "FAILED"
  | "ALREADY_RESOLVED";

export interface BingoClaimUserSummary {
  id: string;
  fullName: string;
  phoneNumber: string;
}

export interface AdminBingoAttempt {
  id: string;
  claimAttemptId: string;
  gameSessionId: string;
  gameCartelaId: string;
  userId: string;
  attemptNumber: number;
  status: BingoClaimStatus;
  receivedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  ballAtReceipt: string | null;
  receiptBallLetter: string | null;
  receiptBallNumber: number | null;
  receiptCalledOrder: number | null;
  calledNumbersCountAtReceipt: number | null;
  reasonCode: string | null;
  reason: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  checkedPattern: string | null;
  user: BingoClaimUserSummary;
  cartelaNumber: number;
  gameCartelaStatus: string;
}

export interface AdminSessionBingoAttemptsResponse {
  sessionId: string;
  attemptCount: number;
  items: AdminBingoAttempt[];
}

export interface GameTimingConfig {
  id: string;
  registrationDurationSeconds: number;
  autoCallIntervalSeconds: number;
  winnerWindowSeconds: number;
  cartelaHoldSeconds: number;
  finishedResultDisplaySeconds: number;
  preparingDisplayMaxSeconds: number | null;
  missedNumberAnimationMs: number;
  missedNumberStaggerMaxBalls: number;
  adminRefreshDebounceMs: number;
  adminFallbackPollingSeconds: number;
  flutterRefetchDebounceMs: number;
  normalDefaultEntryFee: string;
  normalDefaultCompanyFeePerCartela: string;
  updatedAt: string;
  updatedById: string | null;
}

export interface UpdateGameTimingConfigPayload {
  registrationDurationSeconds?: number;
  autoCallIntervalSeconds?: number;
  winnerWindowSeconds?: number;
  cartelaHoldSeconds?: number;
  finishedResultDisplaySeconds?: number;
  preparingDisplayMaxSeconds?: number | null;
  missedNumberAnimationMs?: number;
  missedNumberStaggerMaxBalls?: number;
  adminRefreshDebounceMs?: number;
  adminFallbackPollingSeconds?: number;
  flutterRefetchDebounceMs?: number;
  normalDefaultEntryFee?: string;
  normalDefaultCompanyFeePerCartela?: string;
}

export interface AdminBingoClaim {
  id: string;
  gameSessionId: string;
  userId: string;
  gameCartelaId: string;
  status: BingoClaimStatus;
  checkedPattern: string | null;
  reason: string | null;
  createdAt: string;
  checkedAt: string | null;
  user: BingoClaimUserSummary;
  gameSession: {
    id: string;
    playCode: string;
    status: GameStatus;
    prizeAmount: string;
    roundIndex?: number | null;
    roundResults?: Array<{
      roundIndex: number;
      outcome?: "WON" | "FORFEITED" | string | null;
      finalizedAt: string | null;
      winners?: Array<{ gameCartelaId: string }>;
    }>;
    gameSlot: {
      id: string;
      gameType: string;
      name: string;
      category?: GameCategory | string | null;
      roundCount?: number | null;
      gameRule: GameRuleSummary | null;
    };
  };
  gameCartela: {
    id: string;
    status: string;
    isWinner: boolean;
    blockedAt: string | null;
    cartela: {
      id: string;
      number: number;
    };
  };
}

export type PlayerSupportCategory =
  | "FEEDBACK"
  | "COMPLAINT"
  | "ADVICE"
  | "OTHER";

export type PlayerSupportStatus = "OPEN" | "REPLIED" | "CLOSED";

export interface PlayerSupportUserSummary {
  id: string;
  fullName: string;
  phoneNumber: string;
}

export interface PlayerSupportMessage {
  id: string;
  userId: string;
  category: PlayerSupportCategory;
  message: string;
  status: PlayerSupportStatus;
  adminReply: string | null;
  repliedAt: string | null;
  repliedById: string | null;
  createdAt: string;
  updatedAt: string;
  user: PlayerSupportUserSummary;
}

export interface ReplySupportMessagePayload {
  adminReply?: string;
  status?: PlayerSupportStatus;
}

export interface CreateAdminSupportMessagePayload {
  userId: string;
  adminReply: string;
  category?: PlayerSupportCategory;
}

export type LeaderboardPeriod =
  | "today"
  | "week"
  | "last_week"
  | "last_30_days"
  | "all_time"
  | "custom";

export interface HouseChampionsEntry {
  rank: number;
  userId: string;
  displayName: string;
  fullName?: string;
  phoneNumber?: string;
  cartelaWins: number;
  gamesWon: number;
}

export interface HouseChampionsMe {
  rank: number;
  cartelaWins: number;
  gamesWon: number;
}

export interface HouseChampionsResponse {
  period: LeaderboardPeriod;
  timezone: string;
  periodStart: string | null;
  periodEnd: string | null;
  labelStart: string | null;
  labelEnd: string | null;
  metric: string;
  limit: number;
  updatedAt: string;
  entries: HouseChampionsEntry[];
  me: HouseChampionsMe | null;
}

export interface HouseChampionsQueryParams {
  period?: LeaderboardPeriod;
  limit?: number;
  from?: string;
  to?: string;
}
