// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CategoryScope,
  CategoryView,
  DashboardBootstrapPayload_Serialize,
  DebtObligationView_Serialize,
  ExportResultView,
  ItemKind,
  PaymentStatus,
  RankEntityKind,
  RenameEntityKind,
  SingleExpenseView,
  SubscriptionView_Serialize,
  UpsertCategoryInput_Deserialize,
  UpsertExpenseInput_Deserialize,
  UpsertSubscriptionInput_Deserialize,
} from "../bindings";
import {
  blockMinusKeyDown,
  centsToEuInput,
  formatCalendarDateSlash,
  formatCentsClient,
  parseDecimalToCentsClient,
  sanitizeCurrencyInput,
  sanitizeDashFree,
  sanitizeLiveTextInput,
  todayCalendarDate,
} from "../api/client";
import { CategoryManagerButton } from "../components/CategoryManagerPopover";
import { CategoryPicker } from "../components/CategoryPicker";
import { ContextMenuEntry, useContextMenu } from "../components/ContextMenu";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DragGripIcon,
  EditIcon,
  PlusIcon,
  RenameIcon,
  SparkleCheckIcon,
  TrashIcon,
} from "../components/Icons";
import { InlineEditableText } from "../components/InlineEditableText";
import { DragItemMeta, usePointerDrag } from "../components/usePointerDrag";
import { useI18n } from "../i18n";
import {
  billingDayLabel,
  cadenceLabel,
  paymentStatusLabel,
  subscriptionStateLabel,
} from "../i18n/labels";
import { LayoutMode, useThemeAndLayout } from "../theme/themes";
import { SettingsView } from "./SettingsView";

export interface SimpleSinglePageViewProps {
  payload: DashboardBootstrapPayload_Serialize;
  cycleOffset: number;
  autoLockMinutes: number;
  onChangeAutoLockMinutes: (minutes: number) => void;
  onWithNativeDialogPaused: <T>(fn: () => Promise<T>) => Promise<T>;
  onChangeCycleOffset: (nextOffset: number) => void | Promise<void>;
  onOpenEntryModal: (tab: "expense" | "subscription" | "debt" | "income") => void;
  onUpsertExpense: (input: UpsertExpenseInput_Deserialize) => Promise<void>;
  ensureCategoryInScope: (chosenId: string, scope: CategoryScope) => Promise<string>;
  onEditExpense: (exp: SingleExpenseView) => void;
  onDeleteExpense: (id: string) => Promise<void>;
  onUpsertSubscription: (input: UpsertSubscriptionInput_Deserialize) => Promise<void>;
  onEditSubscription: (sub: SubscriptionView_Serialize) => void;
  onDeleteSubscription: (id: string) => Promise<void>;
  onMarkDueSubscriptionsPaid: () => Promise<void>;
  onEditDebt: (debt: DebtObligationView_Serialize) => void;
  onDeleteDebt: (id: string) => Promise<void>;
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
  onUpsertCategory: (input: UpsertCategoryInput_Deserialize) => Promise<string | void>;
  onDeleteCategory: (id: string, reassignToCategoryId?: string | null) => Promise<void>;
  onUpdatePreferences: (backupFolder: string | null, privacyBlur: boolean) => Promise<void>;
  onSetAllowScreenCapture: (allow: boolean) => Promise<void>;
  onUpsertBackupTarget: (
    input: Parameters<typeof SettingsView>[0]["onUpsertBackupTarget"] extends (a: infer A) => unknown
      ? A
      : never
  ) => Promise<void>;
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
  onOpenGuardLog: () => Promise<void>;
  onLoadGuardLog: Parameters<typeof SettingsView>[0]["onLoadGuardLog"];
}

// ---- Resizable split between the left (Salary / Subscriptions) and right column ----
const SPLIT_STORAGE_KEY = "fit_simple_split_pct_v1";
export const SIMPLE_SPLIT_DEFAULT_PCT = 36;
const SPLIT_MIN_PCT = 22;
const SPLIT_MAX_PCT = 70;
const SPLIT_MIN_LEFT_PX = 260;
const SPLIT_MIN_RIGHT_PX = 380;

function loadSplitPct(): number {
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    const parsed = raw === null ? Number.NaN : Number.parseFloat(raw);
    if (Number.isFinite(parsed)) {
      return Math.min(SPLIT_MAX_PCT, Math.max(SPLIT_MIN_PCT, parsed));
    }
  } catch {
    // ignore
  }
  return SIMPLE_SPLIT_DEFAULT_PCT;
}

function saveSplitPct(pct: number): void {
  try {
    window.localStorage.setItem(SPLIT_STORAGE_KEY, pct.toFixed(2));
  } catch {
    // ignore
  }
}

function clampSplitPct(pct: number, gridWidth: number): number {
  const minPct = gridWidth > 0 ? Math.max(SPLIT_MIN_PCT, (SPLIT_MIN_LEFT_PX / gridWidth) * 100) : SPLIT_MIN_PCT;
  const maxPct =
    gridWidth > 0 ? Math.min(SPLIT_MAX_PCT, 100 - (SPLIT_MIN_RIGHT_PX / gridWidth) * 100) : SPLIT_MAX_PCT;
  if (maxPct <= minPct) return Math.min(SPLIT_MAX_PCT, Math.max(SPLIT_MIN_PCT, pct));
  return Math.min(maxPct, Math.max(minPct, pct));
}

type DropClass = "" | "drop-before" | "drop-after";

export const SimpleSinglePageView: React.FC<SimpleSinglePageViewProps> = ({
  payload,
  cycleOffset,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onWithNativeDialogPaused,
  onChangeCycleOffset,
  onOpenEntryModal,
  onUpsertExpense,
  ensureCategoryInScope,
  onEditExpense,
  onDeleteExpense,
  onUpsertSubscription,
  onEditSubscription,
  onDeleteSubscription,
  onMarkDueSubscriptionsPaid,
  onEditDebt,
  onDeleteDebt,
  onCopyIban,
  onTogglePaid,
  onMoveRank,
  onRenameInline,
  onUpsertCategory,
  onDeleteCategory,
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
  onOpenGuardLog,
  onLoadGuardLog,
}) => {
  const { t, isRtl, formatDate, formatCycleRange } = useI18n();
  const { layout, setLayout } = useThemeAndLayout();
  const ctx = useContextMenu();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [leftTab, setLeftTab] = useState<"subs" | "debts">("subs");
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [copiedDebtId, setCopiedDebtId] = useState<string | null>(null);
  const [renameTriggers, setRenameTriggers] = useState<Record<string, number>>({});
  const [rowError, setRowError] = useState<string | null>(null);

  const {
    cycle_header,
    rollover_strip,
    categories,
    expenses,
    subscriptions,
    debts,
    salary_schedule,
    guard_notice,
  } = payload;

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.scope === "SingleExpenses"),
    [categories]
  );
  const subCategories = useMemo(
    () => categories.filter((c) => c.scope === "Subscriptions"),
    [categories]
  );

  // ---------------- Resizable split ----------------
  const gridRef = useRef<HTMLDivElement>(null);
  const [splitPct, setSplitPct] = useState<number>(loadSplitPct);
  const [splitDragging, setSplitDragging] = useState(false);
  const splitPctRef = useRef(splitPct);
  splitPctRef.current = splitPct;

  const pctFromClientX = useCallback(
    (clientX: number): number | null => {
      const grid = gridRef.current;
      if (!grid) return null;
      const rect = grid.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const offset = isRtl ? rect.right - clientX : clientX - rect.left;
      return clampSplitPct((offset / rect.width) * 100, rect.width);
    },
    [isRtl]
  );

  const commitSplit = useCallback((pct: number) => {
    const grid = gridRef.current;
    const clamped = clampSplitPct(pct, grid?.getBoundingClientRect().width ?? 0);
    setSplitPct(clamped);
    saveSplitPct(clamped);
  }, []);

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSplitDragging(true);
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!splitDragging) return;
    const next = pctFromClientX(e.clientX);
    if (next !== null) setSplitPct(next);
  };

  const handleSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!splitDragging) return;
    setSplitDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    saveSplitPct(splitPctRef.current);
  };

  const handleSplitKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 2;
    const towardsStart = isRtl ? "ArrowRight" : "ArrowLeft";
    const towardsEnd = isRtl ? "ArrowLeft" : "ArrowRight";
    if (e.key === towardsStart) {
      e.preventDefault();
      commitSplit(splitPct - step);
    } else if (e.key === towardsEnd) {
      e.preventDefault();
      commitSplit(splitPct + step);
    } else if (e.key === "Home") {
      e.preventDefault();
      commitSplit(SPLIT_MIN_PCT);
    } else if (e.key === "End") {
      e.preventDefault();
      commitSplit(SPLIT_MAX_PCT);
    } else if (e.key === "Enter") {
      e.preventDefault();
      commitSplit(SIMPLE_SPLIT_DEFAULT_PCT);
    }
  };

  // Keep the split valid when the window shrinks.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const obs = new ResizeObserver(() => {
      const width = grid.getBoundingClientRect().width;
      setSplitPct((prev) => clampSplitPct(prev, width));
    });
    obs.observe(grid);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onReset = () => setSplitPct(SIMPLE_SPLIT_DEFAULT_PCT);
    window.addEventListener("fit://local-storage-reset", onReset);
    return () => window.removeEventListener("fit://local-storage-reset", onReset);
  }, []);

  // Inline quick-add state for One-Time Expenses (Name | Kategorie | Preis)
  const [expTitle, setExpTitle] = useState("");
  const [expCategoryId, setExpCategoryId] = useState<string>(expenseCategories[0]?.id ?? "");
  const [expAmount, setExpAmount] = useState("");
  const [expStatus, setExpStatus] = useState<PaymentStatus>("Open");
  const [expSaving, setExpSaving] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const expTitleRef = useRef<HTMLInputElement>(null);

  // Inline quick-add state for Subscriptions (Abos)
  const [subTitle, setSubTitle] = useState("");
  const [subCategoryId, setSubCategoryId] = useState<string>(subCategories[0]?.id ?? "");
  const [subAmount, setSubAmount] = useState("");
  const [subSaving, setSubSaving] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const subTitleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!expenseCategories.some((c) => c.id === expCategoryId)) {
      setExpCategoryId(expenseCategories[0]?.id ?? "");
    }
  }, [expenseCategories, expCategoryId]);

  useEffect(() => {
    if (!subCategories.some((c) => c.id === subCategoryId)) {
      setSubCategoryId(subCategories[0]?.id ?? "");
    }
  }, [subCategories, subCategoryId]);

  useEffect(() => {
    if (leftTab === "debts" && debts.length === 0) {
      setLeftTab("subs");
    }
  }, [leftTab, debts.length]);

  useEffect(() => {
    if (!settingsDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSettingsDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsDrawerOpen]);

  const currency = salary_schedule.currency_code;
  const fmt = (cents: number) => formatCentsClient(cents, currency, false);

  // Compute Paid | Open | Free (Bezahlt | Offen | Frei) matching OverviewView
  const { paidCents, openCents, barPaidPct, barOpenPct, barFreePct } = useMemo(() => {
    let paid = 0;
    let open = 0;
    for (const e of expenses) {
      if (e.payment_status === "Paid") paid += e.amount_cents;
      else open += e.amount_cents;
    }
    for (const s of subscriptions) {
      if (!s.active || !s.charged_in_cycle) continue;
      if (s.payment_status === "Paid") paid += s.cycle_charge_cents;
      else open += s.cycle_charge_cents;
    }
    for (const d of debts) {
      if (!d.active) continue;
      if (d.payment_status === "Paid") paid += d.monthly_installment_cents;
      else open += d.monthly_installment_cents;
    }
    const free = Math.max(0, rollover_strip.available_for_next_cycle_cents);
    const total = Math.max(1, paid + open + free);
    return {
      paidCents: paid,
      openCents: open,
      freeCents: free,
      barPaidPct: `${(paid / total) * 100}%`,
      barOpenPct: `${(open / total) * 100}%`,
      barFreePct: `${(free / total) * 100}%`,
    };
  }, [expenses, subscriptions, debts, rollover_strip.available_for_next_cycle_cents]);

  const q = searchQuery.trim().toLowerCase();

  const matchesStatus = useCallback(
    (ps: "Open" | "Paid") => {
      if (statusFilter === "open") return ps === "Open";
      if (statusFilter === "paid") return ps === "Paid";
      return true;
    },
    [statusFilter]
  );

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!matchesStatus(e.payment_status)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category_title.toLowerCase().includes(q) ||
        e.amount_formatted.toLowerCase().includes(q)
      );
    });
  }, [expenses, q, matchesStatus]);

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((s) => {
      if (!matchesStatus(s.payment_status)) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.category_title.toLowerCase().includes(q) ||
        cadenceLabel(t, s.cadence).toLowerCase().includes(q)
      );
    });
  }, [subscriptions, q, matchesStatus, t]);

  const filteredDebts = useMemo(() => {
    return debts.filter((d) => {
      if (!matchesStatus(d.payment_status)) return false;
      if (!q) return true;
      return (
        d.creditor_name.toLowerCase().includes(q) ||
        d.category_title.toLowerCase().includes(q)
      );
    });
  }, [debts, q, matchesStatus]);

  // ---------------- Drag & drop sorting (LexoRank persisted by the backend) ----------------
  const subDragMetas = useMemo<DragItemMeta[]>(
    () =>
      subscriptions.map((s) => ({
        id: s.id,
        label: s.title,
        subtitle: s.charged_in_cycle ? s.cycle_charge_formatted : s.amount_formatted,
        categoryId: null,
        sortRank: s.sort_rank,
      })),
    [subscriptions]
  );
  const expDragMetas = useMemo<DragItemMeta[]>(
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

  const subDrag = usePointerDrag({
    items: subDragMetas,
    itemAttr: "data-sub-drag-id",
    dropContainerAttr: "",
    onReorder: (id, _cat, prevRank, nextRank) =>
      onMoveRank("Subscription", id, null, prevRank, nextRank),
  });
  const expDrag = usePointerDrag({
    items: expDragMetas,
    itemAttr: "data-exp-drag-id",
    dropContainerAttr: "",
    onReorder: (id, _cat, prevRank, nextRank) =>
      onMoveRank("SingleExpense", id, null, prevRank, nextRank),
  });
  const debtDrag = usePointerDrag({
    items: debtDragMetas,
    itemAttr: "data-debt-drag-id",
    dropContainerAttr: "",
    onReorder: (id, _cat, prevRank, nextRank) => onMoveRank("Debt", id, null, prevRank, nextRank),
  });

  const orderedSubscriptions = useMemo(
    () => subDrag.applyPreviewOrder(filteredSubscriptions),
    [subDrag, filteredSubscriptions]
  );
  const orderedExpenses = useMemo(
    () => expDrag.applyPreviewOrder(filteredExpenses),
    [expDrag, filteredExpenses]
  );
  const orderedDebts = useMemo(
    () => debtDrag.applyPreviewOrder(filteredDebts),
    [debtDrag, filteredDebts]
  );

  const dropClassFor = (drag: ReturnType<typeof usePointerDrag>, id: string): DropClass => {
    if (drag.dropTarget?.targetId !== id) return "";
    return drag.dropTarget.position === "before" ? "drop-before" : "drop-after";
  };

  const handleRowKeyDown = (
    e: React.KeyboardEvent,
    drag: ReturnType<typeof usePointerDrag>,
    meta: DragItemMeta
  ) => {
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      drag.handleKeyboardReorder(meta, e.key === "ArrowUp" ? "up" : "down", false);
    }
  };

  const dueSubCount = useMemo(
    () =>
      subscriptions.filter(
        (s) => s.active && s.charged_in_cycle && s.is_due && s.payment_status === "Open"
      ).length,
    [subscriptions]
  );

  const expensesTotalCents = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount_cents, 0),
    [expenses]
  );

  const subscriptionsCycleTotalCents = useMemo(
    () =>
      subscriptions
        .filter((s) => s.active && s.charged_in_cycle)
        .reduce((sum, s) => sum + s.cycle_charge_cents, 0),
    [subscriptions]
  );

  // ---------------- Category helpers wired into every picker ----------------
  const handleUpdateCategoryColor = async (cat: CategoryView, nextColorToken: string) => {
    await onUpsertCategory({
      id: cat.id,
      title: cat.title,
      color_token: nextColorToken,
      scope: cat.scope,
    });
  };
  const handleRenameCategory = (categoryId: string, nextTitle: string) =>
    onRenameInline("Category", categoryId, nextTitle);
  const handleCreateCategory = (title: string, colorToken: string, scope: CategoryScope) =>
    onUpsertCategory({ id: null, title, color_token: colorToken, scope });

  const categoryPickerActions = {
    onCreateCategory: handleCreateCategory,
    onUpdateCategoryColor: handleUpdateCategoryColor,
    onRenameCategory: handleRenameCategory,
    onDeleteCategory,
  };

  // ---------------- Quick add ----------------
  const handleQuickAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    const cleanedTitle = sanitizeDashFree(expTitle);
    const parsed = parseDecimalToCentsClient(expAmount.trim(), false);
    if (!cleanedTitle) {
      expTitleRef.current?.focus();
      return;
    }
    if (parsed === null) {
      setExpError(`${t.colPrice}: ${t.quickAmountPlaceholder}`);
      return;
    }
    setExpSaving(true);
    try {
      const catId = await ensureCategoryInScope(expCategoryId, "SingleExpenses");
      const dateVal = cycle_header.today_date ?? todayCalendarDate();
      await onUpsertExpense({
        id: null,
        title: cleanedTitle,
        amount_raw: expAmount.trim(),
        occurred_date: dateVal,
        occurred_on: formatCalendarDateSlash(dateVal),
        category_id: catId,
        payment_status: expStatus,
      });
      setExpTitle("");
      setExpAmount("");
      expTitleRef.current?.focus();
    } catch (err) {
      setExpError(err instanceof Error ? err.message : t.addExpenseFailed);
    } finally {
      setExpSaving(false);
    }
  };

  const handleQuickAddSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubError(null);
    const cleanedTitle = sanitizeDashFree(subTitle);
    const parsed = parseDecimalToCentsClient(subAmount.trim(), false);
    if (!cleanedTitle) {
      subTitleRef.current?.focus();
      return;
    }
    if (parsed === null) {
      setSubError(`${t.colPrice}: ${t.quickAddAmountPlaceholder}`);
      return;
    }
    setSubSaving(true);
    try {
      const catId = await ensureCategoryInScope(subCategoryId, "Subscriptions");
      const today = cycle_header.today_date ?? todayCalendarDate();
      await onUpsertSubscription({
        id: null,
        title: cleanedTitle,
        amount_raw: subAmount.trim(),
        cadence: "Monthly",
        billing_day: Math.max(1, Math.min(31, today.day)),
        billing_month: null,
        category_id: catId,
        active: true,
      });
      setSubTitle("");
      setSubAmount("");
      subTitleRef.current?.focus();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : t.addSubscriptionFailed);
    } finally {
      setSubSaving(false);
    }
  };

  const handleCopyIbanClick = async (debtId: string) => {
    await onCopyIban(debtId);
    setCopiedDebtId(debtId);
    window.setTimeout(() => {
      setCopiedDebtId((prev) => (prev === debtId ? null : prev));
    }, 2000);
  };

  const switchLayout = (next: LayoutMode) => {
    setLayout(next);
  };

  const bumpRename = (key: string) =>
    setRenameTriggers((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));

  const runRowAction = async (fn: () => Promise<unknown> | unknown) => {
    setRowError(null);
    try {
      await fn();
    } catch (err) {
      setRowError(sanitizeDashFree(err instanceof Error ? err.message : t.actionFailed));
    }
  };

  // ---------------- Right-click menus ----------------
  const subscriptionMenu = (sub: SubscriptionView_Serialize): ContextMenuEntry[] => {
    const canToggle = sub.active && sub.charged_in_cycle;
    const isPaid = sub.payment_status === "Paid";
    const entries: ContextMenuEntry[] = [
      { id: "head", header: sub.title },
      { id: "rename", label: t.contextRename, icon: <RenameIcon />, onSelect: () => bumpRename(`sub:${sub.id}`) },
      { id: "edit", label: t.editItem, icon: <EditIcon />, onSelect: () => onEditSubscription(sub) },
    ];
    if (canToggle) {
      entries.push({
        id: "toggle",
        label: isPaid ? t.markAsOpen : t.markAsPaid,
        icon: <CheckIcon size={12} />,
        onSelect: () =>
          runRowAction(() => onTogglePaid("Subscription", sub.id, cycle_header.cycle_index)),
      });
    }
    entries.push({
      id: "pause",
      label: sub.active ? t.pauseSubscriptionHint : t.resumeSubscriptionHint,
      onSelect: () =>
        runRowAction(() =>
          onUpsertSubscription({
            id: sub.id,
            title: sub.title,
            amount_raw: centsToEuInput(sub.amount_cents),
            cadence: sub.cadence,
            billing_day: sub.billing_day,
            billing_month: sub.cadence === "Yearly" ? sub.billing_month ?? 0 : 0,
            category_id: sub.category_id,
            active: !sub.active,
          })
        ),
    });
    entries.push({ id: "sep", separator: true });
    entries.push({
      id: "delete",
      label: t.deleteItem,
      icon: <TrashIcon size={12} />,
      danger: true,
      onSelect: () => runRowAction(() => onDeleteSubscription(sub.id)),
    });
    return entries;
  };

  const expenseMenu = (exp: SingleExpenseView): ContextMenuEntry[] => [
    { id: "head", header: exp.title },
    { id: "rename", label: t.contextRename, icon: <RenameIcon />, onSelect: () => bumpRename(`exp:${exp.id}`) },
    { id: "edit", label: t.editItem, icon: <EditIcon />, onSelect: () => onEditExpense(exp) },
    {
      id: "toggle",
      label: exp.payment_status === "Paid" ? t.markAsOpen : t.markAsPaid,
      icon: <CheckIcon size={12} />,
      onSelect: () => runRowAction(() => onTogglePaid("SingleExpense", exp.id, exp.cycle_index)),
    },
    { id: "sep", separator: true },
    {
      id: "delete",
      label: t.deleteItem,
      icon: <TrashIcon size={12} />,
      danger: true,
      onSelect: () => runRowAction(() => onDeleteExpense(exp.id)),
    },
  ];

  const debtMenu = (debt: DebtObligationView_Serialize): ContextMenuEntry[] => {
    const entries: ContextMenuEntry[] = [
      { id: "head", header: debt.creditor_name },
      { id: "rename", label: t.contextRename, icon: <RenameIcon />, onSelect: () => bumpRename(`debt:${debt.id}`) },
      { id: "edit", label: t.editItem, icon: <EditIcon />, onSelect: () => onEditDebt(debt) },
      {
        id: "toggle",
        label: debt.payment_status === "Paid" ? t.markAsOpen : t.markAsPaid,
        icon: <CheckIcon size={12} />,
        onSelect: () => runRowAction(() => onTogglePaid("Debt", debt.id, cycle_header.cycle_index)),
      },
    ];
    if (debt.has_iban) {
      entries.push({
        id: "iban",
        label: t.copyIban,
        icon: <CopyIcon size={12} />,
        onSelect: () => runRowAction(() => handleCopyIbanClick(debt.id)),
      });
    }
    entries.push({ id: "sep", separator: true });
    entries.push({
      id: "delete",
      label: t.deleteItem,
      icon: <TrashIcon size={12} />,
      danger: true,
      onSelect: () => runRowAction(() => onDeleteDebt(debt.id)),
    });
    return entries;
  };

  const canAddExpense =
    sanitizeDashFree(expTitle).length > 0 && parseDecimalToCentsClient(expAmount.trim(), false) !== null;
  const canAddSub =
    sanitizeDashFree(subTitle).length > 0 && parseDecimalToCentsClient(subAmount.trim(), false) !== null;

  const renderDragHandle = (
    drag: ReturnType<typeof usePointerDrag>,
    meta: DragItemMeta
  ) => (
    <button
      type="button"
      className="drag-handle simple-drag-handle"
      onPointerDown={(e) => drag.startDrag(meta, e)}
      title={t.dragToReorder}
      aria-label={t.dragToReorder}
    >
      <DragGripIcon size={12} />
    </button>
  );

  const activeDrag = subDrag.dragging ?? expDrag.dragging ?? debtDrag.dragging;
  const activePointer = subDrag.dragging
    ? subDrag.pointer
    : expDrag.dragging
    ? expDrag.pointer
    : debtDrag.pointer;

  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `minmax(0, ${splitPct}%) 9px minmax(0, 1fr)`,
  };

  return (
    <div className={`simple-shell simple-1win-shell ${splitDragging ? "is-resizing" : ""}`}>
      {/* Slim Utility Bar */}
      <header className="simple-topbar simple-1win-topbar">
        <div className="simple-1win-topbar-inner">
          <div className="simple-topbar-left">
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
              <span className="cycle-switcher-label tabular-nums">
                {formatCycleRange(cycle_header.start_date, cycle_header.end_date)}
              </span>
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
              <button type="button" className="btn btn-sm" onClick={() => onChangeCycleOffset(0)}>
                {t.todayCycle}
              </button>
            )}
          </div>

          <div className="simple-topbar-right">
            <CategoryManagerButton
              categories={categories}
              showDebts={debts.length > 0 || payload.debt_module.enabled}
              onCreateCategory={handleCreateCategory}
              onRenameCategory={handleRenameCategory}
              onUpdateCategoryColor={handleUpdateCategoryColor}
              onDeleteCategory={onDeleteCategory}
            />

            <div className="layout-toggle-segmented" role="group" aria-label={t.layoutLabel}>
              <button
                type="button"
                className={`layout-toggle-btn ${layout === "default" ? "active" : ""}`}
                onClick={() => switchLayout("default")}
                title={t.layoutDefaultDesc}
              >
                {t.layoutDefault}
              </button>
              <button
                type="button"
                className={`layout-toggle-btn ${layout === "simple" ? "active" : ""}`}
                onClick={() => switchLayout("simple")}
                title={t.layoutSimpleDesc}
              >
                {t.layoutSimple}
              </button>
            </div>

            <button
              type="button"
              className="btn btn-sm simple-settings-btn"
              onClick={() => {
                setSettingsDrawerOpen(true);
              }}
              title={t.settingsButton}
              aria-label={t.settingsButton}
            >
              <SettingsIconSvg />
              <span>{t.settingsButton}</span>
            </button>
          </div>
        </div>
      </header>

      {guard_notice && (
        <div className="guard-banner simple-1win-guard" role="alert">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangleIcon size={15} className="text-amber" />
            <span>
              {`${t.guardNoticeBannerPrefix}${guard_notice.latest_process_name}${t.guardNoticeBannerSuffix}`}
            </span>
          </div>
          <div className="guard-banner-actions">
            <button type="button" className="btn btn-sm" onClick={onOpenGuardLog}>
              {t.inspectLocalLog}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onDismissGuardNotice}>
              {t.dismiss}
            </button>
          </div>
        </div>
      )}

      {rowError && (
        <div className="error-banner simple-1win-guard" role="status">
          <span>{rowError}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRowError(null)}>
            {t.dismiss}
          </button>
        </div>
      )}

      {/* 1-Window Framed 2×2 Layout with a draggable middle bar */}
      <main className="simple-1win-stage">
        <div ref={gridRef} className="simple-window-grid has-split" style={gridStyle}>
          {/* TOP-LEFT CELL: Gehalt */}
          <section className="simple-cell simple-cell-salary" aria-label={t.simpleSalaryHeading}>
            <button
              type="button"
              className="simple-salary-trigger"
              onClick={() => onOpenEntryModal("income")}
              title={t.adjustSalaryButton}
            >
              <div className="simple-salary-head-row">
                <span className="simple-salary-heading">{t.simpleSalaryHeading}</span>
                <span className="simple-salary-edit-hint">
                  {t.paydayShortPrefix} {salary_schedule.payday_day}
                </span>
              </div>
              <div className="simple-salary-amount tabular-nums selectable-text">
                {rollover_strip.salary_formatted}
              </div>
              {rollover_strip.previous_carryover_cents !== 0 && (
                <div className="simple-salary-sub tabular-nums">
                  {t.heroCarryoverPrefix}: {rollover_strip.previous_carryover_formatted}
                </div>
              )}
            </button>
          </section>

          {/* Draggable middle bar between left and right column */}
          <div
            className={`simple-split-divider ${splitDragging ? "is-dragging" : ""}`}
            role="separator"
            aria-orientation="vertical"
            aria-label={t.splitResizeHint}
            aria-valuemin={SPLIT_MIN_PCT}
            aria-valuemax={SPLIT_MAX_PCT}
            aria-valuenow={Math.round(splitPct)}
            tabIndex={0}
            title={t.splitResizeHint}
            onPointerDown={handleSplitPointerDown}
            onPointerMove={handleSplitPointerMove}
            onPointerUp={handleSplitPointerUp}
            onPointerCancel={handleSplitPointerUp}
            onDoubleClick={() => commitSplit(SIMPLE_SPLIT_DEFAULT_PCT)}
            onKeyDown={handleSplitKeyDown}
          >
            <span className="simple-split-grip" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>

          {/* TOP-RIGHT CELL: Bezahlt | Offen | Frei */}
          <section className="simple-cell simple-cell-summary" aria-label={t.heroAvailableLabel}>
            <div className="simple-pof-bar">
              <button
                type="button"
                className={`simple-pof-item is-paid ${statusFilter === "paid" ? "is-active" : ""}`}
                onClick={() => setStatusFilter((prev) => (prev === "paid" ? "all" : "paid"))}
                title={t.paidFilter}
              >
                <span className="simple-pof-label">{t.heroLegendPaid}</span>
                <span className="simple-pof-value tabular-nums selectable-text">
                  {fmt(paidCents)}
                </span>
              </button>

              <span className="simple-pof-sep" aria-hidden="true">
                |
              </span>

              <button
                type="button"
                className={`simple-pof-item is-open ${statusFilter === "open" ? "is-active" : ""}`}
                onClick={() => setStatusFilter((prev) => (prev === "open" ? "all" : "open"))}
                title={t.openFilter}
              >
                <span className="simple-pof-label">{t.heroLegendOpen}</span>
                <span className="simple-pof-value tabular-nums selectable-text">
                  {fmt(openCents)}
                </span>
              </button>

              <span className="simple-pof-sep" aria-hidden="true">
                |
              </span>

              <button
                type="button"
                className={`simple-pof-item is-free ${
                  rollover_strip.available_is_negative ? "is-negative" : ""
                } ${statusFilter === "all" ? "is-active" : ""}`}
                onClick={() => setStatusFilter("all")}
                title={rollover_strip.available_is_negative ? t.overdraftLabel : t.allFilter}
              >
                <span className="simple-pof-label">
                  {rollover_strip.available_is_negative ? t.overdraftLabel : t.heroLegendFree}
                </span>
                <span className="simple-pof-value tabular-nums selectable-text">
                  {rollover_strip.available_for_next_cycle_formatted}
                </span>
              </button>
            </div>

            <div className="simple-pof-progress" aria-hidden="true">
              <span className="simple-pof-seg-paid" style={{ width: barPaidPct }} />
              <span className="simple-pof-seg-open" style={{ width: barOpenPct }} />
              <span className="simple-pof-seg-free" style={{ width: barFreePct }} />
            </div>
          </section>

          {/* BOTTOM-LEFT CELL: Abos (with optional Debts switch if debts exist) */}
          <section className="simple-cell simple-cell-subs" aria-label={t.simpleSubsHeading}>
            <div className="simple-pane-header">
              <div className="simple-pane-title-group">
                <h2 className="simple-pane-title is-subs">
                  {leftTab === "subs" ? t.simpleSubsHeading : t.debtsButton}
                </h2>
                <span className="simple-section-count tabular-nums">
                  {leftTab === "subs" ? filteredSubscriptions.length : filteredDebts.length}
                </span>
              </div>

              <div className="simple-pane-header-right">
                {leftTab === "subs" && (
                  <span className="simple-pane-total tabular-nums selectable-text">
                    {fmt(subscriptionsCycleTotalCents)}
                  </span>
                )}
                {leftTab === "subs" && dueSubCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-emerald"
                    onClick={onMarkDueSubscriptionsPaid}
                    title={t.markDueItemsPaid}
                  >
                    <SparkleCheckIcon size={12} />
                    <span>{dueSubCount}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => onOpenEntryModal(leftTab === "subs" ? "subscription" : "debt")}
                  title={t.moreOptionsHint}
                  aria-label={t.moreOptionsHint}
                >
                  <PlusIcon size={12} />
                </button>
              </div>
            </div>

            {/* Inline Quick-Add for Abos */}
            {leftTab === "subs" && (
              <form className="simple-sub-quickadd" onSubmit={handleQuickAddSubscription}>
                <input
                  ref={subTitleRef}
                  type="text"
                  className="simple-cell-input"
                  value={subTitle}
                  onChange={(e) => {
                    setSubTitle(sanitizeLiveTextInput(e.target.value));
                    if (subError) setSubError(null);
                  }}
                  onKeyDown={blockMinusKeyDown}
                  placeholder={t.quickAddSubShortPlaceholder}
                  aria-label={t.quickAddSubShortPlaceholder}
                  autoComplete="off"
                />
                <div className="simple-sub-quickadd-row2">
                  <CategoryPicker
                    scope="Subscriptions"
                    variant="pill"
                    categories={categories}
                    selectedId={subCategoryId || (subCategories[0]?.id ?? "")}
                    onSelect={setSubCategoryId}
                    {...categoryPickerActions}
                  />
                  <div className="simple-inline-price-wrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      className="simple-cell-input simple-price-input tabular-nums"
                      value={subAmount}
                      onKeyDown={blockMinusKeyDown}
                      onChange={(e) => {
                        setSubAmount(sanitizeCurrencyInput(e.target.value));
                        if (subError) setSubError(null);
                      }}
                      placeholder={t.quickAddAmountPlaceholder}
                      aria-label={t.colPrice}
                      autoComplete="off"
                    />
                    <span className="simple-price-currency">{currency}</span>
                  </div>
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary simple-inline-add-btn"
                    disabled={!canAddSub || subSaving}
                    title={t.quickAddSubmit}
                    aria-label={t.quickAddSubmit}
                  >
                    <PlusIcon size={12} />
                  </button>
                </div>
                {subError && <div className="simple-inline-error">{subError}</div>}
              </form>
            )}

            {/* Independently Scrollable Abos / Debts List */}
            <div className="simple-pane-scroll">
              {leftTab === "subs" ? (
                orderedSubscriptions.length === 0 ? (
                  <div className="simple-empty-row">{t.noSubscriptions}</div>
                ) : (
                  <div className="simple-compact-list">
                    {orderedSubscriptions.map((sub) => {
                      const isPaid = sub.payment_status === "Paid";
                      const canToggle = sub.active && sub.charged_in_cycle;
                      const meta: DragItemMeta = {
                        id: sub.id,
                        label: sub.title,
                        subtitle: sub.charged_in_cycle ? sub.cycle_charge_formatted : sub.amount_formatted,
                        categoryId: null,
                        sortRank: sub.sort_rank,
                      };
                      const statusText = paymentStatusLabel(t, sub.payment_status);
                      return (
                        <div
                          key={sub.id}
                          data-sub-drag-id={sub.id}
                          className={`simple-sub-row ${isPaid ? "is-paid" : ""} ${
                            !sub.active ? "is-paused" : ""
                          } ${subDrag.dragging?.id === sub.id ? "is-dragging" : ""} ${dropClassFor(
                            subDrag,
                            sub.id
                          )}`}
                          onContextMenu={(e) => ctx.openAt(e, subscriptionMenu(sub))}
                          onKeyDown={(e) => handleRowKeyDown(e, subDrag, meta)}
                        >
                          {renderDragHandle(subDrag, meta)}
                          {canToggle ? (
                            <button
                              type="button"
                              className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                              onClick={() =>
                                onTogglePaid("Subscription", sub.id, cycle_header.cycle_index)
                              }
                              title={statusText}
                              aria-label={`${sub.title}: ${statusText}`}
                            >
                              {isPaid && <CheckIcon size={11} />}
                            </button>
                          ) : (
                            <span className="status-badge" style={{ fontSize: 10 }}>
                              {!sub.active
                                ? subscriptionStateLabel(t, sub.active)
                                : cadenceLabel(t, sub.cadence)}
                            </span>
                          )}

                          <div className="simple-sub-main">
                            <div className="simple-sub-top">
                              <div className="simple-row-title">
                                <InlineEditableText
                                  value={sub.title}
                                  editingTrigger={renameTriggers[`sub:${sub.id}`] ?? 0}
                                  onCommit={(nextTitle) =>
                                    onRenameInline("Subscription", sub.id, nextTitle)
                                  }
                                />
                              </div>
                              <div className="simple-row-amount tabular-nums selectable-text">
                                {sub.charged_in_cycle
                                  ? sub.cycle_charge_formatted
                                  : sub.amount_formatted}
                              </div>
                            </div>
                            <div className="simple-sub-bottom">
                              <CategoryPicker
                                variant="pill"
                                scope="Subscriptions"
                                categories={categories}
                                selectedId={sub.category_id}
                                onSelect={(nextCatId) =>
                                  onMoveRank("Subscription", sub.id, nextCatId, null, null)
                                }
                                {...categoryPickerActions}
                              />
                              <span className="simple-row-sub tabular-nums">
                                {billingDayLabel(t, sub.billing_day)}
                                {sub.cadence === "Yearly" ? ` · ${cadenceLabel(t, sub.cadence)}` : ""}
                              </span>
                              <div className="simple-row-actions row-hover-actions">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-ghost"
                                  style={{ height: 22, padding: "0 6px", fontSize: 11 }}
                                  onClick={() => onEditSubscription(sub)}
                                >
                                  {t.editItem}
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 22, height: 22 }}
                                  onClick={() => runRowAction(() => onDeleteSubscription(sub.id))}
                                  title={t.deleteItem}
                                  aria-label={t.deleteItem}
                                >
                                  <TrashIcon size={12} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : orderedDebts.length === 0 ? (
                <div className="simple-empty-row">{t.noDebts}</div>
              ) : (
                <div className="simple-compact-list">
                  {orderedDebts.map((debt) => {
                    const isPaid = debt.payment_status === "Paid";
                    const statusText = paymentStatusLabel(t, debt.payment_status);
                    const meta: DragItemMeta = {
                      id: debt.id,
                      label: debt.creditor_name,
                      subtitle: debt.monthly_installment_formatted,
                      categoryId: null,
                      sortRank: debt.sort_rank,
                    };
                    return (
                      <div
                        key={debt.id}
                        data-debt-drag-id={debt.id}
                        className={`simple-sub-row ${isPaid ? "is-paid" : ""} ${
                          !debt.active ? "is-paused" : ""
                        } ${debtDrag.dragging?.id === debt.id ? "is-dragging" : ""} ${dropClassFor(
                          debtDrag,
                          debt.id
                        )}`}
                        onContextMenu={(e) => ctx.openAt(e, debtMenu(debt))}
                        onKeyDown={(e) => handleRowKeyDown(e, debtDrag, meta)}
                      >
                        {renderDragHandle(debtDrag, meta)}
                        <button
                          type="button"
                          className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                          onClick={() => onTogglePaid("Debt", debt.id, cycle_header.cycle_index)}
                          title={statusText}
                          aria-label={`${debt.creditor_name}: ${statusText}`}
                        >
                          {isPaid && <CheckIcon size={11} />}
                        </button>
                        <div className="simple-sub-main">
                          <div className="simple-sub-top">
                            <div className="simple-row-title">
                              <InlineEditableText
                                value={debt.creditor_name}
                                editingTrigger={renameTriggers[`debt:${debt.id}`] ?? 0}
                                onCommit={(nextTitle) =>
                                  onRenameInline("Debt", debt.id, nextTitle)
                                }
                              />
                            </div>
                            <div className="simple-row-amount tabular-nums selectable-text">
                              {debt.monthly_installment_formatted}
                            </div>
                          </div>
                          <div className="simple-sub-bottom">
                            <span className="simple-row-sub tabular-nums">
                              {debt.payoff_percent}% · {debt.remaining_balance_formatted}{" "}
                              {t.debtRemainingSuffix}
                            </span>
                            <div className="simple-row-actions row-hover-actions">
                              {debt.has_iban && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  style={{ width: 22, height: 22 }}
                                  onClick={() => handleCopyIbanClick(debt.id)}
                                  title={debt.iban_masked || t.copyIban}
                                >
                                  {copiedDebtId === debt.id ? (
                                    <CheckIcon size={11} />
                                  ) : (
                                    <CopyIcon size={11} />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm btn-ghost"
                                style={{ height: 22, padding: "0 6px", fontSize: 11 }}
                                onClick={() => onEditDebt(debt)}
                              >
                                {t.editItem}
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 22, height: 22 }}
                                onClick={() => runRowAction(() => onDeleteDebt(debt.id))}
                                title={t.deleteItem}
                                aria-label={t.deleteItem}
                              >
                                <TrashIcon size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Subtle footer switcher ONLY if user has debts */}
            {debts.length > 0 && (
              <div className="simple-left-footer-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === "subs"}
                  className={`simple-left-tab-btn ${leftTab === "subs" ? "active" : ""}`}
                  onClick={() => setLeftTab("subs")}
                >
                  {t.simpleSubsHeading} · {subscriptions.length}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === "debts"}
                  className={`simple-left-tab-btn ${leftTab === "debts" ? "active" : ""}`}
                  onClick={() => setLeftTab("debts")}
                >
                  {t.debtsButton} · {debts.length}
                </button>
              </div>
            )}
          </section>

          {/* BOTTOM-RIGHT CELL: Einmalausgaben (Name | Kategorie | Preis) */}
          <section
            className="simple-cell simple-cell-expenses"
            aria-label={t.simpleOneTimeHeading}
          >
            <div className="simple-pane-header">
              <div className="simple-pane-title-group">
                <h2 className="simple-pane-title is-expenses">{t.simpleOneTimeHeading}</h2>
                <span className="simple-section-count tabular-nums">
                  {filteredExpenses.length}
                </span>
                {statusFilter !== "all" && (
                  <button
                    type="button"
                    className="simple-active-filter-chip"
                    onClick={() => setStatusFilter("all")}
                    title={t.allFilter}
                  >
                    <span>{statusFilter === "paid" ? t.paidFilter : t.openFilter}</span>
                    <span>×</span>
                  </button>
                )}
              </div>

              <div className="simple-pane-header-right">
                <span className="simple-pane-total tabular-nums selectable-text">
                  {fmt(expensesTotalCents)}
                </span>
                <div className="simple-search-wrap simple-compact-search">
                  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
                    <path
                      d="M10.7 10.7L14 14"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    type="search"
                    className="simple-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchLabel + "..."}
                    aria-label={t.searchLabel}
                  />
                </div>
              </div>
            </div>

            {/* Column Header Bar: Name | Kategorie | Preis */}
            <div className="simple-expense-colhead" role="row">
              <span className="simple-col-check" />
              <span className="simple-col-name">{t.colName}</span>
              <span className="simple-col-cat">{t.colCategory}</span>
              <span className="simple-col-price">{t.colPrice}</span>
              <span className="simple-col-actions" />
            </div>

            {/* Inline Quick-Add Row aligned to Name | Kategorie | Preis */}
            <form className="simple-expense-quickadd" onSubmit={handleQuickAddExpense}>
              <button
                type="button"
                className={`simple-check-btn ${expStatus === "Paid" ? "checked" : ""}`}
                onClick={() => setExpStatus((s) => (s === "Paid" ? "Open" : "Paid"))}
                title={paymentStatusLabel(t, expStatus)}
                aria-label={paymentStatusLabel(t, expStatus)}
              >
                {expStatus === "Paid" && <CheckIcon size={11} />}
              </button>

              <input
                ref={expTitleRef}
                type="text"
                className="simple-cell-input"
                value={expTitle}
                onChange={(e) => {
                  setExpTitle(sanitizeLiveTextInput(e.target.value));
                  if (expError) setExpError(null);
                }}
                onKeyDown={blockMinusKeyDown}
                placeholder={t.quickAddNamePlaceholder}
                aria-label={t.colName}
                autoComplete="off"
              />

              <div className="simple-col-cat-cell">
                <CategoryPicker
                  scope="SingleExpenses"
                  variant="pill"
                  categories={categories}
                  selectedId={expCategoryId || (expenseCategories[0]?.id ?? "")}
                  onSelect={setExpCategoryId}
                  {...categoryPickerActions}
                />
              </div>

              <div className="simple-inline-price-wrap">
                <input
                  type="text"
                  inputMode="decimal"
                  className="simple-cell-input simple-price-input tabular-nums"
                  value={expAmount}
                  onKeyDown={blockMinusKeyDown}
                  onChange={(e) => {
                    setExpAmount(sanitizeCurrencyInput(e.target.value));
                    if (expError) setExpError(null);
                  }}
                  placeholder={t.quickAmountPlaceholder}
                  aria-label={t.colPrice}
                  autoComplete="off"
                />
                <span className="simple-price-currency">{currency}</span>
              </div>

              <button
                type="submit"
                className="btn btn-sm btn-primary simple-inline-add-btn"
                disabled={!canAddExpense || expSaving}
                title={t.quickAddSubmit}
                aria-label={t.quickAddSubmit}
              >
                <PlusIcon size={12} />
              </button>
            </form>
            {expError && (
              <div className="simple-inline-error" style={{ padding: "0 16px 6px" }}>
                {expError}
              </div>
            )}

            {/* Independently Scrollable One-Time Expenses List */}
            <div className="simple-pane-scroll">
              {orderedExpenses.length === 0 ? (
                <div className="simple-empty-row">
                  {expenses.length === 0 ? t.emptyCycleTitle : t.noMatchingExpenses}
                </div>
              ) : (
                <div className="simple-expense-rows">
                  {orderedExpenses.map((exp) => {
                    const isPaid = exp.payment_status === "Paid";
                    const statusText = paymentStatusLabel(t, exp.payment_status);
                    const meta: DragItemMeta = {
                      id: exp.id,
                      label: exp.title,
                      subtitle: exp.amount_formatted,
                      categoryId: null,
                      sortRank: exp.sort_rank,
                    };
                    return (
                      <div
                        key={exp.id}
                        data-exp-drag-id={exp.id}
                        className={`simple-expense-row ${isPaid ? "is-paid" : ""} ${
                          expDrag.dragging?.id === exp.id ? "is-dragging" : ""
                        } ${dropClassFor(expDrag, exp.id)}`}
                        onContextMenu={(e) => ctx.openAt(e, expenseMenu(exp))}
                        onKeyDown={(e) => handleRowKeyDown(e, expDrag, meta)}
                      >
                        <div className="simple-expense-check-cell">
                          {renderDragHandle(expDrag, meta)}
                          <button
                            type="button"
                            className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                            onClick={() => onTogglePaid("SingleExpense", exp.id, exp.cycle_index)}
                            title={statusText}
                            aria-label={`${exp.title}: ${statusText}`}
                          >
                            {isPaid && <CheckIcon size={11} />}
                          </button>
                        </div>

                        <div className="simple-expense-name-cell">
                          <div className="simple-row-title">
                            <InlineEditableText
                              value={exp.title}
                              editingTrigger={renameTriggers[`exp:${exp.id}`] ?? 0}
                              onCommit={(nextTitle) =>
                                onRenameInline("SingleExpense", exp.id, nextTitle)
                              }
                            />
                          </div>
                          <span className="simple-row-sub tabular-nums">
                            {formatDate(exp.occurred_date)}
                          </span>
                        </div>

                        <div className="simple-col-cat-cell">
                          <CategoryPicker
                            variant="pill"
                            scope="SingleExpenses"
                            categories={categories}
                            selectedId={exp.category_id}
                            onSelect={(nextCatId) =>
                              onMoveRank("SingleExpense", exp.id, nextCatId, null, null)
                            }
                            {...categoryPickerActions}
                          />
                        </div>

                        <div className="simple-row-amount tabular-nums selectable-text">
                          {exp.amount_formatted}
                        </div>

                        <div className="simple-row-actions row-hover-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onEditExpense(exp)}
                            title={t.editItem}
                            aria-label={t.editItem}
                          >
                            <EditIcon size={12} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => runRowAction(() => onDeleteExpense(exp.id))}
                            title={t.deleteItem}
                            aria-label={t.deleteItem}
                          >
                            <TrashIcon size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {activeDrag && (
        <div className="drag-ghost" style={{ left: activePointer.x + 14, top: activePointer.y + 10 }}>
          <span style={{ fontWeight: 600 }}>{activeDrag.label}</span>
          {activeDrag.subtitle && <span className="tabular-nums">{activeDrag.subtitle}</span>}
        </div>
      )}

      {ctx.menu}

      {/* Slide-Over Settings Drawer */}
      {settingsDrawerOpen && (
        <div
          className="simple-drawer-backdrop"
          onClick={() => setSettingsDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t.localVaultTitle}
        >
          <div className="simple-settings-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="simple-drawer-header">
              <div>
                <div className="page-caption">
                  {payload.settings.portable_mode ? t.portableModeLabel : t.standardModeLabel}
                </div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{t.localVaultTitle}</h2>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSettingsDrawerOpen(false)}
              >
                {t.close}
              </button>
            </div>
            <div className="simple-drawer-body">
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
          </div>
        </div>
      )}
    </div>
  );
};

const SettingsIconSvg: React.FC = () => (
  <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M8 1.8v1.6M8 12.6v1.6M14.2 8h-1.6M3.4 8H1.8M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7 3.6 3.6"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <circle cx="8" cy="8" r="4.4" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
