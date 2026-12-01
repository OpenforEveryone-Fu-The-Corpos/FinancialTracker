// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BillingCadence,
  CategoryScope,
  CategoryView,
  commands,
  DashboardBootstrapPayload_Serialize,
  DebtObligationView_Serialize,
  ExportResultView,
  GuardIncident,
  IbanValidationView,
  ItemKind,
  PaymentStatus,
  RankEntityKind,
  RenameEntityKind,
  SingleExpenseView,
  SubscriptionView_Serialize,
  UpsertBackupTargetInput,
  UpsertCategoryInput_Deserialize,
  UpsertDebtInput_Deserialize,
  UpsertExpenseInput_Deserialize,
  UpsertSubscriptionInput_Deserialize,
} from "../bindings";
import {
  blockMinusKeyDown,
  CalendarDateValue,
  CATEGORY_COLOR_OPTIONS,
  centsToEuInput,
  detectClampedPayday,
  formatCalendarDateSlash,
  formatCentsClient,
  formatLabelWithCurrency,
  parseDecimalToCentsClient,
  resolveCategoryColor,
  sanitizeCurrencyInput,
  sanitizeDashFree,
  sanitizeLiveTextInput,
  todayCalendarDate,
  unwrapCommand,
} from "../api/client";
import { CategoryManagerButton } from "../components/CategoryManagerPopover";
import { CategoryPicker, ColorPaletteSelector } from "../components/CategoryPicker";
import { ContextMenuEntry, useContextMenu } from "../components/ContextMenu";
import { CurrencyPicker } from "../components/CurrencyPicker";
import { FluentDatePicker } from "../components/FluentDatePicker";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DragGripIcon,
  EditIcon,
  InfoIcon,
  PlusIcon,
  RenameIcon,
  TrashIcon,
} from "../components/Icons";
import { InlineEditableText } from "../components/InlineEditableText";
import { AppPage, NavCategoryItem, NavigationPane } from "../components/NavigationPane";
import { QuickExpenseBar } from "../components/QuickExpenseBar";
import { DragItemMeta, usePointerDrag } from "../components/usePointerDrag";
import { useI18n } from "../i18n";
import { billingDayLabel, paymentStatusLabel } from "../i18n/labels";
import { useThemeAndLayout } from "../theme/themes";
import { DebtsView } from "./DebtsView";
import { SettingsView } from "./SettingsView";
import { SimpleSinglePageView } from "./SimpleSinglePageView";
import { SubscriptionsView } from "./SubscriptionsView";

const MAX_DOM_ROWS = 36;

type EntryModalTab = "expense" | "subscription" | "debt" | "income";

function chunkIbanInput(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    chunks.push(clean.slice(i, i + 4));
  }
  return chunks.join(" ");
}

interface OverviewViewProps {
  payload: DashboardBootstrapPayload_Serialize;
  cycleOffset: number;
  autoLockMinutes: number;
  onChangeAutoLockMinutes: (minutes: number) => void;
  onWithNativeDialogPaused: <T>(fn: () => Promise<T>) => Promise<T>;
  onChangeCycleOffset: (nextOffset: number) => void;
  onRecordSalary: (salaryRaw: string, paydayDay: number, currencyCode: string | null) => Promise<void>;
  onUpsertExpense: (input: UpsertExpenseInput_Deserialize) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onUpsertSubscription: (input: UpsertSubscriptionInput_Deserialize) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onMarkDueSubscriptionsPaid: () => Promise<void>;
  onUpsertCategory: (input: UpsertCategoryInput_Deserialize) => Promise<string | void>;
  onDeleteCategory: (id: string, reassignToCategoryId?: string | null) => Promise<void>;
  onUpsertDebt: (input: UpsertDebtInput_Deserialize) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
  onValidateIban: (raw: string) => Promise<IbanValidationView>;
  onCopyIban: (debtId: string) => Promise<void>;
  onTogglePaid: (kind: ItemKind, id: string, cycleIndex: number) => Promise<void>;
  onMoveRank: (
    entityKind: RankEntityKind,
    id: string,
    targetCategoryId: string | null,
    prevRank: string | null,
    nextRank: string | null
  ) => Promise<void>;
  onRenameInline: (entityKind: RenameEntityKind, id: string, newTitle: string) => Promise<void>;
  onUpdatePreferences: (backupFolder: string | null, privacyBlurOnUnfocus: boolean) => Promise<void>;
  onSetAllowScreenCapture: (allow: boolean) => Promise<void>;
  onUpsertBackupTarget: (input: UpsertBackupTargetInput) => Promise<void>;
  onDeleteBackupTarget: (id: string) => Promise<void>;
  onTriggerBackupTarget: (id: string) => Promise<void>;
  onTriggerAllBackupTargets: () => Promise<void>;
  onOpenDeleteLocalFilesModal: () => void;
  onConfigureSecondaryPin: (primaryPin: string, secondaryPin: string) => Promise<void>;
  onRemoveSecondaryPin: (primaryPin: string) => Promise<void>;
  onChangePrimaryPin: (oldPin: string, newPin: string) => Promise<void>;
  onSetOpeningBalance: (cents: number) => Promise<void>;
  onExportEncryptedBackup: (folder: string, backupPin: string) => Promise<ExportResultView>;
  onExportCycleCsv: (filePath: string) => Promise<ExportResultView>;
  onDismissGuardNotice: () => Promise<void>;
  onLoadGuardLog: () => Promise<GuardIncident[]>;
}

interface UnifiedLedgerItem {
  rowKey: string;
  kind: ItemKind;
  renameKind: RenameEntityKind;
  id: string;
  title: string;
  amountCents: number;
  amountFormatted: string;
  categoryId: string;
  categoryTitle: string;
  categoryColor: string;
  typeBadge: string;
  dateOrDayInfo: string;
  paymentStatus: PaymentStatus;
  statusLabel: string;
  cycleIndex: number;
  sortRank: string;
  rawExpense?: SingleExpenseView;
  rawSubscription?: SubscriptionView_Serialize;
  rawDebt?: DebtObligationView_Serialize;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  payload,
  cycleOffset,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onWithNativeDialogPaused,
  onChangeCycleOffset,
  onRecordSalary,
  onUpsertExpense,
  onDeleteExpense,
  onUpsertSubscription,
  onDeleteSubscription,
  onMarkDueSubscriptionsPaid,
  onUpsertCategory,
  onDeleteCategory,
  onUpsertDebt,
  onDeleteDebt,
  onValidateIban,
  onCopyIban,
  onTogglePaid,
  onMoveRank,
  onRenameInline,
  onUpdatePreferences,
  onSetAllowScreenCapture,
  onUpsertBackupTarget,
  onDeleteBackupTarget,
  onTriggerBackupTarget,
  onTriggerAllBackupTargets,
  onOpenDeleteLocalFilesModal,
  onConfigureSecondaryPin,
  onRemoveSecondaryPin,
  onChangePrimaryPin,
  onSetOpeningBalance,
  onExportEncryptedBackup,
  onExportCycleCsv,
  onDismissGuardNotice,
  onLoadGuardLog,
}) => {
  const { t, monthNamesFull, monthNamesShort, formatDate } = useI18n();
  const { layout, setLayout } = useThemeAndLayout();
  const ctx = useContextMenu();
  const [renameTriggers, setRenameTriggers] = useState<Record<string, number>>({});
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const bumpRename = (key: string) =>
    setRenameTriggers((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
  const rowStride = 40;

  const {
    cycle_header,
    rollover_strip,
    prior_cycle_preview,
    categories,
    expenses,
    subscriptions,
    debts,
    debt_module,
    guard_notice,
    salary_schedule,
    settings,
  } = payload;

  const [page, setPage] = useState<AppPage>("overview");
  const contentLayerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    contentLayerRef.current?.scrollTo({ top: 0 });
  }, [page]);

  // Filter and view state
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [viewMode, setViewMode] = useState<"combined" | "grouped">("combined");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCategoryRow, setShowCategoryRow] = useState(false);

  // Interactive category management state
  const [colorSwatchTarget, setColorSwatchTarget] = useState<{
    catId: string;
    surface: "pill" | "group";
  } | null>(null);
  const [pendingMoveDeleteCatId, setPendingMoveDeleteCatId] = useState<string | null>(null);
  const [categoryActionError, setCategoryActionError] = useState<string | null>(null);
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatScope, setQuickCatScope] = useState<CategoryScope>("SingleExpenses");
  const [quickCatTitle, setQuickCatTitle] = useState("");
  const [quickCatColor, setQuickCatColor] = useState<string>(CATEGORY_COLOR_OPTIONS[0].hex);
  const [quickCatSaving, setQuickCatSaving] = useState(false);
  const quickCatWrapRef = useRef<HTMLDivElement>(null);

  // Active modals ("entry" handles Expense, Subscription, Debt AND Income/Balance!)
  const [activeModal, setActiveModal] = useState<null | "entry" | "guardLog">(null);
  const [entryTab, setEntryTab] = useState<EntryModalTab>("expense");
  const [priorPopoverOpen, setPriorPopoverOpen] = useState(false);

  // Scoped categories
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.scope === "SingleExpenses"),
    [categories]
  );
  const subCategories = useMemo(
    () => categories.filter((c) => c.scope === "Subscriptions"),
    [categories]
  );
  const debtCategories = useMemo(
    () => categories.filter((c) => c.scope === "Debts"),
    [categories]
  );

  // 1. Single Expense Form State
  const [editingExpense, setEditingExpense] = useState<SingleExpenseView | null>(null);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState<CalendarDateValue>(
    () => cycle_header.today_date ?? todayCalendarDate()
  );
  const [expCategoryId, setExpCategoryId] = useState(expenseCategories[0]?.id ?? "");
  const [expStatus, setExpStatus] = useState<PaymentStatus>("Open");

  // 2. Subscription Form State (directly on Overview!)
  const [editingSub, setEditingSub] = useState<SubscriptionView_Serialize | null>(null);
  const [subTitle, setSubTitle] = useState("");
  const [subAmount, setSubAmount] = useState("");
  const [subCadence, setSubCadence] = useState<BillingCadence>("Monthly");
  const [subBillingDay, setSubBillingDay] = useState("1");
  const [subBillingMonth, setSubBillingMonth] = useState<number>(0);
  const [subCategoryId, setSubCategoryId] = useState(subCategories[0]?.id ?? "");
  const [subActive, setSubActive] = useState(true);

  // 3. Debt Form State (directly on Overview!)
  const [editingDebt, setEditingDebt] = useState<DebtObligationView_Serialize | null>(null);
  const [debtCreditor, setDebtCreditor] = useState("");
  const [debtIban, setDebtIban] = useState("");
  const [debtIbanStatus, setDebtIbanStatus] = useState<IbanValidationView | null>(null);
  const [debtCategoryId, setDebtCategoryId] = useState(debtCategories[0]?.id ?? "");
  const [debtPrincipal, setDebtPrincipal] = useState("");
  const [debtInstallment, setDebtInstallment] = useState("");
  const [debtInitialPaid, setDebtInitialPaid] = useState("0,00");

  // 4. Income / Payday / Opening Balance Form State
  const [salaryDraft, setSalaryDraft] = useState(
    centsToEuInput(salary_schedule.base_net_salary_cents)
  );
  const [paydayDraft, setPaydayDraft] = useState(String(salary_schedule.payday_day));
  const [currencyDraft, setCurrencyDraft] = useState(salary_schedule.currency_code);
  const [openingDraft, setOpeningDraft] = useState(
    centsToEuInput(settings.opening_balance_cents)
  );
  const [openingNegDraft, setOpeningNegDraft] = useState(settings.opening_balance_cents < 0);

  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSaving, setModalSaving] = useState(false);

  // Guard Log state
  const [guardLog, setGuardLog] = useState<GuardIncident[]>([]);

  // Virtualizer state
  const viewportRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(440);

  useEffect(() => {
    if (categoryFilter !== "all" && !categories.some((c) => c.id === categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [categories, categoryFilter]);

  useEffect(() => {
    if (!quickCatOpen && !colorSwatchTarget && !pendingMoveDeleteCatId) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        quickCatOpen &&
        quickCatWrapRef.current &&
        !quickCatWrapRef.current.contains(e.target as Node)
      ) {
        setQuickCatOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuickCatOpen(false);
        setColorSwatchTarget(null);
        setPendingMoveDeleteCatId(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [quickCatOpen, colorSwatchTarget, pendingMoveDeleteCatId]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => setViewportHeight(el.clientHeight || 440);
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, [viewMode, page, layout]);

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeModal]);

  const clampedDay = useMemo(
    () => detectClampedPayday(salary_schedule.payday_day, cycle_header.start_date),
    [salary_schedule.payday_day, cycle_header.start_date]
  );

  // Build unified ledger items for the active cycle
  const allLedgerItems = useMemo<UnifiedLedgerItem[]>(() => {
    const rows: UnifiedLedgerItem[] = [];

    for (const exp of expenses) {
      rows.push({
        rowKey: `exp:${exp.id}`,
        kind: "SingleExpense",
        renameKind: "SingleExpense",
        id: exp.id,
        title: exp.title,
        amountCents: exp.amount_cents,
        amountFormatted: exp.amount_formatted,
        categoryId: exp.category_id,
        categoryTitle: exp.category_title,
        categoryColor: resolveCategoryColor(exp.category_color),
        typeBadge: t.entryTypeExpense,
        dateOrDayInfo: formatDate(exp.occurred_date),
        paymentStatus: exp.payment_status,
        statusLabel: paymentStatusLabel(t, exp.payment_status),
        cycleIndex: exp.cycle_index,
        sortRank: exp.sort_rank,
        rawExpense: exp,
      });
    }

    for (const sub of subscriptions) {
      if (!sub.active || !sub.charged_in_cycle) continue;
      rows.push({
        rowKey: `sub:${sub.id}`,
        kind: "Subscription",
        renameKind: "Subscription",
        id: sub.id,
        title: sub.title,
        amountCents: sub.cycle_charge_cents,
        amountFormatted: sub.cycle_charge_formatted,
        categoryId: sub.category_id,
        categoryTitle: sub.category_title,
        categoryColor: resolveCategoryColor(sub.category_color),
        typeBadge: sub.cadence === "Yearly" ? `${t.cadenceYearly} ${t.entryTypeSubscription}` : t.entryTypeSubscription,
        dateOrDayInfo: billingDayLabel(t, sub.billing_day),
        paymentStatus: sub.payment_status,
        statusLabel: sub.payment_status === "Paid" ? t.paidStatus : t.openStatus,
        cycleIndex: cycle_header.cycle_index,
        sortRank: sub.sort_rank,
        rawSubscription: sub,
      });
    }

    if (debt_module.enabled) {
      for (const debt of debts) {
        if (!debt.active || (debt.remaining_balance_cents <= 0 && debt.payment_status === "Open")) {
          continue;
        }
        rows.push({
          rowKey: `debt:${debt.id}`,
          kind: "Debt",
          renameKind: "Debt",
          id: debt.id,
          title: debt.creditor_name,
          amountCents: debt.monthly_installment_cents,
          amountFormatted: debt.monthly_installment_formatted,
          categoryId: debt.category_id,
          categoryTitle: debt.category_title,
          categoryColor: resolveCategoryColor(debt.category_color),
          typeBadge: t.entryTypeDebt,
          dateOrDayInfo: debt.category_title,
          paymentStatus: debt.payment_status,
          statusLabel: debt.payment_status === "Paid" ? t.paidStatus : t.openStatus,
          cycleIndex: cycle_header.cycle_index,
          sortRank: debt.sort_rank,
          rawDebt: debt,
        });
      }
    }

    return rows;
  }, [expenses, subscriptions, debts, debt_module.enabled, cycle_header.cycle_index, t, formatDate]);

  const counts = useMemo(() => {
    let openCount = 0;
    let paidCount = 0;
    let openCents = 0;
    for (const r of allLedgerItems) {
      if (r.paymentStatus === "Paid") {
        paidCount += 1;
      } else {
        openCount += 1;
        openCents += r.amountCents;
      }
    }
    return {
      total: allLedgerItems.length,
      openCount,
      paidCount,
      openCents,
    };
  }, [allLedgerItems]);

  const expenseDragMetas = useMemo(
    () =>
      expenses.map((e) => ({
        id: e.id,
        label: e.title,
        subtitle: e.amount_formatted,
        categoryId: null,
        sortRank: e.sort_rank,
      })),
    [expenses]
  );

  const expDrag = usePointerDrag({
    items: expenseDragMetas,
    dropContainerAttr: "",
    onReorder: (id, _targetCat, prevRank, nextRank) =>
      onMoveRank("SingleExpense", id, null, prevRank, nextRank),
  });

  // Subscriptions and debts in the ledger can be reordered too (each only among its own kind).
  const subDragMetas = useMemo<DragItemMeta[]>(
    () =>
      subscriptions.map((s) => ({
        id: s.id,
        label: s.title,
        subtitle: s.cycle_charge_formatted,
        categoryId: null,
        sortRank: s.sort_rank,
      })),
    [subscriptions]
  );
  const subDrag = usePointerDrag({
    items: subDragMetas,
    itemAttr: "data-drag-sub-id",
    dropContainerAttr: "",
    onReorder: (id, _targetCat, prevRank, nextRank) =>
      onMoveRank("Subscription", id, null, prevRank, nextRank),
  });

  const debtDragMetas = useMemo<DragItemMeta[]>(
    () =>
      debts.map((d) => ({
        id: d.id,
        label: d.creditor_name,
        subtitle: d.monthly_installment_formatted,
        categoryId: null,
        sortRank: d.sort_rank,
      })),
    [debts]
  );
  const debtDrag = usePointerDrag({
    items: debtDragMetas,
    itemAttr: "data-drag-debt-id",
    dropContainerAttr: "",
    onReorder: (id, _targetCat, prevRank, nextRank) =>
      onMoveRank("Debt", id, null, prevRank, nextRank),
  });

  const dragForKind = (kind: ItemKind) =>
    kind === "SingleExpense" ? expDrag : kind === "Subscription" ? subDrag : debtDrag;
  const dragAttrForKind = (kind: ItemKind) =>
    kind === "SingleExpense"
      ? "data-drag-item-id"
      : kind === "Subscription"
      ? "data-drag-sub-id"
      : "data-drag-debt-id";

  const catDragMetas = useMemo(
    () =>
      categories.map((c) => ({
        id: c.id,
        label: c.title,
        subtitle: c.subtotal_formatted,
        categoryId: null,
        sortRank: c.sort_rank,
      })),
    [categories]
  );

  const catFilterDrag = usePointerDrag({
    items: catDragMetas,
    itemAttr: "data-filter-cat-id",
    dropContainerAttr: "",
    onReorder: (id, _targetCat, prevRank, nextRank) =>
      onMoveRank("Category", id, null, prevRank, nextRank),
  });

  const orderedCategories = useMemo(
    () => catFilterDrag.applyPreviewOrder(categories),
    [catFilterDrag, categories]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLedgerItems.filter((item) => {
      if (statusFilter === "open" && item.paymentStatus !== "Open") return false;
      if (statusFilter === "paid" && item.paymentStatus !== "Paid") return false;
      if (categoryFilter !== "all" && item.categoryId !== categoryFilter) return false;
      if (q) {
        const hitTitle = item.title.toLowerCase().includes(q);
        const hitAmt = item.amountFormatted.toLowerCase().includes(q);
        const hitCat = item.categoryTitle.toLowerCase().includes(q);
        if (!hitTitle && !hitAmt && !hitCat) return false;
      }
      return true;
    });
  }, [allLedgerItems, statusFilter, categoryFilter, searchQuery]);

  const visibleSlice = useMemo(() => {
    const startIdx = Math.max(0, Math.floor(scrollTop / rowStride) - 2);
    const needed = Math.min(MAX_DOM_ROWS, Math.ceil(viewportHeight / rowStride) + 5);
    const endIdx = Math.min(filteredItems.length, startIdx + needed);
    return {
      startIdx,
      items: filteredItems.slice(startIdx, endIdx),
    };
  }, [filteredItems, scrollTop, viewportHeight, rowStride]);

  const resetAllModalDrafts = () => {
    setEditingExpense(null);
    setExpTitle("");
    setExpAmount("");
    setExpDate(cycle_header.today_date ?? todayCalendarDate());
    setExpCategoryId(expenseCategories[0]?.id ?? "");
    setExpStatus("Open");

    setEditingSub(null);
    setSubTitle("");
    setSubAmount("");
    setSubCadence("Monthly");
    setSubBillingDay("1");
    setSubBillingMonth(0);
    setSubCategoryId(subCategories[0]?.id ?? "");
    setSubActive(true);

    setEditingDebt(null);
    setDebtCreditor("");
    setDebtIban("");
    setDebtIbanStatus(null);
    setDebtCategoryId(debtCategories[0]?.id ?? "");
    setDebtPrincipal("");
    setDebtInstallment("");
    setDebtInitialPaid("0,00");

    setSalaryDraft(centsToEuInput(salary_schedule.base_net_salary_cents));
    setPaydayDraft(String(salary_schedule.payday_day));
    setCurrencyDraft(salary_schedule.currency_code);
    setOpeningDraft(centsToEuInput(settings.opening_balance_cents));
    setOpeningNegDraft(settings.opening_balance_cents < 0);

    setModalError(null);
  };

  const openEntryModal = (tab: EntryModalTab) => {
    resetAllModalDrafts();
    setEntryTab(tab);
    setActiveModal("entry");
  };

  const openEditExpenseModal = (exp: SingleExpenseView) => {
    resetAllModalDrafts();
    setEditingExpense(exp);
    setExpTitle(exp.title);
    setExpAmount(centsToEuInput(exp.amount_cents));
    setExpDate(exp.occurred_date);
    setExpCategoryId(exp.category_id);
    setExpStatus(exp.payment_status);
    setEntryTab("expense");
    setActiveModal("entry");
  };

  const openEditSubModal = (sub: SubscriptionView_Serialize) => {
    resetAllModalDrafts();
    setEditingSub(sub);
    setSubTitle(sub.title);
    setSubAmount(centsToEuInput(sub.amount_cents));
    setSubCadence(sub.cadence);
    setSubBillingDay(String(sub.billing_day));
    setSubBillingMonth(sub.billing_month ?? 0);
    setSubCategoryId(sub.category_id);
    setSubActive(sub.active);
    setEntryTab("subscription");
    setActiveModal("entry");
  };

  const openEditDebtModal = (debt: DebtObligationView_Serialize) => {
    resetAllModalDrafts();
    setEditingDebt(debt);
    setDebtCreditor(debt.creditor_name);
    if (debt.has_iban) {
      void unwrapCommand(commands.revealDebtIban(debt.id))
        .then((iban) => setDebtIban(iban))
        .catch(() => {});
    }
    setDebtCategoryId(debt.category_id);
    setDebtPrincipal(centsToEuInput(debt.total_principal_cents));
    setDebtInstallment(centsToEuInput(debt.monthly_installment_cents));
    setDebtInitialPaid(centsToEuInput(debt.initial_paid_cents));
    setEntryTab("debt");
    setActiveModal("entry");
  };

  const ensureCategoryInScope = async (
    chosenId: string,
    scope: CategoryScope
  ): Promise<string> => {
    if (categories.some((c) => c.id === chosenId && c.scope === scope)) {
      return chosenId;
    }
    const existing = categories.find((c) => c.scope === scope);
    if (existing) return existing.id;
    const created = await onUpsertCategory({
      id: null,
      title: "General",
      color_token: CATEGORY_COLOR_OPTIONS[0].hex,
      scope,
    });
    return typeof created === "string" ? created : "";
  };

  const handleSaveEntryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setModalSaving(true);
    try {
      if (entryTab === "expense") {
        if (
          !expDate ||
          !Number.isInteger(expDate.year) ||
          expDate.month < 1 ||
          expDate.month > 12 ||
          expDate.day < 1 ||
          expDate.day > 31
        ) {
          throw new Error("Select a valid transaction date.");
        }
        const catId = await ensureCategoryInScope(expCategoryId, "SingleExpenses");
        if (!catId) throw new Error("Select or create an expense category.");
        await onUpsertExpense({
          id: editingExpense ? editingExpense.id : null,
          title: sanitizeDashFree(expTitle),
          amount_raw: expAmount.trim(),
          occurred_date: expDate,
          occurred_on: formatCalendarDateSlash(expDate),
          category_id: catId,
          payment_status: expStatus,
        });
      } else if (entryTab === "subscription") {
        const day = Number.parseInt(subBillingDay, 10);
        if (!Number.isFinite(day) || day < 1 || day > 31) {
          throw new Error("Billing day must be between 1 and 31.");
        }
        const catId = await ensureCategoryInScope(subCategoryId, "Subscriptions");
        if (!catId) throw new Error("Select or create a subscription category.");
        await onUpsertSubscription({
          id: editingSub ? editingSub.id : null,
          title: sanitizeDashFree(subTitle),
          amount_raw: subAmount.trim(),
          cadence: subCadence,
          billing_day: day,
          billing_month: subCadence === "Yearly" ? subBillingMonth : 0,
          category_id: catId,
          active: subActive,
        });
      } else if (entryTab === "debt") {
        const catId = await ensureCategoryInScope(debtCategoryId, "Debts");
        if (!catId) throw new Error("Select or create a debt category.");
        await onUpsertDebt({
          id: editingDebt ? editingDebt.id : null,
          creditor_name: sanitizeDashFree(debtCreditor),
          iban_raw: debtIban.trim() ? debtIban.trim() : null,
          category_id: catId,
          total_principal_raw: debtPrincipal.trim(),
          monthly_installment_raw: debtInstallment.trim(),
          initial_paid_raw: debtInitialPaid.trim() || "0,00",
          active: editingDebt ? editingDebt.active : true,
        });
      } else {
        const parsedDay = Number.parseInt(paydayDraft, 10);
        if (!Number.isFinite(parsedDay) || parsedDay < 1 || parsedDay > 31) {
          throw new Error("Payday must be a day between 1 and 31.");
        }
        const openCents = parseDecimalToCentsClient(openingDraft || "0", true);
        if (openCents === null) {
          throw new Error("Enter a valid opening balance.");
        }
        const signedOpen = openingNegDraft ? -openCents : openCents;
        if (signedOpen !== settings.opening_balance_cents) {
          await onSetOpeningBalance(signedOpen);
        }
        await onRecordSalary(
          salaryDraft.trim() || "0,00",
          parsedDay,
          currencyDraft.trim().toUpperCase() || null
        );
      }
      setActiveModal(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Unable to save entry.");
    } finally {
      setModalSaving(false);
    }
  };

  const handleDebtIbanChange = async (rawValue: string) => {
    const chunked = chunkIbanInput(rawValue);
    setDebtIban(chunked);
    const compact = chunked.replace(/\s+/g, "");
    if (!compact) {
      setDebtIbanStatus(null);
      return;
    }
    try {
      const check = await onValidateIban(compact);
      setDebtIbanStatus(check);
    } catch {
      setDebtIbanStatus(null);
    }
  };

  const handleQuickCreateCategory = async () => {
    const cleaned = sanitizeDashFree(quickCatTitle);
    if (!cleaned || quickCatSaving) return;
    setCategoryActionError(null);
    setQuickCatSaving(true);
    try {
      await onUpsertCategory({
        id: null,
        title: cleaned,
        color_token: quickCatColor,
        scope: quickCatScope,
      });
      setQuickCatTitle("");
      setQuickCatOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to create category.";
      setCategoryActionError(sanitizeDashFree(msg));
    } finally {
      setQuickCatSaving(false);
    }
  };

  const handleRequestDeleteCategory = async (cat: CategoryView) => {
    setCategoryActionError(null);
    const totalLinked = cat.total_item_count ?? cat.item_count;
    if (totalLinked > 0) {
      setPendingMoveDeleteCatId((prev) => (prev === cat.id ? null : cat.id));
      return;
    }
    try {
      await onDeleteCategory(cat.id, null);
      if (categoryFilter === cat.id) {
        setCategoryFilter("all");
      }
      setPendingMoveDeleteCatId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("in use") || msg.toLowerCase().includes("categoryinuse")) {
        setPendingMoveDeleteCatId(cat.id);
      } else {
        setCategoryActionError(sanitizeDashFree(msg || "Unable to delete category."));
      }
    }
  };

  const handleConfirmMoveAndDeleteCategory = async (cat: CategoryView) => {
    setCategoryActionError(null);
    try {
      await onDeleteCategory(cat.id, "__auto__");
      if (categoryFilter === cat.id) {
        setCategoryFilter("all");
      }
      setPendingMoveDeleteCatId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to move and delete category.";
      setCategoryActionError(sanitizeDashFree(msg));
    }
  };

  const handleDeleteRow = async (item: UnifiedLedgerItem) => {
    if (item.kind === "SingleExpense") {
      await onDeleteExpense(item.id);
    } else if (item.kind === "Subscription") {
      await onDeleteSubscription(item.id);
    } else {
      await onDeleteDebt(item.id);
    }
  };

  const handleEditRow = (item: UnifiedLedgerItem) => {
    if (item.kind === "SingleExpense" && item.rawExpense) {
      openEditExpenseModal(item.rawExpense);
    } else if (item.kind === "Subscription" && item.rawSubscription) {
      openEditSubModal(item.rawSubscription);
    } else if (item.kind === "Debt" && item.rawDebt) {
      openEditDebtModal(item.rawDebt);
    }
  };

  const currency = salary_schedule.currency_code;
  const fmt = (cents: number) => formatCentsClient(cents, currency, false);
  const openFormatted = formatCentsClient(counts.openCents, currency, false);
  const todayOffset = cycle_header.today_day_offset ?? null;
  const daysLeft =
    todayOffset !== null
      ? Math.max(1, cycle_header.cycle_days - todayOffset)
      : cycle_header.cycle_days;
  const availableCents = rollover_strip.available_for_next_cycle_cents;
  const perDayCents = availableCents > 0 ? Math.floor(availableCents / daysLeft) : 0;
  const ledgerPaidCents = allLedgerItems.reduce(
    (sum, r) => (r.paymentStatus === "Paid" ? sum + r.amountCents : sum),
    0
  );
  const fixedMonthlyCents =
    rollover_strip.subscriptions_total_cents + rollover_strip.debt_installments_total_cents;
  const freeCents = Math.max(0, availableCents);
  const barTotal = Math.max(1, ledgerPaidCents + counts.openCents + freeCents);
  const barPct = (cents: number) => `${Math.max(0, (cents / barTotal) * 100)}%`;

  const upcomingItems = subscriptions
    .filter((s) => s.active && s.charged_in_cycle && s.payment_status === "Open")
    .filter((s) => todayOffset === null || s.cycle_day_offset >= todayOffset || s.is_due)
    .sort((a, b) => a.cycle_day_offset - b.cycle_day_offset)
    .slice(0, 6)
    .map((s) => {
      const delta = todayOffset === null ? null : s.cycle_day_offset - todayOffset;
      let when: string;
      if (delta === null) when = s.occurrence_date_human;
      else if (delta < 0) when = t.dueNowBadge;
      else if (delta === 0) when = t.upcomingToday;
      else if (delta === 1) when = t.upcomingTomorrow;
      else when = `${t.upcomingInPrefix} ${delta} ${t.upcomingDaysSuffix}`;
      const d = s.occurrence_date;
      return {
        id: s.id,
        title: s.title,
        amount: s.cycle_charge_formatted,
        category: s.category_title,
        when,
        day: String(d.day),
        month: monthNamesShort[d.month - 1] ?? "Mo",
      };
    });

  const activeCategoryBreakdown = useMemo(() => {
    const nonZero = orderedCategories
      .filter((c) => c.subtotal_cents > 0)
      .sort((a, b) => b.subtotal_cents - a.subtotal_cents);
    const total = Math.max(
      1,
      nonZero.reduce((sum, c) => sum + c.subtotal_cents, 0)
    );
    return nonZero.map((c) => ({
      ...c,
      pct: Math.round((c.subtotal_cents / total) * 100),
      bg: resolveCategoryColor(c.color_token),
    }));
  }, [orderedCategories]);

  const navCategories: NavCategoryItem[] = orderedCategories
    .filter((c) => c.item_count > 0)
    .slice(0, 8)
    .map((c) => ({
      id: c.id,
      title: c.title,
      color: resolveCategoryColor(c.color_token),
      subtotalFormatted: c.subtotal_formatted,
    }));

  const renderCategoryColorSwatches = (cat: CategoryView, surface: "pill" | "group") => {
    const catBg = resolveCategoryColor(cat.color_token);
    const isSwatchOpen =
      colorSwatchTarget?.catId === cat.id && colorSwatchTarget.surface === surface;

    return (
      <span style={{ position: "relative", display: "inline-flex" }}>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 16, height: 16, borderRadius: "50%", padding: 0 }}
          onClick={(e) => {
            e.stopPropagation();
            setColorSwatchTarget((prev) =>
              prev?.catId === cat.id && prev.surface === surface
                ? null
                : { catId: cat.id, surface }
            );
          }}
          title={t.cycleCategoryColorHint}
          aria-label={t.cycleCategoryColorHint}
        >
          <span className="category-dot" style={{ background: catBg }} />
        </button>

        {isSwatchOpen && (
          <div
            className="category-picker-popover"
            style={{ top: "calc(100% + 6px)", left: 0, minWidth: 230, padding: 8, zIndex: 950 }}
            onClick={(e) => e.stopPropagation()}
          >
            <ColorPaletteSelector
              value={cat.color_token}
              compact
              onChange={(nextToken) => {
                setColorSwatchTarget(null);
                void onUpsertCategory({
                  id: cat.id,
                  title: cat.title,
                  color_token: nextToken,
                  scope: cat.scope,
                });
              }}
            />
          </div>
        )}
      </span>
    );
  };

  const renderCategoryDeleteControls = (cat: CategoryView) => (
    <>
      <button
        type="button"
        className="icon-btn"
        style={{ width: 18, height: 18 }}
        onClick={(e) => {
          e.stopPropagation();
          void handleRequestDeleteCategory(cat);
        }}
        title={t.deleteEmptyCategoryHint}
        aria-label={t.deleteItem}
      >
        <TrashIcon size={11} />
      </button>
      {pendingMoveDeleteCatId === cat.id && (
        <button
          type="button"
          className="btn btn-sm btn-danger"
          style={{ height: 20, padding: "0 7px", fontSize: 10.5, borderRadius: 9999 }}
          onClick={(e) => {
            e.stopPropagation();
            void handleConfirmMoveAndDeleteCategory(cat);
          }}
        >
          {t.moveAndDeleteCategory}
        </button>
      )}
    </>
  );

  const renderLedgerRowCells = (item: UnifiedLedgerItem, rowIndex: number) => {
    const isPaid = item.paymentStatus === "Paid";
    const rowDrag = dragForKind(item.kind);
    const dragAttr = dragAttrForKind(item.kind);
    const isDragging = rowDrag.dragging?.id === item.id;
    const isDropBefore =
      rowDrag.dropTarget?.targetId === item.id && rowDrag.dropTarget.position === "before";
    const isDropAfter =
      rowDrag.dropTarget?.targetId === item.id && rowDrag.dropTarget.position === "after";
    const isSelected = selectedRowKey === item.rowKey;

    const rowScope: CategoryScope =
      item.kind === "SingleExpense"
        ? "SingleExpenses"
        : item.kind === "Subscription"
        ? "Subscriptions"
        : "Debts";
    const rowRankKind: RankEntityKind =
      item.kind === "SingleExpense"
        ? "SingleExpense"
        : item.kind === "Subscription"
        ? "Subscription"
        : "Debt";

    const dragAttrs: Record<string, string> = { [dragAttr]: item.id };

    return (
      <div
        key={item.rowKey}
        {...dragAttrs}
        className={`table-row-grid sheet-row ${rowIndex % 2 === 1 ? "is-zebra" : ""} ${
          isSelected ? "is-selected-row" : ""
        } ${isDragging ? "is-dragging" : ""} ${
          isDropBefore ? "drop-before" : isDropAfter ? "drop-after" : ""
        }`}
        onClick={() => setSelectedRowKey(item.rowKey)}
        onContextMenu={(e) => {
          setSelectedRowKey(item.rowKey);
          const entries: ContextMenuEntry[] = [
            { id: "hdr", header: item.title },
            {
              id: "rename",
              label: t.contextRename,
              icon: <RenameIcon size={13} />,
              onSelect: () => bumpRename(item.rowKey),
            },
            {
              id: "edit",
              label: t.editItem,
              icon: <EditIcon size={13} />,
              onSelect: () => handleEditRow(item),
            },
            {
              id: "toggle",
              label: isPaid ? t.markAsOpen : t.markAsPaid,
              icon: <CheckIcon size={13} />,
              onSelect: () => onTogglePaid(item.kind, item.id, item.cycleIndex),
            },
            { id: "sep", separator: true },
            {
              id: "delete",
              label: t.deleteItem,
              icon: <TrashIcon size={13} />,
              danger: true,
              onSelect: () => handleDeleteRow(item),
            },
          ];
          ctx.openAt(e, entries);
        }}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            rowDrag.handleKeyboardReorder(
              {
                id: item.id,
                label: item.title,
                categoryId: null,
                sortRank: item.sortRank,
              },
              e.key === "ArrowUp" ? "up" : "down",
              false
            );
          }
        }}
      >
        <div className="sheet-cell sheet-row-idx tabular-nums">{rowIndex + 1}</div>

        <div className="sheet-cell">
          <button
            type="button"
            className={`status-toggle-pill ${isPaid ? "paid" : "open"}`}
            onClick={(e) => {
              e.stopPropagation();
              void onTogglePaid(item.kind, item.id, item.cycleIndex);
            }}
          >
            {isPaid && <CheckIcon size={11} />}
            {item.statusLabel}
          </button>
        </div>

        <div className="sheet-cell sheet-cell-title">
          <InlineEditableText
            value={item.title}
            editingTrigger={renameTriggers[item.rowKey]}
            onCommit={(nextTitle) => onRenameInline(item.renameKind, item.id, nextTitle)}
          />
          <span
            className="tabular-nums"
            style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}
          >
            {item.dateOrDayInfo}
          </span>
        </div>

        <div className="sheet-cell sheet-cell-num tabular-nums selectable-text" style={{ fontWeight: 600 }}>
          {item.amountFormatted}
        </div>

        <div className="sheet-cell sheet-cell-cat">
          <span
            style={{
              fontSize: 10.5,
              color: "var(--text-muted)",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {item.typeBadge}
          </span>
          <CategoryPicker
            variant="pill"
            scope={rowScope}
            categories={categories}
            selectedId={item.categoryId}
            onSelect={(nextCatId) => onMoveRank(rowRankKind, item.id, nextCatId, null, null)}
            onCreateCategory={(title, colorToken, scope) =>
              onUpsertCategory({ id: null, title, color_token: colorToken, scope })
            }
            onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
            onUpdateCategoryColor={async (cat, nextColorToken) => {
              await onUpsertCategory({
                id: cat.id,
                title: cat.title,
                color_token: nextColorToken,
                scope: cat.scope,
              });
            }}
            onDeleteCategory={onDeleteCategory}
          />
        </div>

        <div className="sheet-cell sheet-cell-actions row-hover-actions">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => handleEditRow(item)}
          >
            {t.editItem}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => handleDeleteRow(item)}
            title={t.deleteItem}
          >
            <TrashIcon />
          </button>
          <button
            type="button"
            className="drag-handle"
            onPointerDown={(e) =>
              rowDrag.startDrag(
                {
                  id: item.id,
                  label: item.title,
                  subtitle: item.amountFormatted,
                  categoryId: null,
                  sortRank: item.sortRank,
                },
                e
              )
            }
            title={t.dragToReorder}
          >
            <DragGripIcon />
          </button>
        </div>
      </div>
    );
  };

  const renderLayoutToggle = () => (
    <div className="layout-toggle-segmented" role="group" aria-label={t.layoutLabel}>
      <button
        type="button"
        className="layout-toggle-btn active"
        onClick={() => setLayout("default")}
        title={t.layoutDefaultDesc}
      >
        {t.layoutDefault}
      </button>
      <button
        type="button"
        className="layout-toggle-btn"
        onClick={() => setLayout("simple")}
        title={t.layoutSimpleDesc}
      >
        {t.layoutSimple}
      </button>
    </div>
  );

  return (
    <>
      {ctx.menu}
      {layout === "simple" ? (
        <SimpleSinglePageView
          payload={payload}
          cycleOffset={cycleOffset}
          autoLockMinutes={autoLockMinutes}
          onChangeAutoLockMinutes={onChangeAutoLockMinutes}
          onWithNativeDialogPaused={onWithNativeDialogPaused}
          onChangeCycleOffset={onChangeCycleOffset}
          onOpenEntryModal={openEntryModal}
          onUpsertExpense={onUpsertExpense}
          ensureCategoryInScope={ensureCategoryInScope}
          onEditExpense={openEditExpenseModal}
          onDeleteExpense={onDeleteExpense}
          onUpsertSubscription={onUpsertSubscription}
          onEditSubscription={openEditSubModal}
          onDeleteSubscription={onDeleteSubscription}
          onMarkDueSubscriptionsPaid={onMarkDueSubscriptionsPaid}
          onEditDebt={openEditDebtModal}
          onDeleteDebt={onDeleteDebt}
          onCopyIban={onCopyIban}
          onTogglePaid={onTogglePaid}
          onMoveRank={onMoveRank}
          onRenameInline={onRenameInline}
          onUpsertCategory={onUpsertCategory}
          onDeleteCategory={onDeleteCategory}
          onUpdatePreferences={onUpdatePreferences}
          onSetAllowScreenCapture={onSetAllowScreenCapture}
          onUpsertBackupTarget={onUpsertBackupTarget}
          onDeleteBackupTarget={onDeleteBackupTarget}
          onTriggerBackupTarget={onTriggerBackupTarget}
          onTriggerAllBackupTargets={onTriggerAllBackupTargets}
          onOpenDeleteLocalFilesModal={onOpenDeleteLocalFilesModal}
          onConfigureSecondaryPin={onConfigureSecondaryPin}
          onRemoveSecondaryPin={onRemoveSecondaryPin}
          onChangePrimaryPin={onChangePrimaryPin}
          onSetOpeningBalance={onSetOpeningBalance}
          onExportEncryptedBackup={onExportEncryptedBackup}
          onExportCycleCsv={onExportCycleCsv}
          onDismissGuardNotice={onDismissGuardNotice}
          onOpenGuardLog={async () => {
            setActiveModal("guardLog");
            const items = await onLoadGuardLog().catch(() => []);
            setGuardLog(items);
          }}
          onLoadGuardLog={onLoadGuardLog}
        />
      ) : (
        <div className="fluent-shell">
          <NavigationPane
            page={page}
            onNavigate={setPage}
            openItemCount={counts.openCount}
            activeSubscriptionCount={subscriptions.filter((s) => s.active).length}
            debtCount={debts.filter((d) => d.active).length}
            debtModuleEnabled={debt_module.enabled}
            categories={navCategories}
            activeCategoryId={categoryFilter}
            onSelectCategory={(id) => {
              setPage("overview");
              setCategoryFilter((prev) => (prev === id ? "all" : id));
            }}
            onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
            onDeleteCategory={(catId) => onDeleteCategory(catId)}
            autoLockMinutes={autoLockMinutes}
          />

          <main className="content-layer" ref={contentLayerRef}>
        {page === "overview" && (
          <>
            {guard_notice && (
              <div className="guard-banner" role="alert" style={{ marginBottom: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <AlertTriangleIcon size={15} className="text-amber" />
                  <span>
                    {guard_notice.banner_message ||
                      `${t.guardNoticeBannerPrefix}${guard_notice.latest_process_name}${t.guardNoticeBannerSuffix}`}
                  </span>
                </div>
                <div className="guard-banner-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      setActiveModal("guardLog");
                      const items = await onLoadGuardLog().catch(() => []);
                      setGuardLog(items);
                    }}
                  >
                    {t.inspectLocalLog}
                  </button>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={onDismissGuardNotice}>
                    {t.dismiss}
                  </button>
                </div>
              </div>
            )}

            {/* Streamlined Page Header */}
            <div className="page-header">
              <div className="page-header-text">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="page-caption">{t.overviewCaption}</span>
                  {cycle_header.is_before_vault_start && (
                    <span className="status-badge amber" title={t.beforeVaultStartNote}>
                      {t.beforeVaultStartBadge}
                    </span>
                  )}
                  {clampedDay !== null && (
                    <span
                      className="status-badge blue tabular-nums"
                      title={`Payday Day ${salary_schedule.payday_day} resolved to Day ${clampedDay}`}
                    >
                      <InfoIcon size={11} />
                      Day {clampedDay}
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <h1 className="page-title tabular-nums">{cycle_header.label}</h1>
                  <div className="cycle-switcher">
                    <button
                      type="button"
                      className="cycle-switcher-btn"
                      onClick={() => onChangeCycleOffset(cycleOffset - 1)}
                      title={t.previousCycle}
                      aria-label={t.previousCycle}
                    >
                      <ChevronLeftIcon />
                    </button>
                    <span className="cycle-switcher-label tabular-nums">{cycle_header.short_range}</span>
                    <button
                      type="button"
                      className="cycle-switcher-btn"
                      onClick={() => onChangeCycleOffset(cycleOffset + 1)}
                      title={t.nextCycle}
                      aria-label={t.nextCycle}
                    >
                      <ChevronRightIcon />
                    </button>
                  </div>
                  {!cycle_header.is_current_cycle && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onChangeCycleOffset(0)}
                    >
                      {t.todayCycle}
                    </button>
                  )}
                </div>
              </div>

              <div className="page-actions">
                {renderLayoutToggle()}

                <button type="button" className="btn btn-primary" onClick={() => openEntryModal("expense")}>
                  <PlusIcon />
                  <span>{t.addEntryButton}</span>
                </button>
              </div>
            </div>

            {cycle_header.is_before_vault_start && (
              <div className="info-bar">
                <InfoIcon size={14} className="text-amber" />
                <span className="info-bar-text">{t.beforeVaultStartNote}</span>
              </div>
            )}

            {/* Excel-Principle Compact KPI Summary Ribbon (FiT Design) */}
            <section className="sheet-kpi-ribbon" aria-label={t.heroAvailableLabel}>
              <div className="sheet-kpi-cells">
                <div className="sheet-kpi-cell sheet-kpi-primary">
                  <span className="sheet-kpi-label">
                    {rollover_strip.available_is_negative ? t.heroOverspentLabel : t.heroAvailableLabel}
                  </span>
                  <span
                    className={`sheet-kpi-value-lg tabular-nums selectable-text ${
                      rollover_strip.available_is_negative ? "negative" : ""
                    }`}
                  >
                    {rollover_strip.available_for_next_cycle_formatted}
                  </span>
                  <span className="sheet-kpi-meta tabular-nums">
                    {daysLeft} {t.heroDaysLeftSuffix}
                    {perDayCents > 0 && (
                      <>
                        {" · "}
                        <strong>{fmt(perDayCents)} {t.heroPerDaySuffix}</strong>
                      </>
                    )}
                    {prior_cycle_preview && (
                      <>
                        {" · "}
                        <button
                          type="button"
                          className="hero-link"
                          onClick={() => setPriorPopoverOpen((v) => !v)}
                        >
                          {t.priorCycleBreakdown}
                        </button>
                      </>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  className="sheet-kpi-cell sheet-kpi-btn"
                  onClick={() => openEntryModal("income")}
                  title={t.adjustSalaryButton}
                >
                  <span className="sheet-kpi-label">{t.kpiSalary}</span>
                  <span className="sheet-kpi-value text-emerald tabular-nums">
                    {rollover_strip.salary_formatted}
                  </span>
                  {rollover_strip.previous_carryover_cents !== 0 && (
                    <span className="sheet-kpi-meta tabular-nums">
                      {t.heroCarryoverPrefix} {rollover_strip.previous_carryover_formatted}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`sheet-kpi-cell sheet-kpi-btn ${statusFilter === "paid" ? "is-active" : ""}`}
                  onClick={() => setStatusFilter((prev) => (prev === "paid" ? "all" : "paid"))}
                >
                  <span className="sheet-kpi-label">{t.heroLegendPaid}</span>
                  <span className="sheet-kpi-value text-emerald tabular-nums">
                    {fmt(ledgerPaidCents)}
                  </span>
                  <span className="sheet-kpi-meta tabular-nums">{counts.paidCount} {t.paidSuffix}</span>
                </button>

                <button
                  type="button"
                  className={`sheet-kpi-cell sheet-kpi-btn ${statusFilter === "open" ? "is-active" : ""}`}
                  onClick={() => setStatusFilter((prev) => (prev === "open" ? "all" : "open"))}
                >
                  <span className="sheet-kpi-label">{t.heroLegendOpen}</span>
                  <span className="sheet-kpi-value text-amber tabular-nums">{openFormatted}</span>
                  <span className="sheet-kpi-meta tabular-nums">{counts.openCount} {t.openFilter}</span>
                </button>

                <button
                  type="button"
                  className="sheet-kpi-cell sheet-kpi-btn"
                  onClick={() => setPage("subscriptions")}
                >
                  <span className="sheet-kpi-label">{t.kpiFixed}</span>
                  <span className="sheet-kpi-value tabular-nums">{fmt(fixedMonthlyCents)}</span>
                  <span className="sheet-kpi-meta tabular-nums">{t.heroLegendFree}: {fmt(freeCents)}</span>
                </button>
              </div>

              <div className="segment-bar sheet-kpi-progress" aria-hidden="true">
                <span className="segment-paid" style={{ width: barPct(ledgerPaidCents) }} />
                <span className="segment-open" style={{ width: barPct(counts.openCents) }} />
                <span className="segment-free" style={{ width: barPct(freeCents) }} />
              </div>

              {priorPopoverOpen && prior_cycle_preview && (
                <div className="popover-panel" style={{ left: 26 }} onClick={(e) => e.stopPropagation()}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>{t.priorCycleBreakdown}</strong>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setPriorPopoverOpen(false)}
                    >
                      {t.close}
                    </button>
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}
                    className="tabular-nums"
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Cycle</span>
                      <span>{prior_cycle_preview.label}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-secondary)" }}>{t.kpiSalary}</span>
                      <span className="selectable-text">{prior_cycle_preview.salary_formatted}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Expenses</span>
                      <span className="selectable-text">{prior_cycle_preview.committed_formatted}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        paddingTop: 6,
                        borderTop: "1px solid var(--border-subtle)",
                        fontWeight: 600,
                      }}
                    >
                      <span>{t.heroCarryoverPrefix}</span>
                      <span className="text-emerald selectable-text">
                        {prior_cycle_preview.carryover_out_formatted}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Instant 1-Line Quick-Add Expense Bar */}
            <QuickExpenseBar
              categories={categories}
              currencyCode={currency}
              defaultDate={cycle_header.today_date ?? todayCalendarDate()}
              onSubmitExpense={onUpsertExpense}
              onCreateCategory={(title, colorToken, scope) =>
                onUpsertCategory({ id: null, title, color_token: colorToken, scope })
              }
              onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
              onUpdateCategoryColor={async (cat, nextColorToken) => {
                await onUpsertCategory({
                  id: cat.id,
                  title: cat.title,
                  color_token: nextColorToken,
                  scope: cat.scope,
                });
              }}
              onDeleteCategory={onDeleteCategory}
              ensureCategoryInScope={ensureCategoryInScope}
            />

            <div className="overview-columns">
              <section className="ledger-card" aria-label={t.ledgerTitle}>
                <div className="toolbar-panel">
                  <div className="toolbar-row">
                    <div className="toolbar-group">
                      <h2 className="ledger-card-title">{t.ledgerTitle}</h2>
                      <button
                        type="button"
                        className={`filter-btn tabular-nums ${statusFilter === "all" ? "active" : ""}`}
                        onClick={() => setStatusFilter("all")}
                      >
                        {t.allFilter} ({counts.total})
                      </button>
                      <button
                        type="button"
                        className={`filter-btn tabular-nums ${statusFilter === "open" ? "active" : ""}`}
                        onClick={() => setStatusFilter("open")}
                      >
                        {t.openFilter} ({counts.openCount})
                      </button>
                      <button
                        type="button"
                        className={`filter-btn tabular-nums ${statusFilter === "paid" ? "active" : ""}`}
                        onClick={() => setStatusFilter("paid")}
                      >
                        {t.paidFilter} ({counts.paidCount})
                      </button>
                    </div>

                    <div className="toolbar-group">
                      <input
                        type="search"
                        className="input input-sm"
                        style={{ width: 200 }}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(sanitizeLiveTextInput(e.target.value))}
                        placeholder={t.searchExpensesPlaceholder}
                        aria-label={t.searchLabel}
                      />
                      <button
                        type="button"
                        className={`btn btn-sm btn-ghost ${viewMode === "grouped" ? "is-on" : ""}`}
                        aria-pressed={viewMode === "grouped"}
                        onClick={() =>
                          setViewMode((v) => (v === "grouped" ? "combined" : "grouped"))
                        }
                      >
                        {t.groupByCategory}
                      </button>
                      <CategoryManagerButton
                        categories={categories}
                        showDebts={debt_module.enabled}
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onRenameCategory={(catId, nextTitle) =>
                          onRenameInline("Category", catId, nextTitle)
                        }
                        onUpdateCategoryColor={async (cat, nextColorToken) => {
                          await onUpsertCategory({
                            id: cat.id,
                            title: cat.title,
                            color_token: nextColorToken,
                            scope: cat.scope,
                          });
                        }}
                        onDeleteCategory={onDeleteCategory}
                      />
                      <button
                        type="button"
                        className={`btn btn-sm btn-ghost ${showCategoryRow ? "is-on" : ""}`}
                        aria-expanded={showCategoryRow}
                        onClick={() => setShowCategoryRow((v) => !v)}
                      >
                        {t.filterLabel}
                      </button>
                    </div>
                  </div>

                  {showCategoryRow && (
                    <div className="toolbar-row">
                      <div className="toolbar-group" style={{ flex: 1, minWidth: 0 }}>
                        <button
                          type="button"
                          className={`category-filter-pill ${categoryFilter === "all" ? "active" : ""}`}
                          onClick={() => setCategoryFilter("all")}
                        >
                          {t.allCategories}
                        </button>

                        {orderedCategories.map((cat) => {
                          const isSelected = categoryFilter === cat.id;
                          const isCatDragging = catFilterDrag.dragging?.id === cat.id;
                          const isCatDropTarget = catFilterDrag.dropTarget?.targetId === cat.id;

                          return (
                            <div
                              key={cat.id}
                              role="button"
                              tabIndex={0}
                              data-filter-cat-id={cat.id}
                              aria-pressed={isSelected}
                              className={`category-filter-pill ${isSelected ? "active" : ""}`}
                              style={{
                                cursor: "pointer",
                                opacity: isCatDragging ? 0.38 : 1,
                                borderColor: isCatDropTarget ? "var(--accent-emerald)" : undefined,
                              }}
                              onClick={() =>
                                setCategoryFilter((prev) => (prev === cat.id ? "all" : cat.id))
                              }
                            >
                              {renderCategoryColorSwatches(cat, "pill")}
                              <InlineEditableText
                                value={cat.title}
                                onCommit={(nextTitle) =>
                                  onRenameInline("Category", cat.id, nextTitle)
                                }
                              />
                              <span
                                className="tabular-nums"
                                style={{ fontSize: 10.5, color: "var(--text-muted)" }}
                              >
                                {cat.total_item_count ?? cat.item_count}
                              </span>
                              {renderCategoryDeleteControls(cat)}
                              <button
                                type="button"
                                className="drag-handle"
                                style={{ width: 16, height: 18 }}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) =>
                                  catFilterDrag.startDrag(
                                    {
                                      id: cat.id,
                                      label: cat.title,
                                      subtitle: cat.subtotal_formatted,
                                      categoryId: null,
                                      sortRank: cat.sort_rank,
                                    },
                                    e
                                  )
                                }
                                title="Drag to reorder category"
                              >
                                <DragGripIcon size={11} />
                              </button>
                            </div>
                          );
                        })}

                        <div
                          ref={quickCatWrapRef}
                          style={{ position: "relative", display: "inline-flex" }}
                        >
                          <button
                            type="button"
                            className={`category-filter-pill ${quickCatOpen ? "active" : ""}`}
                            onClick={() => {
                              if (quickCatOpen) {
                                setQuickCatOpen(false);
                              } else {
                                setQuickCatTitle("");
                                setQuickCatScope("SingleExpenses");
                                setQuickCatColor(
                                  CATEGORY_COLOR_OPTIONS[
                                    categories.length % CATEGORY_COLOR_OPTIONS.length
                                  ].hex
                                );
                                setCategoryActionError(null);
                                setQuickCatOpen(true);
                              }
                            }}
                            title={t.newCategoryButton}
                          >
                            <PlusIcon size={11} className="text-emerald" />
                            <span>{t.categoryLabel}</span>
                          </button>

                          {quickCatOpen && (
                            <div
                              className="category-picker-popover"
                              style={{ minWidth: 280, padding: 10, gap: 8, zIndex: 950 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="pill-group" role="group" aria-label="Category scope">
                                {(
                                  [
                                    { scope: "SingleExpenses" as CategoryScope, label: t.entryTypeExpense },
                                    { scope: "Subscriptions" as CategoryScope, label: t.entryTypeSubscription },
                                    { scope: "Debts" as CategoryScope, label: t.entryTypeDebt },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.scope}
                                    type="button"
                                    className={`pill-btn ${quickCatScope === opt.scope ? "active" : ""}`}
                                    style={{ height: 24, padding: "0 8px", fontSize: 11, flex: 1 }}
                                    onClick={() => setQuickCatScope(opt.scope)}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>

                              <input
                                type="text"
                                className="input input-sm"
                                value={quickCatTitle}
                                onKeyDown={(e) => {
                                  blockMinusKeyDown(e);
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleQuickCreateCategory();
                                  } else if (e.key === "Escape") {
                                    setQuickCatOpen(false);
                                  }
                                }}
                                onChange={(e) =>
                                  setQuickCatTitle(sanitizeLiveTextInput(e.target.value))
                                }
                                placeholder={t.newCategoryPlaceholder}
                                autoFocus
                              />

                              <ColorPaletteSelector
                                value={quickCatColor}
                                compact
                                onChange={setQuickCatColor}
                              />

                              <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-ghost"
                                  onClick={() => setQuickCatOpen(false)}
                                >
                                  {t.cancel}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary"
                                  disabled={!sanitizeDashFree(quickCatTitle) || quickCatSaving}
                                  onClick={() => void handleQuickCreateCategory()}
                                >
                                  <PlusIcon size={11} />
                                  <span>{t.save}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {categoryActionError && (
                    <div className="error-banner" style={{ marginBottom: 0 }}>
                      <span>{categoryActionError}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => setCategoryActionError(null)}
                      >
                        {t.dismiss}
                      </button>
                    </div>
                  )}
                </div>

                {/* Ledger Table */}
                {filteredItems.length === 0 ? (
                  <div className="ledger-empty-state">
                    <div className="ledger-empty-title">
                      {allLedgerItems.length === 0 ? t.emptyCycleTitle : t.noMatchingExpenses}
                    </div>
                    {allLedgerItems.length === 0 && (
                      <div className="ledger-empty-sub">{t.emptyCycleSubtitle}</div>
                    )}
                  </div>
                ) : (
                  <div className="ledger-card-scroll">
                    <div className="ledger-table-box sheet-table-box">
                      <div className="ledger-table-head sheet-head">
                        <div className="sheet-cell sheet-row-idx">#</div>
                        <div className="sheet-cell">{t.colStatus}</div>
                        <div className="sheet-cell">{t.colTitle}</div>
                        <div className="sheet-cell sheet-cell-num">{t.colAmount}</div>
                        <div className="sheet-cell">{t.colTypeCategory}</div>
                        <div className="sheet-cell sheet-cell-actions">{t.colAction}</div>
                      </div>

                      {viewMode === "combined" ? (
                        <div
                          ref={viewportRef}
                          className="virtual-table-body"
                          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
                        >
                          <div
                            style={{
                              height: filteredItems.length * rowStride,
                              position: "relative",
                            }}
                          >
                            {visibleSlice.items.map((item, localIdx) => {
                              const absIdx = visibleSlice.startIdx + localIdx;
                              return (
                                <div
                                  key={item.rowKey}
                                  style={{
                                    position: "absolute",
                                    top: absIdx * rowStride,
                                    left: 0,
                                    right: 0,
                                  }}
                                >
                                  {renderLedgerRowCells(item, absIdx)}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="virtual-table-body">
                          {(() => {
                            let runningIdx = 0;
                            return orderedCategories.map((cat) => {
                              const catItems = filteredItems.filter((i) => i.categoryId === cat.id);
                              if (catItems.length === 0) return null;
                              const subtotal = catItems.reduce((sum, i) => sum + i.amountCents, 0);
                              const isFilteredToCat = categoryFilter === cat.id;

                              return (
                                <div key={cat.id}>
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    data-filter-cat-id={cat.id}
                                    className="group-section-header"
                                    style={{ cursor: "pointer" }}
                                    onClick={() =>
                                      setCategoryFilter((prev) => (prev === cat.id ? "all" : cat.id))
                                    }
                                  >
                                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                      {renderCategoryColorSwatches(cat, "group")}
                                      <InlineEditableText
                                        value={cat.title}
                                        onCommit={(nextTitle) =>
                                          onRenameInline("Category", cat.id, nextTitle)
                                        }
                                      />
                                      <span
                                        className="tabular-nums"
                                        style={{
                                          color: isFilteredToCat
                                            ? "var(--accent-emerald)"
                                            : "var(--text-muted)",
                                        }}
                                      >
                                        ({catItems.length})
                                      </span>
                                    </div>
                                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                      <span className="tabular-nums text-coral selectable-text">
                                        {formatCentsClient(subtotal, currency, true)}
                                      </span>
                                      {renderCategoryDeleteControls(cat)}
                                    </div>
                                  </div>
                                  {catItems.map((item) => {
                                    const idx = runningIdx++;
                                    return renderLedgerRowCells(item, idx);
                                  })}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      )}

                      {/* Excel-style Sticky Σ Summary Footer */}
                      {(() => {
                        const filteredTotal = filteredItems.reduce((s, i) => s + i.amountCents, 0);
                        const filteredPaid = filteredItems
                          .filter((i) => i.paymentStatus === "Paid")
                          .reduce((s, i) => s + i.amountCents, 0);
                        const filteredOpen = filteredTotal - filteredPaid;
                        return (
                          <div className="sheet-summary-footer tabular-nums">
                            <div className="sheet-cell sheet-row-idx sheet-sigma">Σ</div>
                            <div className="sheet-cell sheet-summary-count">
                              {filteredItems.length}
                            </div>
                            <div className="sheet-cell sheet-summary-breakdown">
                              <span className="text-emerald">
                                {t.heroLegendPaid}: {fmt(filteredPaid)}
                              </span>
                              <span style={{ opacity: 0.4 }}>·</span>
                              <span className="text-amber">
                                {t.heroLegendOpen}: {fmt(filteredOpen)}
                              </span>
                            </div>
                            <div className="sheet-cell sheet-cell-num sheet-summary-total selectable-text">
                              {fmt(filteredTotal)}
                            </div>
                            <div className="sheet-cell" />
                            <div className="sheet-cell" />
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </section>

              {/* Right column: upcoming + (in Detailed layout) category bars & debt progress */}
              <aside className="overview-aside">
                <section className="aside-card" aria-label={t.upcomingTitle}>
                  <h2 className="aside-card-title">{t.upcomingTitle}</h2>
                  {upcomingItems.length === 0 ? (
                    <span className="aside-card-empty">{t.upcomingEmpty}</span>
                  ) : (
                    upcomingItems.map((u) => (
                      <div key={u.id} className="upcoming-row">
                        <div className="date-tile tabular-nums" aria-hidden="true">
                          <span className="date-tile-day">{u.day}</span>
                          <span className="date-tile-month">{u.month}</span>
                        </div>
                        <div className="upcoming-text">
                          <span className="upcoming-title">{u.title}</span>
                          <span className="upcoming-meta">
                            {u.when} · {u.category}
                          </span>
                        </div>
                        <span className="upcoming-amount tabular-nums selectable-text">
                          {u.amount}
                        </span>
                      </div>
                    ))
                  )}
                </section>

                {activeCategoryBreakdown.length > 0 && (
                  <section className="aside-card" aria-label={t.byCategoryTitle}>
                    <h2 className="aside-card-title">{t.byCategoryTitle}</h2>
                    {activeCategoryBreakdown.map((c) => (
                      <div key={c.id} className="cat-bar-row">
                        <div className="cat-bar-head tabular-nums">
                          <span>{c.title}</span>
                          <span>
                            {c.subtotal_formatted} ({c.pct}%)
                          </span>
                        </div>
                        <div className="cat-bar-track">
                          <div
                            className="cat-bar-fill"
                            style={{ width: `${c.pct}%`, background: c.bg }}
                          />
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {debts.filter((d) => d.active).length > 0 && (
                  <section className="aside-card" aria-label={t.debtSummaryTitle}>
                    <h2 className="aside-card-title">{t.debtSummaryTitle}</h2>
                    {debts
                      .filter((d) => d.active)
                      .map((d) => (
                        <div key={d.id} className="debt-mini tabular-nums">
                          <div className="debt-mini-head">
                            <strong>{d.creditor_name}</strong>
                            <span>
                              {d.payoff_percent}% {t.debtProgressSuffix}
                            </span>
                          </div>
                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{ width: `${Math.min(100, d.payoff_percent)}%` }}
                            />
                          </div>
                          <div className="debt-mini-stats">
                            <span>
                              {d.monthly_installment_formatted} {t.debtPerMonthSuffix}
                            </span>
                            <span>
                              {d.remaining_balance_formatted} {t.debtRemainingSuffix}
                            </span>
                          </div>
                        </div>
                      ))}
                  </section>
                )}
              </aside>
            </div>
          </>
        )}

        {page === "subscriptions" && (
          <>
            <div className="page-header">
              <div className="page-header-text">
                <span className="page-caption tabular-nums">{cycle_header.short_range}</span>
                <h1 className="page-title">{t.subscriptionsTitle}</h1>
              </div>
              <div className="page-actions">{renderLayoutToggle()}</div>
            </div>
            <div className="page-body">
              <SubscriptionsView
                payload={payload}
                onUpsertSubscription={onUpsertSubscription}
                onDeleteSubscription={onDeleteSubscription}
                onTogglePaid={onTogglePaid}
                onMarkDueSubscriptionsPaid={onMarkDueSubscriptionsPaid}
                onMoveRank={onMoveRank}
                onRenameInline={onRenameInline}
                onUpsertCategory={onUpsertCategory}
                onDeleteCategory={onDeleteCategory}
              />
            </div>
          </>
        )}

        {page === "debts" && (
          <>
            <div className="page-header">
              <div className="page-header-text">
                <span className="page-caption tabular-nums">{cycle_header.short_range}</span>
                <h1 className="page-title">{t.debtsTitle}</h1>
              </div>
              <div className="page-actions">{renderLayoutToggle()}</div>
            </div>
            <div className="page-body">
              <DebtsView
                payload={payload}
                onUpsertDebt={onUpsertDebt}
                onDeleteDebt={onDeleteDebt}
                onTogglePaid={onTogglePaid}
                onMoveRank={onMoveRank}
                onRenameInline={onRenameInline}
                onUpsertCategory={onUpsertCategory}
                onDeleteCategory={onDeleteCategory}
                onValidateIban={onValidateIban}
                onCopyIban={onCopyIban}
              />
            </div>
          </>
        )}

        {page === "settings" && (
          <>
            <div className="page-header">
              <div className="page-header-text">
                <span className="page-caption">{settings.mode_label}</span>
                <h1 className="page-title">{t.localVaultTitle}</h1>
              </div>
              <div className="page-actions">{renderLayoutToggle()}</div>
            </div>
            <div className="page-body">
              <SettingsView
                payload={payload}
                autoLockMinutes={autoLockMinutes}
                onChangeAutoLockMinutes={onChangeAutoLockMinutes}
                onWithNativeDialogPaused={onWithNativeDialogPaused}
                onUpdatePreferences={onUpdatePreferences}
                onSetAllowScreenCapture={onSetAllowScreenCapture}
                onUpsertBackupTarget={onUpsertBackupTarget}
                onDeleteBackupTarget={onDeleteBackupTarget}
                onTriggerBackupTarget={onTriggerBackupTarget}
                onTriggerAllBackupTargets={onTriggerAllBackupTargets}
                onOpenDeleteLocalFilesModal={onOpenDeleteLocalFilesModal}
                onConfigureSecondaryPin={onConfigureSecondaryPin}
                onRemoveSecondaryPin={onRemoveSecondaryPin}
                onChangePrimaryPin={onChangePrimaryPin}
                onSetOpeningBalance={onSetOpeningBalance}
                onExportEncryptedBackup={onExportEncryptedBackup}
                onExportCycleCsv={onExportCycleCsv}
                onLoadGuardLog={onLoadGuardLog}
              />
            </div>
          </>
        )}
          </main>
        </div>
      )}

      {expDrag.dragging && (
        <div
          className="drag-ghost"
          style={{ left: expDrag.pointer.x + 14, top: expDrag.pointer.y + 10 }}
        >
          <span style={{ fontWeight: 600 }}>{expDrag.dragging.label}</span>
          {expDrag.dragging.subtitle && (
            <span className="tabular-nums">{expDrag.dragging.subtitle}</span>
          )}
        </div>
      )}

      {catFilterDrag.dragging && (
        <div
          className="drag-ghost"
          style={{ left: catFilterDrag.pointer.x + 14, top: catFilterDrag.pointer.y + 10 }}
        >
          <span style={{ fontWeight: 600 }}>{catFilterDrag.dragging.label}</span>
          {catFilterDrag.dragging.subtitle && (
            <span className="tabular-nums">{catFilterDrag.dragging.subtitle}</span>
          )}
        </div>
      )}

      {/* Unified Overview Entry Modal: Single Expense | Subscription | Debt | Income & Balance */}
      {activeModal === "entry" && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div
            className="modal-panel"
            style={{ overflow: "visible", maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16 }}>
                {editingExpense
                  ? `${t.editItem}: ${editingExpense.title}`
                  : editingSub
                  ? `${t.editItem}: ${editingSub.title}`
                  : editingDebt
                  ? `${t.editItem}: ${editingDebt.creditor_name}`
                  : t.addEntryButton}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setActiveModal(null)}>
                {t.close}
              </button>
            </div>

            {/* 4 Entry Type Tabs */}
            {!editingExpense && !editingSub && !editingDebt && (
              <div className="pill-group" style={{ marginBottom: 14 }}>
                {(
                  [
                    { id: "expense" as EntryModalTab, label: t.entryTypeExpense },
                    { id: "subscription" as EntryModalTab, label: t.entryTypeSubscription },
                    { id: "debt" as EntryModalTab, label: t.entryTypeDebt },
                    { id: "income" as EntryModalTab, label: t.entryTypeIncome },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`pill-btn ${entryTab === tab.id ? "active" : ""}`}
                    style={{ flex: 1, height: 28, fontSize: 11.5 }}
                    onClick={() => {
                      setModalError(null);
                      setEntryTab(tab.id);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {modalError && <div className="error-banner">{modalError}</div>}

            <form
              onSubmit={handleSaveEntryModal}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              {entryTab === "expense" && (
                <>
                  <div>
                    <label className="field-label">{t.colTitle}</label>
                    <input
                      type="text"
                      className="input"
                      value={expTitle}
                      onChange={(e) => setExpTitle(sanitizeLiveTextInput(e.target.value))}
                      placeholder={t.quickTitlePlaceholder}
                      autoFocus
                    />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: 10 }}>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.amountLabel, currency)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={expAmount}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setExpAmount(sanitizeCurrencyInput(e.target.value))}
                        placeholder={t.quickAmountPlaceholder}
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.quickDateLabel}</label>
                      <FluentDatePicker value={expDate} onChange={setExpDate} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "end" }}>
                    <div>
                      <label className="field-label">{t.categoryLabel}</label>
                      <CategoryPicker
                        scope="SingleExpenses"
                        variant="input"
                        categories={categories}
                        selectedId={expCategoryId || (expenseCategories[0]?.id ?? "")}
                        onSelect={setExpCategoryId}
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
                        onUpdateCategoryColor={async (cat, nextColorToken) => {
                          await onUpsertCategory({
                            id: cat.id,
                            title: cat.title,
                            color_token: nextColorToken,
                            scope: cat.scope,
                          });
                        }}
                        onDeleteCategory={onDeleteCategory}
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.colStatus}</label>
                      <button
                        type="button"
                        className={`status-toggle-pill ${expStatus === "Paid" ? "paid" : "open"}`}
                        style={{ height: 30, padding: "0 14px" }}
                        onClick={() => setExpStatus((v) => (v === "Paid" ? "Open" : "Paid"))}
                      >
                        {expStatus === "Paid" ? t.paidStatus : t.openStatus}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {entryTab === "subscription" && (
                <>
                  <div>
                    <label className="field-label">{t.colTitle}</label>
                    <input
                      type="text"
                      className="input"
                      value={subTitle}
                      onChange={(e) => setSubTitle(sanitizeLiveTextInput(e.target.value))}
                      placeholder={t.quickAddSubPlaceholder}
                      autoFocus
                    />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 90px", gap: 10 }}>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.amountLabel, currency)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={subAmount}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setSubAmount(sanitizeCurrencyInput(e.target.value))}
                        placeholder={t.quickAddAmountPlaceholder}
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.cadenceLabel}</label>
                      <select
                        className="input"
                        value={subCadence}
                        onChange={(e) => setSubCadence(e.target.value as BillingCadence)}
                      >
                        <option value="Monthly">{t.cadenceMonthly}</option>
                        <option value="Yearly">{t.cadenceYearly}</option>
                      </select>
                    </div>
                    <div>
                      <label className="field-label">{t.billingDayPrefix}</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className="input tabular-nums"
                        value={subBillingDay}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setSubBillingDay(e.target.value)}
                      />
                    </div>
                  </div>

                  {subCadence === "Yearly" && (
                    <div>
                      <label className="field-label">{t.billingMonthLabel}</label>
                      <select
                        className="input"
                        value={subBillingMonth}
                        onChange={(e) => setSubBillingMonth(Number.parseInt(e.target.value, 10) || 0)}
                      >
                        <option value={0}>{t.spreadMonthlyOption}</option>
                        {monthNamesFull.map((mName, idx) => (
                          <option key={idx + 1} value={idx + 1}>
                            {mName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "end" }}>
                    <div>
                      <label className="field-label">{t.categoryLabel}</label>
                      <CategoryPicker
                        scope="Subscriptions"
                        variant="input"
                        categories={categories}
                        selectedId={subCategoryId || (subCategories[0]?.id ?? "")}
                        onSelect={setSubCategoryId}
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
                        onUpdateCategoryColor={async (cat, nextColorToken) => {
                          await onUpsertCategory({
                            id: cat.id,
                            title: cat.title,
                            color_token: nextColorToken,
                            scope: cat.scope,
                          });
                        }}
                        onDeleteCategory={onDeleteCategory}
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.colStatus}</label>
                      <button
                        type="button"
                        className={`status-toggle-pill ${subActive ? "paid" : "open"}`}
                        style={{ height: 30, padding: "0 14px" }}
                        onClick={() => setSubActive((v) => !v)}
                      >
                        {subActive ? t.activeLabel : t.pausedLabel}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {entryTab === "debt" && (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 10 }}>
                    <div>
                      <label className="field-label">{t.creditorNameLabel}</label>
                      <input
                        type="text"
                        className="input"
                        value={debtCreditor}
                        onChange={(e) => setDebtCreditor(sanitizeLiveTextInput(e.target.value))}
                        placeholder={t.creditorPlaceholder}
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.categoryLabel}</label>
                      <CategoryPicker
                        scope="Debts"
                        variant="input"
                        categories={categories}
                        selectedId={debtCategoryId || (debtCategories[0]?.id ?? "")}
                        onSelect={setDebtCategoryId}
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onRenameCategory={(catId, nextTitle) => onRenameInline("Category", catId, nextTitle)}
                        onUpdateCategoryColor={async (cat, nextColorToken) => {
                          await onUpsertCategory({
                            id: cat.id,
                            title: cat.title,
                            color_token: nextColorToken,
                            scope: cat.scope,
                          });
                        }}
                        onDeleteCategory={onDeleteCategory}
                      />
                    </div>
                  </div>

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <label className="field-label">{t.ibanLabel}</label>
                      {debtIbanStatus && (
                        <span className={`status-badge ${debtIbanStatus.valid ? "emerald" : "coral"}`}>
                          {debtIbanStatus.message}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      className="input tabular-nums"
                      value={debtIban}
                      onChange={(e) => void handleDebtIbanChange(e.target.value)}
                      placeholder={t.ibanPlaceholder}
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.totalPrincipalLabel, currency)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={debtPrincipal}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setDebtPrincipal(sanitizeCurrencyInput(e.target.value))}
                        placeholder="500,00"
                      />
                    </div>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.monthlyInstallmentLabel, currency)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={debtInstallment}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setDebtInstallment(sanitizeCurrencyInput(e.target.value))}
                        placeholder="50,00"
                      />
                    </div>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.initialPaidLabel, currency)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={debtInitialPaid}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setDebtInitialPaid(sanitizeCurrencyInput(e.target.value))}
                        placeholder="0,00"
                      />
                    </div>
                  </div>
                </>
              )}

              {entryTab === "income" && (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 104px 120px", gap: 10 }}>
                    <div>
                      <label className="field-label">
                        {formatLabelWithCurrency(t.monthlySalaryLabel, currencyDraft)}
                      </label>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={salaryDraft}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setSalaryDraft(sanitizeCurrencyInput(e.target.value))}
                        placeholder="0,00"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.paydayLabel}</label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className="input tabular-nums"
                        value={paydayDraft}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setPaydayDraft(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="field-label">{t.currencyLabel}</label>
                      <CurrencyPicker
                        value={currencyDraft}
                        onChange={setCurrencyDraft}
                        align="right"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="field-label">Opening Balance</label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${openingNegDraft ? "btn-danger" : ""}`}
                        onClick={() => setOpeningNegDraft((v) => !v)}
                      >
                        {openingNegDraft ? "Overdraft" : "Balance"}
                      </button>
                      <input
                        type="text"
                        className="input tabular-nums"
                        value={openingDraft}
                        onKeyDown={blockMinusKeyDown}
                        onChange={(e) => setOpeningDraft(sanitizeCurrencyInput(e.target.value))}
                        placeholder="0,00"
                      />
                    </div>
                  </div>

                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    {t.salaryNonRetroactiveHint}
                  </div>
                </>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button type="button" className="btn" onClick={() => setActiveModal(null)}>
                  {t.cancel}
                </button>
                <button type="submit" className="btn btn-primary" disabled={modalSaving}>
                  <PlusIcon />
                  <span>{t.save}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Guard Log Modal */}
      {activeModal === "guardLog" && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16 }}>{t.localGuardLogTitle}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setActiveModal(null)}>
                {t.close}
              </button>
            </div>
            {guardLog.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", margin: 0 }}>{t.noGuardIncidents}</p>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 300,
                  overflowY: "auto",
                }}
              >
                {guardLog.map((inc) => (
                  <div key={inc.id} className="fluent-card-compact">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <strong className="text-amber">{inc.process_name}</strong>
                      <span
                        className="tabular-nums"
                        style={{ color: "var(--text-muted)", fontSize: 11.5 }}
                      >
                        {inc.timestamp_human}
                      </span>
                    </div>
                    <div
                      className="selectable-text"
                      style={{ color: "var(--text-secondary)", fontSize: 12 }}
                    >
                      Target: {inc.file_touched}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
