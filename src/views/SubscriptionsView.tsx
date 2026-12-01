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
  CategoryView,
  DashboardBootstrapPayload_Serialize,
  ItemKind,
  RankEntityKind,
  RenameEntityKind,
  SubscriptionView_Serialize,
  UpsertCategoryInput_Deserialize,
  UpsertSubscriptionInput_Deserialize,
} from "../bindings";
import {
  blockMinusKeyDown,
  CATEGORY_COLOR_OPTIONS,
  centsToEuInput,
  formatBillingDayBadge,
  formatCalendarDateHuman,
  formatCentsClient,
  MONTH_NAMES_FULL,
  parseDecimalToCentsClient,
  resolveCategoryColor,
  sanitizeCurrencyInput,
  sanitizeDashFree,
  sanitizeLiveTextInput,
  stepCalendarDate,
} from "../api/client";
import { CategoryPicker, ColorPaletteSelector } from "../components/CategoryPicker";
import { ContextMenuEntry, useContextMenu } from "../components/ContextMenu";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DragGripIcon,
  PlusIcon,
  SparkleCheckIcon,
  TrashIcon,
} from "../components/Icons";
import { InlineEditableText } from "../components/InlineEditableText";
import { usePointerDrag } from "../components/usePointerDrag";
import { useI18n } from "../i18n";
import { paymentStatusLabel } from "../i18n/labels";
import { STRINGS } from "../strings";

export interface SubscriptionsViewProps {
  payload: DashboardBootstrapPayload_Serialize;
  onUpsertSubscription: (input: UpsertSubscriptionInput_Deserialize) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onTogglePaid: (kind: ItemKind, id: string, cycleIndex: number) => Promise<void>;
  onMarkDueSubscriptionsPaid: () => Promise<void>;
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
}

interface QuickAddDraft {
  title: string;
  amount: string;
  day: string;
  cadence: BillingCadence;
}

const DEFAULT_QUICK_DRAFT: QuickAddDraft = {
  title: "",
  amount: "",
  day: "1",
  cadence: "Monthly",
};

interface OneClickTitleCellProps {
  value: string;
  subtitle?: string;
  onCommit: (nextTitle: string) => Promise<void>;
}

const OneClickTitleCell: React.FC<OneClickTitleCellProps> = ({
  value,
  subtitle,
  onCommit,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancellingRef = useRef(false);
  const committingRef = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      cancellingRef.current = false;
      committingRef.current = false;
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => {
    cancellingRef.current = false;
    committingRef.current = false;
    setDraft(value);
    setEditing(true);
  };

  const cancel = () => {
    cancellingRef.current = true;
    setDraft(value);
    setEditing(false);
  };

  const commit = async () => {
    if (cancellingRef.current || committingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const cleaned = sanitizeDashFree(draft);
    setEditing(false);
    if (!cleaned || cleaned === value) {
      setDraft(value);
      return;
    }
    committingRef.current = true;
    try {
      await onCommit(cleaned);
    } catch {
      setDraft(value);
    } finally {
      committingRef.current = false;
    }
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        className="inline-rename-input"
        value={draft}
        onChange={(e) => setDraft(sanitizeLiveTextInput(e.target.value))}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          blockMinusKeyDown(e);
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            void commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        aria-label="Subscription title"
        style={{ width: "100%", maxWidth: 280, fontWeight: 600 }}
      />
    );
  }

  const safeTitle = sanitizeDashFree(value);

  return (
    <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
      <button
        type="button"
        className="inline-rename-trigger selectable-text"
        title="Click or press Enter or F2 to rename"
        aria-label={`Rename ${safeTitle}`}
        onClick={(e) => {
          e.stopPropagation();
          startEdit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "F2") {
            e.preventDefault();
            e.stopPropagation();
            startEdit();
          }
        }}
        style={{
          border: "none",
          background: "transparent",
          fontWeight: 600,
          fontSize: 13,
          textAlign: "left",
          cursor: "text",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
        }}
      >
        {safeTitle}
      </button>
      {subtitle && (
        <span
          className="tabular-nums"
          style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.2 }}
        >
          {sanitizeDashFree(subtitle)}
        </span>
      )}
    </div>
  );
};

interface OneClickDayCellProps {
  billingDay: number;
  onCommitDay: (nextDay: number) => Promise<void>;
}

const OneClickDayCell: React.FC<OneClickDayCellProps> = ({
  billingDay,
  onCommitDay,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(billingDay));
  const inputRef = useRef<HTMLInputElement>(null);
  const cancellingRef = useRef(false);
  const committingRef = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(String(billingDay));
    }
  }, [billingDay, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      cancellingRef.current = false;
      committingRef.current = false;
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => {
    cancellingRef.current = false;
    committingRef.current = false;
    setDraft(String(billingDay));
    setEditing(true);
  };

  const cancel = () => {
    cancellingRef.current = true;
    setDraft(String(billingDay));
    setEditing(false);
  };

  const commit = async () => {
    if (cancellingRef.current || committingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const parsed = Number.parseInt(draft.trim(), 10);
    setEditing(false);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 31 || parsed === billingDay) {
      setDraft(String(billingDay));
      return;
    }
    committingRef.current = true;
    try {
      await onCommitDay(parsed);
    } catch {
      setDraft(String(billingDay));
    } finally {
      committingRef.current = false;
    }
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        className="inline-rename-input tabular-nums"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          blockMinusKeyDown(e);
          if (e.key === "ArrowUp") {
            e.preventDefault();
            const curr = Number.parseInt(draft || String(billingDay), 10) || billingDay;
            setDraft(String(Math.min(31, curr + 1)));
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            const curr = Number.parseInt(draft || String(billingDay), 10) || billingDay;
            setDraft(String(Math.max(1, curr - 1)));
          } else if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            void commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        title={STRINGS.billingDayHint}
        aria-label={STRINGS.billingDayHint}
        style={{ width: 52, textAlign: "center", fontWeight: 600 }}
      />
    );
  }

  const badgeLabel = formatBillingDayBadge(billingDay);

  return (
    <button
      type="button"
      className="status-badge tabular-nums"
      title={STRINGS.billingDayHint}
      aria-label={`${STRINGS.billingDayHint}: ${badgeLabel}`}
      onClick={(e) => {
        e.stopPropagation();
        startEdit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "F2") {
          e.preventDefault();
          e.stopPropagation();
          startEdit();
        }
      }}
      style={{ cursor: "pointer", height: 22 }}
    >
      {badgeLabel}
    </button>
  );
};

interface OneClickAmountCellProps {
  amountCents: number;
  amountFormatted: string;
  active: boolean;
  cadence: BillingCadence;
  onCommitAmount: (amountRaw: string) => Promise<void>;
}

const OneClickAmountCell: React.FC<OneClickAmountCellProps> = ({
  amountCents,
  amountFormatted,
  active,
  cadence,
  onCommitAmount,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => centsToEuInput(amountCents));
  const inputRef = useRef<HTMLInputElement>(null);
  const cancellingRef = useRef(false);
  const committingRef = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(centsToEuInput(amountCents));
    }
  }, [amountCents, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      cancellingRef.current = false;
      committingRef.current = false;
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => {
    cancellingRef.current = false;
    committingRef.current = false;
    setDraft(centsToEuInput(amountCents));
    setEditing(true);
  };

  const cancel = () => {
    cancellingRef.current = true;
    setDraft(centsToEuInput(amountCents));
    setEditing(false);
  };

  const commit = async () => {
    if (cancellingRef.current || committingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const trimmed = draft.trim();
    const parsedCents = parseDecimalToCentsClient(trimmed, false);
    setEditing(false);
    if (parsedCents === null || parsedCents === amountCents) {
      setDraft(centsToEuInput(amountCents));
      return;
    }
    committingRef.current = true;
    try {
      await onCommitAmount(trimmed);
    } catch {
      setDraft(centsToEuInput(amountCents));
    } finally {
      committingRef.current = false;
    }
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        className="inline-rename-input tabular-nums"
        value={draft}
        onKeyDown={(e) => {
          blockMinusKeyDown(e);
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            void commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        onChange={(e) => setDraft(sanitizeCurrencyInput(e.target.value))}
        onBlur={() => void commit()}
        onClick={(e) => e.stopPropagation()}
        title="Enter positive billing amount"
        aria-label="Edit subscription billing amount"
        style={{ width: 96, textAlign: "right", fontWeight: 600 }}
      />
    );
  }

  const safeAmount = sanitizeDashFree(amountFormatted);

  return (
    <button
      type="button"
      className={`inline-rename-trigger tabular-nums selectable-text ${
        active ? "text-coral" : ""
      }`}
      title="Click or press Enter or F2 to edit amount"
      aria-label={`Edit amount ${safeAmount}`}
      onClick={(e) => {
        e.stopPropagation();
        startEdit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "F2") {
          e.preventDefault();
          e.stopPropagation();
          startEdit();
        }
      }}
      style={{
        border: "none",
        background: "transparent",
        fontWeight: 600,
        minWidth: 96,
        justifyContent: "flex-end",
        textAlign: "right",
        cursor: "text",
        color: active ? undefined : "var(--text-secondary)",
      }}
    >
      <span>{safeAmount}</span>
      {cadence === "Yearly" && (
        <span style={{ fontSize: 10.5, color: "var(--text-muted)", marginLeft: 3 }}>
          {STRINGS.perYearUnit}
        </span>
      )}
    </button>
  );
};

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  payload,
  onUpsertSubscription,
  onDeleteSubscription,
  onTogglePaid,
  onMarkDueSubscriptionsPaid,
  onMoveRank,
  onRenameInline,
  onUpsertCategory,
  onDeleteCategory,
}) => {
  const { t } = useI18n();
  const ctx = useContextMenu();
  const { categories, subscriptions, cycle_header, salary_schedule } = payload;

  const [workbenchError, setWorkbenchError] = useState<string | null>(null);
  const [markingDue, setMarkingDue] = useState(false);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);

  // Groups start collapsed; only groups the user opens are tracked here.
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});
  const [showTimeline, setShowTimeline] = useState(false);
  const [colorPickerCatId, setColorPickerCatId] = useState<string | null>(null);
  const [confirmReassignCatId, setConfirmReassignCatId] = useState<string | null>(null);

  const [quickDrafts, setQuickDrafts] = useState<Record<string, QuickAddDraft>>({});
  const [submittingCatId, setSubmittingCatId] = useState<string | null>(null);
  const quickTitleRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [newCatTitle, setNewCatTitle] = useState("");
  const [newCatColor, setNewCatColor] = useState<string>(CATEGORY_COLOR_OPTIONS[0].hex);
  const [newCatColorOpen, setNewCatColorOpen] = useState(false);
  const [creatingCat, setCreatingCat] = useState(false);

  const runSafe = async (fn: () => Promise<unknown>) => {
    setWorkbenchError(null);
    try {
      await fn();
    } catch (err) {
      const msg =
        err instanceof Error
          ? sanitizeDashFree(err.message)
          : "Unable to complete subscription update.";
      setWorkbenchError(msg);
    }
  };

  // Categories scoped to Subscriptions (plus any extra category referenced by an existing subscription)
  const baseCategories = useMemo(() => {
    const subScoped = categories.filter((c) => c.scope === "Subscriptions");
    if (subScoped.length === 0) return categories;
    const subIds = new Set(subScoped.map((c) => c.id));
    const referencedExtras = categories.filter(
      (c) => !subIds.has(c.id) && subscriptions.some((s) => s.category_id === c.id)
    );
    return referencedExtras.length > 0 ? [...subScoped, ...referencedExtras] : subScoped;
  }, [categories, subscriptions]);

  // Independent pointer drag for Category groups
  const catDragMetas = useMemo(
    () =>
      baseCategories.map((c) => ({
        id: c.id,
        label: sanitizeDashFree(c.title),
        subtitle: `${subscriptions.filter((s) => s.category_id === c.id).length} items`,
        categoryId: null,
        sortRank: c.sort_rank,
      })),
    [baseCategories, subscriptions]
  );

  const catDrag = usePointerDrag({
    items: catDragMetas,
    itemAttr: "data-drag-subcat-id",
    categoryAttr: "data-unused-cat",
    dropContainerAttr: "",
    onReorder: (id, _targetCatId, prevRank, nextRank) =>
      runSafe(() => onMoveRank("Category", id, null, prevRank, nextRank)),
  });

  const orderedCategories = useMemo(
    () => catDrag.applyPreviewOrder(baseCategories),
    [catDrag, baseCategories]
  );

  // Independent pointer drag for Subscription rows within or across Category groups
  const subDragMetas = useMemo(
    () =>
      subscriptions.map((s) => ({
        id: s.id,
        label: sanitizeDashFree(s.title),
        subtitle: sanitizeDashFree(s.amount_formatted),
        categoryId: s.category_id,
        sortRank: s.sort_rank,
      })),
    [subscriptions]
  );

  const subDrag = usePointerDrag({
    items: subDragMetas,
    itemAttr: "data-drag-item-id",
    categoryAttr: "data-drag-category-id",
    dropContainerAttr: "data-drop-category-id",
    onReorder: (id, targetCatId, prevRank, nextRank) =>
      runSafe(() => onMoveRank("Subscription", id, targetCatId, prevRank, nextRank)),
  });

  const orderedSubscriptions = useMemo(
    () => subDrag.applyPreviewOrder(subscriptions),
    [subDrag, subscriptions]
  );

  // Live Workbench Metrics
  const metrics = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.active);
    const pausedSubs = subscriptions.filter((s) => !s.active);
    const dueSubs = subscriptions.filter((s) => s.active && s.is_due);
    const paidActiveSubs = activeSubs.filter((s) => s.payment_status === "Paid");
    const yearlyCount = activeSubs.filter((s) => s.cadence === "Yearly").length;

    const activeMonthlyCents = activeSubs.reduce(
      (sum, s) => sum + s.monthly_equivalent_cents,
      0
    );
    const settledMonthlyCents = paidActiveSubs.reduce(
      (sum, s) => sum + s.monthly_equivalent_cents,
      0
    );
    const pausedMonthlyCents = pausedSubs.reduce(
      (sum, s) => sum + s.monthly_equivalent_cents,
      0
    );

    return {
      activeCount: activeSubs.length,
      pausedCount: pausedSubs.length,
      dueCount: dueSubs.length,
      paidActiveCount: paidActiveSubs.length,
      yearlyCount,
      activeMonthlyCents,
      settledMonthlyCents,
      pausedMonthlyCents,
    };
  }, [subscriptions]);

  // Visual 31 Day Payday Cycle Timeline slots
  const timelineSlots = useMemo(() => {
    const totalDays = Math.max(1, Math.min(35, cycle_header.cycle_days || 30));
    const bySlot = new Map<number, SubscriptionView_Serialize[]>();
    for (const sub of orderedSubscriptions) {
      if (!sub.active) continue;
      const clampedOffset = Math.max(0, Math.min(totalDays - 1, sub.cycle_day_offset));
      const existing = bySlot.get(clampedOffset);
      if (existing) {
        existing.push(sub);
      } else {
        bySlot.set(clampedOffset, [sub]);
      }
    }

    return Array.from({ length: totalDays }, (_, slotIdx) => {
      const date = stepCalendarDate(cycle_header.start_date, slotIdx);
      const dateHuman = formatCalendarDateHuman(date);
      const items = bySlot.get(slotIdx) ?? [];
      const isToday = cycle_header.today_day_offset === slotIdx;
      const hasItems = items.length > 0;
      const hasDue = items.some((s) => s.is_due);
      const allPaid = hasItems && items.every((s) => s.payment_status === "Paid");

      return {
        slotIdx,
        date,
        dateHuman,
        items,
        isToday,
        hasItems,
        hasDue,
        allPaid,
      };
    });
  }, [
    cycle_header.cycle_days,
    cycle_header.start_date,
    cycle_header.today_day_offset,
    orderedSubscriptions,
  ]);

  const activeSelectedSlot = useMemo(() => {
    if (selectedSlotIdx === null) return null;
    const slot = timelineSlots[selectedSlotIdx];
    if (!slot || slot.items.length === 0) return null;
    return slot;
  }, [selectedSlotIdx, timelineSlots]);

  const handleMarkAllDuePaid = async () => {
    if (metrics.dueCount === 0 || markingDue) return;
    setMarkingDue(true);
    try {
      await runSafe(() => onMarkDueSubscriptionsPaid());
    } finally {
      setMarkingDue(false);
    }
  };

  const getDraft = (catId: string): QuickAddDraft =>
    quickDrafts[catId] ?? DEFAULT_QUICK_DRAFT;

  const updateDraft = (catId: string, patch: Partial<QuickAddDraft>) => {
    setQuickDrafts((prev) => ({
      ...prev,
      [catId]: {
        ...(prev[catId] ?? DEFAULT_QUICK_DRAFT),
        ...patch,
      },
    }));
  };

  const handleQuickAddSubmit = async (catId: string) => {
    if (submittingCatId === catId) return;
    const draft = getDraft(catId);
    const cleanTitle = sanitizeDashFree(draft.title);
    const cleanAmount = draft.amount.trim();
    const parsedCents = parseDecimalToCentsClient(cleanAmount, false);
    const parsedDay = Number.parseInt(draft.day.trim(), 10);

    if (!cleanTitle) {
      setWorkbenchError("Enter a subscription title.");
      return;
    }
    if (parsedCents === null) {
      setWorkbenchError(
        "Enter a valid positive amount with up to 2 decimal places (e.g. 14,99)."
      );
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
      setWorkbenchError("Billing day must be between 1 and 31.");
      return;
    }

    setWorkbenchError(null);
    setSubmittingCatId(catId);
    try {
      await onUpsertSubscription({
        id: null,
        title: cleanTitle,
        amount_raw: cleanAmount,
        billing_day: parsedDay,
        category_id: catId,
        active: true,
        cadence: draft.cadence,
      });
      setQuickDrafts((prev) => ({
        ...prev,
        [catId]: { ...DEFAULT_QUICK_DRAFT },
      }));
      window.requestAnimationFrame(() => {
        quickTitleRefs.current[catId]?.focus();
      });
    } catch (err) {
      setWorkbenchError(
        err instanceof Error
          ? sanitizeDashFree(err.message)
          : "Unable to add subscription."
      );
    } finally {
      setSubmittingCatId(null);
    }
  };

  const handleQuickInputKeyDown = (
    catId: string,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    blockMinusKeyDown(e);
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      void handleQuickAddSubmit(catId);
    }
  };

  const handleCreateCategoryGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingCat) return;
    const cleanTitle = sanitizeDashFree(newCatTitle);
    if (!cleanTitle) return;

    setWorkbenchError(null);
    setCreatingCat(true);
    try {
      await onUpsertCategory({
        id: null,
        title: cleanTitle,
        color_token: newCatColor,
        scope: "Subscriptions",
      });
      setNewCatTitle("");
      const currIdx = CATEGORY_COLOR_OPTIONS.findIndex(
        (opt) => opt.hex.toLowerCase() === newCatColor.toLowerCase()
      );
      const nextIdx = (currIdx + 1) % CATEGORY_COLOR_OPTIONS.length;
      setNewCatColor(CATEGORY_COLOR_OPTIONS[nextIdx].hex);
    } catch (err) {
      setWorkbenchError(
        err instanceof Error
          ? sanitizeDashFree(err.message)
          : "Unable to create category group."
      );
    } finally {
      setCreatingCat(false);
    }
  };

  const handleDeleteEmptyCategory = async (
    cat: CategoryView,
    hasFallback: boolean
  ) => {
    setWorkbenchError(null);
    try {
      await onDeleteCategory(cat.id, null);
    } catch (err) {
      if (hasFallback) {
        setConfirmReassignCatId(cat.id);
      } else {
        setWorkbenchError(
          err instanceof Error
            ? sanitizeDashFree(err.message)
            : "Unable to delete category."
        );
      }
    }
  };

  const renderSubscriptionRow = (sub: SubscriptionView_Serialize) => {
    const isDragging = subDrag.dragging?.id === sub.id;
    const isDropBefore =
      subDrag.dropTarget?.targetId === sub.id && subDrag.dropTarget.position === "before";
    const isDropAfter =
      subDrag.dropTarget?.targetId === sub.id && subDrag.dropTarget.position === "after";
    const isPaid = sub.payment_status === "Paid";
    const isYearly = sub.cadence === "Yearly";
    const safeTitle = sanitizeDashFree(sub.title);

    return (
      <div
        key={sub.id}
        data-drag-item-id={sub.id}
        data-drag-category-id={sub.category_id}
        className={`sub-workbench-row ${!sub.active ? "is-paused" : ""} ${
          sub.active && sub.is_due ? "is-due" : ""
        } ${isDragging ? "is-dragging" : ""} ${
          isDropBefore ? "drop-before" : isDropAfter ? "drop-after" : ""
        }`}
        onContextMenu={(e) => {
          const entries: ContextMenuEntry[] = [
            { id: "hdr", header: safeTitle },
            {
              id: "toggle",
              label: isPaid ? t.markAsOpen : t.markAsPaid,
              icon: <CheckIcon size={13} />,
              onSelect: () => runSafe(() => onTogglePaid("Subscription", sub.id, cycle_header.cycle_index)),
            },
            {
              id: "pause",
              label: sub.active ? t.pauseSubscriptionHint : t.resumeSubscriptionHint,
              onSelect: () =>
                runSafe(() =>
                  onUpsertSubscription({
                    id: sub.id,
                    title: sub.title,
                    amount_raw: centsToEuInput(sub.amount_cents),
                    cadence: sub.cadence,
                    billing_day: sub.billing_day,
                    billing_month: sub.billing_month,
                    category_id: sub.category_id,
                    active: !sub.active,
                  })
                ),
            },
            { id: "sep", separator: true },
            {
              id: "delete",
              label: t.deleteItem,
              icon: <TrashIcon size={13} />,
              danger: true,
              onSelect: () => runSafe(() => onDeleteSubscription(sub.id)),
            },
          ];
          ctx.openAt(e, entries);
        }}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            e.stopPropagation();
            subDrag.handleKeyboardReorder(
              {
                id: sub.id,
                label: safeTitle,
                categoryId: sub.category_id,
                sortRank: sub.sort_rank,
              },
              e.key === "ArrowUp" ? "up" : "down",
              true
            );
          }
        }}
      >
        {/* 1. Paid / Open 1 click status pill + Due badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            minWidth: 108,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className={`status-toggle-pill ${isPaid ? "paid" : "open"}`}
            onClick={() =>
              void runSafe(() =>
                onTogglePaid("Subscription", sub.id, cycle_header.cycle_index)
              )
            }
            title={isPaid ? t.markAsOpen : t.markAsPaid}
            aria-label={`${isPaid ? t.markAsOpen : t.markAsPaid}: ${safeTitle}`}
          >
            {isPaid && <CheckIcon size={11} />}
            <span>{paymentStatusLabel(t, sub.payment_status)}</span>
          </button>
          {sub.active && sub.is_due && (
            <span className="status-badge amber" title={t.dueNowBadge}>
              {t.dueNowBadge}
            </span>
          )}
        </div>

        {/* 2. 1 click Inline Title editor */}
        <div style={{ flex: 1, minWidth: 130 }}>
          <OneClickTitleCell
            value={sub.title}
            subtitle={sub.occurrence_date_human}
            onCommit={(nextTitle) =>
              runSafe(() => onRenameInline("Subscription", sub.id, nextTitle))
            }
          />
        </div>

        {/* 3. Inline CategoryPicker pill */}
        <div style={{ flexShrink: 0 }}>
          <CategoryPicker
            scope="Subscriptions"
            variant="pill"
            categories={categories}
            selectedId={sub.category_id}
            onSelect={(nextCatId) => {
              if (nextCatId !== sub.category_id) {
                return runSafe(() =>
                  onMoveRank("Subscription", sub.id, nextCatId, null, null)
                );
              }
            }}
            onCreateCategory={(title, colorToken, scope) =>
              onUpsertCategory({ id: null, title, color_token: colorToken, scope })
            }
            onRenameCategory={(catId, nextTitle) =>
              runSafe(() => onRenameInline("Category", catId, nextTitle))
            }
            onUpdateCategoryColor={async (cat, nextColorToken) => {
              await runSafe(() =>
                onUpsertCategory({
                  id: cat.id,
                  title: cat.title,
                  color_token: nextColorToken,
                  scope: cat.scope,
                }).then(() => {})
              );
            }}
            onDeleteCategory={onDeleteCategory}
          />
        </div>

        {/* 4. 1 click Billing Day pill + Cadence selector + normalized monthly indicator */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            flexShrink: 0,
          }}
        >
          <OneClickDayCell
            billingDay={sub.billing_day}
            onCommitDay={(nextDay) =>
              runSafe(() =>
                onUpsertSubscription({
                  id: sub.id,
                  title: sub.title,
                  amount_raw: centsToEuInput(sub.amount_cents),
                  cadence: sub.cadence,
                  billing_day: nextDay,
                  category_id: sub.category_id,
                  active: sub.active,
                })
              )
            }
          />

          <button
            type="button"
            className={`cadence-toggle-pill ${isYearly ? "yearly" : ""}`}
            onClick={() =>
              void runSafe(() =>
                onUpsertSubscription({
                  id: sub.id,
                  title: sub.title,
                  amount_raw: centsToEuInput(sub.amount_cents),
                  cadence: sub.cadence === "Monthly" ? "Yearly" : "Monthly",
                  billing_day: sub.billing_day,
                  category_id: sub.category_id,
                  active: sub.active,
                })
              )
            }
            title="Click to switch billing cadence between Monthly and Yearly"
            aria-label={`Billing cadence ${
              isYearly ? STRINGS.cadenceYearly : STRINGS.cadenceMonthly
            } for ${safeTitle}`}
          >
            {isYearly ? STRINGS.cadenceYearly : STRINGS.cadenceMonthly}
          </button>

          {isYearly && (
            <select
              className="input input-sm"
              style={{ height: 22, width: 128, fontSize: 11 }}
              value={sub.billing_month ?? 0}
              title="Billing month: the full yearly amount is charged in that month. Spread keeps a monthly share in every cycle."
              aria-label={`Billing month for ${safeTitle}`}
              onChange={(e) =>
                void runSafe(() =>
                  onUpsertSubscription({
                    id: sub.id,
                    title: sub.title,
                    amount_raw: centsToEuInput(sub.amount_cents),
                    cadence: sub.cadence,
                    billing_day: sub.billing_day,
                    billing_month: Number.parseInt(e.target.value, 10) || 0,
                    category_id: sub.category_id,
                    active: sub.active,
                  })
                )
              }
            >
              <option value={0}>{`Spread · ${formatCentsClient(
                sub.monthly_equivalent_cents,
                salary_schedule.currency_code,
                false
              )} ${STRINGS.perMonthUnit}`}</option>
              {MONTH_NAMES_FULL.map((name, idx) => (
                <option key={name} value={idx + 1}>{`Billed in ${name}`}</option>
              ))}
            </select>
          )}
        </div>

        {/* 5. 1 click Inline Currency Amount editor */}
        <div style={{ flexShrink: 0 }}>
          <OneClickAmountCell
            amountCents={sub.amount_cents}
            amountFormatted={sub.amount_formatted}
            active={sub.active}
            cadence={sub.cadence}
            onCommitAmount={(amountRaw) =>
              runSafe(() =>
                onUpsertSubscription({
                  id: sub.id,
                  title: sub.title,
                  amount_raw: amountRaw,
                  cadence: sub.cadence,
                  billing_day: sub.billing_day,
                  category_id: sub.category_id,
                  active: sub.active,
                })
              )
            }
          />
        </div>

        {/* 6. Instant 1 click Active / Paused switch */}
        <button
          type="button"
          className={`status-badge ${sub.active ? "emerald" : ""}`}
          onClick={() =>
            void runSafe(() =>
              onUpsertSubscription({
                id: sub.id,
                title: sub.title,
                amount_raw: centsToEuInput(sub.amount_cents),
                cadence: sub.cadence,
                billing_day: sub.billing_day,
                category_id: sub.category_id,
                active: !sub.active,
              })
            )
          }
          title={sub.active ? STRINGS.pauseSubscriptionHint : STRINGS.resumeSubscriptionHint}
          aria-label={
            sub.active
              ? `${STRINGS.pauseSubscriptionHint} ${safeTitle}`
              : `${STRINGS.resumeSubscriptionHint} ${safeTitle}`
          }
          style={{ height: 24, minWidth: 60, justifyContent: "center" }}
        >
          {sub.active ? STRINGS.activeLabel : STRINGS.pausedLabel}
        </button>

        {/* 7. Delete button + Row Drag Handle */}
        <div className="row-hover-actions" style={{ display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => void runSafe(() => onDeleteSubscription(sub.id))}
            title={STRINGS.deleteItem}
            aria-label={`${STRINGS.deleteItem} ${safeTitle}`}
          >
            <TrashIcon />
          </button>

          <button
            type="button"
            className="drag-handle"
            onPointerDown={(e) =>
              subDrag.startDrag(
                {
                  id: sub.id,
                  label: safeTitle,
                  subtitle: sanitizeDashFree(sub.amount_formatted),
                  categoryId: sub.category_id,
                  sortRank: sub.sort_rank,
                },
                e
              )
            }
            title={t.dragToReorder}
            aria-label={`${t.dragToReorder}: ${safeTitle}`}
          >
            <DragGripIcon />
          </button>
        </div>
      </div>
    );
  };

  const startDateHuman = formatCalendarDateHuman(cycle_header.start_date);
  const endDateHuman = formatCalendarDateHuman(cycle_header.end_date);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      {ctx.menu}
      {workbenchError && (
        <div className="error-banner" role="alert">
          <span>{workbenchError}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setWorkbenchError(null)}
          >
            {t.dismiss}
          </button>
        </div>
      )}

      {/* Compact summary line + optional timeline + mark due paid */}
      <div className="sub-summary-bar">
        <div className="sub-summary-text tabular-nums">
          <strong className="selectable-text">
            {formatCentsClient(metrics.activeMonthlyCents, salary_schedule.currency_code, false)}
          </strong>
          <span>{t.perMonthUnit}</span>
          <span className="sub-summary-sep">·</span>
          <span>{`${metrics.paidActiveCount} ${t.ofConnector} ${metrics.activeCount} ${t.paidSuffix}`}</span>
          {metrics.pausedCount > 0 && (
            <>
              <span className="sub-summary-sep">·</span>
              <span>{`${metrics.pausedCount} ${t.pausedLabel}`}</span>
            </>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            aria-expanded={showTimeline}
            onClick={() => setShowTimeline((v) => !v)}
          >
            {showTimeline ? STRINGS.hideTimeline : STRINGS.showTimeline}
          </button>
          {metrics.dueCount > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={markingDue}
              onClick={() => void handleMarkAllDuePaid()}
            >
              <SparkleCheckIcon size={13} />
              <span>{`${STRINGS.markDueItemsPaid} (${metrics.dueCount})`}</span>
            </button>
          )}
        </div>
      </div>

      {/* Visual Payday Cycle Timeline Bar (on demand) */}
      {showTimeline && (
      <div className="cycle-timeline-card">
        <div className="cycle-timeline-header">
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="sub-metric-label">{STRINGS.cycleTimelineTitle}</span>
            <span className="tabular-nums" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              {`${startDateHuman} to ${endDateHuman} (${timelineSlots.length} days)`}
            </span>
          </div>

          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, fontSize: 11 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--accent-blue)" }}>
              <span className="category-dot" style={{ background: "var(--accent-blue)", width: 7, height: 7 }} />
              {STRINGS.cycleTimelineToday}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--accent-amber)" }}>
              <span className="category-dot" style={{ background: "var(--accent-amber)", width: 7, height: 7 }} />
              {STRINGS.dueNowBadge}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--accent-emerald)" }}>
              <span className="category-dot" style={{ background: "var(--accent-emerald)", width: 7, height: 7 }} />
              {STRINGS.paidStatus}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--text-secondary)" }}>
              <span className="category-dot" style={{ background: "rgba(56, 189, 248, 0.55)", width: 7, height: 7 }} />
              {STRINGS.upcomingBadge}
            </span>
          </div>
        </div>

        <div
          className="cycle-timeline-track"
          role="group"
          aria-label={STRINGS.cycleTimelineTitle}
        >
          {timelineSlots.map((slot) => {
            const isSelected = activeSelectedSlot?.slotIdx === slot.slotIdx;
            const statusSummary = slot.hasDue
              ? STRINGS.dueNowBadge
              : slot.allPaid
              ? STRINGS.paidStatus
              : STRINGS.upcomingBadge;
            const slotTooltip = slot.hasItems
              ? `${slot.dateHuman}${
                  slot.isToday ? ` · ${STRINGS.cycleTimelineToday}` : ""
                } · ${slot.items.length} ${
                  slot.items.length === 1 ? "item" : "items"
                } (${statusSummary})`
              : `${slot.dateHuman}${
                  slot.isToday ? ` · ${STRINGS.cycleTimelineToday}` : ""
                }`;

            return (
              <button
                key={slot.slotIdx}
                type="button"
                className={`cycle-timeline-slot tabular-nums ${
                  slot.hasDue
                    ? "has-due"
                    : slot.allPaid
                    ? "all-paid"
                    : slot.hasItems
                    ? "has-items"
                    : ""
                } ${slot.isToday ? "is-today" : ""}`}
                onClick={() => {
                  if (!slot.hasItems) return;
                  setSelectedSlotIdx((prev) =>
                    prev === slot.slotIdx ? null : slot.slotIdx
                  );
                }}
                title={slotTooltip}
                aria-label={slotTooltip}
                aria-pressed={slot.hasItems ? isSelected : undefined}
                style={{
                  cursor: slot.hasItems ? "pointer" : "default",
                  outline: isSelected ? "1px solid var(--text-primary)" : undefined,
                }}
              >
                <span style={{ lineHeight: 1 }}>{slot.date.day}</span>
                {slot.hasItems && (
                  <span style={{ fontSize: 9, lineHeight: 1 }}>
                    {slot.items.length > 1 ? `${slot.items.length}x` : "•"}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline Day Cluster Detail Strip */}
        {activeSelectedSlot && (
          <div
            className="fluent-card-compact"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setSelectedSlotIdx(null);
              }
            }}
            style={{
              background: "var(--bg-input)",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>
                {`${activeSelectedSlot.dateHuman}${
                  activeSelectedSlot.isToday ? ` · ${STRINGS.cycleTimelineToday}` : ""
                } · ${activeSelectedSlot.items.length} ${
                  activeSelectedSlot.items.length === 1 ? "subscription" : "subscriptions"
                }`}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setSelectedSlotIdx(null)}
              >
                {STRINGS.close}
              </button>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {activeSelectedSlot.items.map((item) => {
                const itemPaid = item.payment_status === "Paid";
                const itemTitle = sanitizeDashFree(item.title);
                return (
                  <div
                    key={item.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 8px",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <span
                      className="category-dot"
                      style={{ background: resolveCategoryColor(item.category_color) }}
                    />
                    <span style={{ fontWeight: 600, fontSize: 12 }}>{itemTitle}</span>
                    <span className="tabular-nums text-coral" style={{ fontSize: 12, fontWeight: 600 }}>
                      {sanitizeDashFree(item.amount_formatted)}
                    </span>
                    <button
                      type="button"
                      className={`status-toggle-pill ${itemPaid ? "paid" : "open"}`}
                      onClick={() =>
                        void runSafe(() =>
                          onTogglePaid("Subscription", item.id, cycle_header.cycle_index)
                        )
                      }
                      title={itemPaid ? "Mark as open" : "Settle now"}
                      aria-label={`Toggle paid status for ${itemTitle}`}
                    >
                      {itemPaid && <CheckIcon size={11} />}
                      <span>{sanitizeDashFree(item.status_label)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Inline + New Category Group Bar */}
      <form
        onSubmit={(e) => void handleCreateCategoryGroup(e)}
        className="fluent-card-compact"
        style={{
          marginBottom: 10,
          background: "var(--bg-surface)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flex: 1,
            minWidth: 200,
          }}
        >
          <PlusIcon size={14} className="text-emerald" />
          <input
            type="text"
            className="input input-sm"
            value={newCatTitle}
            onKeyDown={blockMinusKeyDown}
            onChange={(e) => setNewCatTitle(sanitizeLiveTextInput(e.target.value))}
            placeholder={STRINGS.newCategoryGroupPlaceholder}
            aria-label={STRINGS.newCategoryGroupPlaceholder}
            style={{ maxWidth: 320 }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setNewCatColorOpen((v) => !v)}
            title={STRINGS.chooseCategoryColorLabel}
          >
            <span
              className="category-dot"
              style={{ background: resolveCategoryColor(newCatColor) }}
            />
            <span>{STRINGS.chooseCategoryColorLabel}</span>
          </button>

          {newCatColorOpen && (
            <div
              className="category-picker-popover"
              style={{ right: 0, left: "auto", minWidth: 250, padding: 10, zIndex: 950 }}
              onClick={(e) => e.stopPropagation()}
            >
              <ColorPaletteSelector
                value={newCatColor}
                compact
                onChange={(next) => {
                  setNewCatColor(next);
                  setNewCatColorOpen(false);
                }}
              />
            </div>
          )}

          <button
            type="submit"
            className="btn btn-sm btn-primary"
            disabled={!sanitizeDashFree(newCatTitle) || creatingCat}
          >
            {STRINGS.addCategoryGroup}
          </button>
        </div>
      </form>

      {/* Collapsible, Draggable Category Groups + Direct Inline Editable Grid */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {orderedCategories.length === 0 && (
          <div className="fluent-card" style={{ textAlign: "center", color: "var(--text-secondary)" }}>
            {STRINGS.noSubscriptions}
          </div>
        )}

        {orderedCategories.map((cat) => {
          const catSubs = orderedSubscriptions.filter((s) => s.category_id === cat.id);
          const activeGroupMonthlyCents = catSubs
            .filter((s) => s.active)
            .reduce((sum, s) => sum + s.monthly_equivalent_cents, 0);

          const isCollapsed = !expandedCatIds[cat.id];
          const isColorOpen = colorPickerCatId === cat.id;
          const isConfirmReassign = confirmReassignCatId === cat.id;

          const isCatDragging = catDrag.dragging?.id === cat.id;
          const isCatDropBefore =
            catDrag.dropTarget?.targetId === cat.id && catDrag.dropTarget.position === "before";
          const isCatDropAfter =
            catDrag.dropTarget?.targetId === cat.id && catDrag.dropTarget.position === "after";
          const isSubDropInto =
            subDrag.dropTarget?.targetCategoryId === cat.id &&
            subDrag.dropTarget.position === "into";

          const fallbackCat =
            orderedCategories.find((c) => c.id !== cat.id && c.scope === cat.scope) ??
            orderedCategories.find((c) => c.id !== cat.id) ??
            null;

          const draft = getDraft(cat.id);
          const canQuickSubmit =
            sanitizeDashFree(draft.title).length > 0 &&
            parseDecimalToCentsClient(draft.amount.trim(), false) !== null &&
            Number.isInteger(Number.parseInt(draft.day.trim(), 10)) &&
            Number.parseInt(draft.day.trim(), 10) >= 1 &&
            Number.parseInt(draft.day.trim(), 10) <= 31;

          const draftMonthlyPreviewCents =
            draft.cadence === "Yearly"
              ? (() => {
                  const rawCents = parseDecimalToCentsClient(draft.amount.trim(), false);
                  return rawCents !== null ? Math.round(rawCents / 12) : null;
                })()
              : null;

          const safeCatTitle = sanitizeDashFree(cat.title);
          const catHex = resolveCategoryColor(cat.color_token);

          return (
            <div
              key={cat.id}
              data-drag-subcat-id={cat.id}
              data-drop-category-id={cat.id}
              className={`sub-group-card ${isCatDragging ? "is-dragging" : ""} ${
                isCatDropBefore ? "drop-before" : isCatDropAfter ? "drop-after" : ""
              } ${isSubDropInto ? "drop-target" : ""}`}
            >
              {/* Category Group Header */}
              <div
                className="sub-group-header"
                style={{ borderBottom: isCollapsed ? "none" : undefined }}
                onKeyDown={(e) => {
                  if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                    e.preventDefault();
                    e.stopPropagation();
                    catDrag.handleKeyboardReorder(
                      {
                        id: cat.id,
                        label: safeCatTitle,
                        categoryId: null,
                        sortRank: cat.sort_rank,
                      },
                      e.key === "ArrowUp" ? "up" : "down",
                      false
                    );
                  }
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    minWidth: 0,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() =>
                      setExpandedCatIds((prev) => ({
                        ...prev,
                        [cat.id]: !prev[cat.id],
                      }))
                    }
                    title={isCollapsed ? "Expand category group" : "Collapse category group"}
                    aria-label={
                      isCollapsed ? `Expand ${safeCatTitle}` : `Collapse ${safeCatTitle}`
                    }
                    aria-expanded={!isCollapsed}
                  >
                    {isCollapsed ? (
                      <ChevronRightIcon size={13} />
                    ) : (
                      <ChevronDownIcon size={13} />
                    )}
                  </button>

                  {/* Clickable Category Color Dot + Inline Swatch Strip */}
                  <button
                    type="button"
                    onClick={() =>
                      setColorPickerCatId((prev) => (prev === cat.id ? null : cat.id))
                    }
                    title={STRINGS.cycleCategoryColorHint}
                    aria-label={`${STRINGS.chooseCategoryColorLabel} for ${safeCatTitle}`}
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: "50%",
                      background: catHex,
                      border: isColorOpen ? "2px solid #F8FAFC" : "1px solid rgba(255,255,255,0.2)",
                      padding: 0,
                      flexShrink: 0,
                    }}
                  />

                  {isColorOpen && (
                    <div
                      className="category-picker-popover"
                      style={{ position: "static", padding: "6px 8px" }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          e.stopPropagation();
                          setColorPickerCatId(null);
                        }
                      }}
                    >
                      <ColorPaletteSelector
                        value={cat.color_token}
                        compact
                        onChange={(nextToken) => {
                          setColorPickerCatId(null);
                          void runSafe(() =>
                            onUpsertCategory({
                              id: cat.id,
                              title: cat.title,
                              color_token: nextToken,
                              scope: cat.scope,
                            })
                          );
                        }}
                      />
                    </div>
                  )}

                  {/* Inline Category Rename (Double click or F2) */}
                  <strong
                    style={{ fontSize: 13 }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                      }
                    }}
                  >
                    <InlineEditableText
                      value={safeCatTitle}
                      onCommit={(nextTitle) =>
                        runSafe(() =>
                          onRenameInline("Category", cat.id, sanitizeDashFree(nextTitle))
                        )
                      }
                    />
                  </strong>

                  <span
                    className="tabular-nums"
                    style={{ fontSize: 11.5, color: "var(--text-muted)" }}
                  >
                    {`(${catSubs.length})`}
                  </span>
                </div>

                {/* Subtotal + Category Delete / Reassign + Category Drag Handle */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <span
                    className="tabular-nums selectable-text"
                    title="Normalized active monthly group total"
                    style={{
                      fontWeight: 600,
                      fontSize: 12.5,
                      color:
                        activeGroupMonthlyCents > 0 ? undefined : "var(--text-secondary)",
                    }}
                  >
                    {formatCentsClient(
                      activeGroupMonthlyCents,
                      salary_schedule.currency_code,
                      false
                    )}
                  </span>

                  {catSubs.length === 0 && !isConfirmReassign && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleDeleteEmptyCategory(cat, true)}
                      title={STRINGS.deleteEmptyCategoryHint}
                      aria-label={`${STRINGS.deleteItem} ${safeCatTitle}`}
                    >
                      <TrashIcon />
                    </button>
                  )}

                  {catSubs.length > 0 && !isConfirmReassign && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setConfirmReassignCatId(cat.id)}
                      title={STRINGS.moveAndDeleteCategory}
                      aria-label={`${STRINGS.deleteItem} ${safeCatTitle}`}
                    >
                      <TrashIcon />
                    </button>
                  )}

                  {isConfirmReassign && (
                    <div
                      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          e.stopPropagation();
                          setConfirmReassignCatId(null);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => {
                          setConfirmReassignCatId(null);
                          void runSafe(() =>
                            onDeleteCategory(cat.id, fallbackCat ? fallbackCat.id : "__auto__")
                          );
                        }}
                      >
                        {STRINGS.moveAndDeleteCategory}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => setConfirmReassignCatId(null)}
                      >
                        {STRINGS.cancel}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="drag-handle"
                    onPointerDown={(e) =>
                      catDrag.startDrag(
                        {
                          id: cat.id,
                          label: safeCatTitle,
                          subtitle: `${catSubs.length} items`,
                          categoryId: null,
                          sortRank: cat.sort_rank,
                        },
                        e
                      )
                    }
                    title="Drag to reorder category group"
                    aria-label={`Reorder category ${safeCatTitle}`}
                  >
                    <DragGripIcon />
                  </button>
                </div>
              </div>

              {/* Expanded Subscription Rows + Persistent Ghost Quick Add Row */}
              {!isCollapsed && (
                <div className="sub-group-rows">
                  {catSubs.map((sub) => renderSubscriptionRow(sub))}

                  <div className="ghost-quick-row">
                    <PlusIcon size={13} className="text-emerald" />

                    <input
                      ref={(el) => {
                        quickTitleRefs.current[cat.id] = el;
                      }}
                      type="text"
                      className="input input-sm"
                      value={draft.title}
                      onChange={(e) =>
                        updateDraft(cat.id, {
                          title: sanitizeLiveTextInput(e.target.value),
                        })
                      }
                      onKeyDown={(e) => handleQuickInputKeyDown(cat.id, e)}
                      placeholder={STRINGS.quickAddSubPlaceholder}
                      aria-label={`${STRINGS.quickAddSubPlaceholder} in ${safeCatTitle}`}
                      style={{ flex: 1, minWidth: 140 }}
                    />

                    <input
                      type="text"
                      inputMode="decimal"
                      className="input input-sm tabular-nums"
                      value={draft.amount}
                      onChange={(e) =>
                        updateDraft(cat.id, {
                          amount: sanitizeCurrencyInput(e.target.value),
                        })
                      }
                      onKeyDown={(e) => handleQuickInputKeyDown(cat.id, e)}
                      placeholder={STRINGS.quickAddAmountPlaceholder}
                      aria-label={`Amount for new subscription in ${safeCatTitle}`}
                      style={{ width: 102, textAlign: "right" }}
                    />

                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        flexShrink: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted)",
                          paddingLeft: 2,
                        }}
                      >
                        {STRINGS.billingDayPrefix}
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="input input-sm tabular-nums"
                        value={draft.day}
                        onChange={(e) =>
                          updateDraft(cat.id, {
                            day: e.target.value.replace(/[^0-9]/g, "").slice(0, 2),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "ArrowUp") {
                            e.preventDefault();
                            const curr = Number.parseInt(draft.day || "1", 10) || 1;
                            updateDraft(cat.id, { day: String(Math.min(31, curr + 1)) });
                            return;
                          }
                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            const curr = Number.parseInt(draft.day || "1", 10) || 1;
                            updateDraft(cat.id, { day: String(Math.max(1, curr - 1)) });
                            return;
                          }
                          handleQuickInputKeyDown(cat.id, e);
                        }}
                        title={STRINGS.billingDayHint}
                        aria-label={`${STRINGS.billingDayHint} in ${safeCatTitle}`}
                        style={{ width: 52, textAlign: "center" }}
                      />
                    </div>

                    <button
                      type="button"
                      className={`cadence-toggle-pill ${
                        draft.cadence === "Yearly" ? "yearly" : ""
                      }`}
                      onClick={() =>
                        updateDraft(cat.id, {
                          cadence: draft.cadence === "Monthly" ? "Yearly" : "Monthly",
                        })
                      }
                      title="Toggle Monthly or Yearly cadence for new subscription"
                      aria-label={`New subscription cadence ${draft.cadence}`}
                      style={{ height: 28, padding: "0 9px" }}
                    >
                      {draft.cadence === "Yearly"
                        ? STRINGS.cadenceYearly
                        : STRINGS.cadenceMonthly}
                    </button>

                    {draftMonthlyPreviewCents !== null && (
                      <span className="status-badge blue tabular-nums">
                        {`${formatCentsClient(
                          draftMonthlyPreviewCents,
                          salary_schedule.currency_code,
                          false
                        )} ${STRINGS.perMonthUnit}`}
                      </span>
                    )}

                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!canQuickSubmit || submittingCatId === cat.id}
                      onClick={() => void handleQuickAddSubmit(cat.id)}
                      title={STRINGS.addSubscription}
                      aria-label={`${STRINGS.addSubscription} to ${safeCatTitle}`}
                    >
                      <PlusIcon size={12} />
                      <span>{STRINGS.addSubscription}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Drag Ghost for Subscription Row Reordering */}
      {subDrag.dragging && (
        <div
          className="drag-ghost"
          style={{ left: subDrag.pointer.x + 14, top: subDrag.pointer.y + 10 }}
        >
          <span style={{ fontWeight: 600 }}>{subDrag.dragging.label}</span>
          {subDrag.dragging.subtitle && (
            <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {subDrag.dragging.subtitle}
            </span>
          )}
        </div>
      )}

      {/* Drag Ghost for Category Group Reordering */}
      {catDrag.dragging && (
        <div
          className="drag-ghost"
          style={{ left: catDrag.pointer.x + 14, top: catDrag.pointer.y + 10 }}
        >
          <span style={{ fontWeight: 600 }}>{catDrag.dragging.label}</span>
          {catDrag.dragging.subtitle && (
            <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {catDrag.dragging.subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
