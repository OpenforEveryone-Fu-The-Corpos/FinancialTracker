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
  CategoryScope,
  DashboardBootstrapPayload_Serialize,
  DebtObligationView_Serialize,
  ExportResultView,
  ItemKind,
  RankEntityKind,
  RenameEntityKind,
  SingleExpenseView,
  SubscriptionView_Serialize,
  UpsertCategoryInput_Deserialize,
  UpsertExpenseInput_Deserialize,
} from "../bindings";
import { formatCentsClient, todayCalendarDate } from "../api/client";
import { CategoryPicker } from "../components/CategoryPicker";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PlusIcon,
  SparkleCheckIcon,
  TrashIcon,
} from "../components/Icons";
import { InlineEditableText } from "../components/InlineEditableText";
import { QuickExpenseBar } from "../components/QuickExpenseBar";
import { useI18n } from "../i18n";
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
  const { t } = useI18n();
  const { layout, setLayout } = useThemeAndLayout();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [copiedDebtId, setCopiedDebtId] = useState<string | null>(null);

  const expensesRef = useRef<HTMLElement | null>(null);
  const subsRef = useRef<HTMLElement | null>(null);
  const debtsRef = useRef<HTMLElement | null>(null);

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

  const currency = salary_schedule.currency_code;
  const fmt = (cents: number) => formatCentsClient(cents, currency, false);

  const todayOffset = cycle_header.today_day_offset ?? null;
  const daysLeft =
    todayOffset !== null
      ? Math.max(1, cycle_header.cycle_days - todayOffset)
      : cycle_header.cycle_days;
  const availableCents = rollover_strip.available_for_next_cycle_cents;
  const perDayCents = availableCents > 0 ? Math.floor(availableCents / daysLeft) : 0;

  const q = searchQuery.trim().toLowerCase();

  const matchesStatus = (ps: "Open" | "Paid") => {
    if (statusFilter === "open") return ps === "Open";
    if (statusFilter === "paid") return ps === "Paid";
    return true;
  };

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!matchesStatus(e.payment_status)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category_title.toLowerCase().includes(q) ||
        e.occurred_on_human.toLowerCase().includes(q)
      );
    });
  }, [expenses, q, statusFilter]);

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((s) => {
      if (!matchesStatus(s.payment_status)) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.category_title.toLowerCase().includes(q) ||
        s.cadence_label.toLowerCase().includes(q)
      );
    });
  }, [subscriptions, q, statusFilter]);

  const filteredDebts = useMemo(() => {
    return debts.filter((d) => {
      if (!matchesStatus(d.payment_status)) return false;
      if (!q) return true;
      return (
        d.creditor_name.toLowerCase().includes(q) ||
        d.category_title.toLowerCase().includes(q)
      );
    });
  }, [debts, q, statusFilter]);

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

  const debtsRemainingTotalCents = useMemo(
    () => debts.filter((d) => d.active).reduce((sum, d) => sum + d.remaining_balance_cents, 0),
    [debts]
  );

  const openItemsCount = useMemo(() => {
    let count = 0;
    for (const e of expenses) {
      if (e.payment_status === "Open") count++;
    }
    for (const s of subscriptions) {
      if (s.active && s.charged_in_cycle && s.payment_status === "Open") count++;
    }
    for (const d of debts) {
      if (d.active && d.payment_status === "Open") count++;
    }
    return count;
  }, [expenses, subscriptions, debts]);

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  return (
    <div className="simple-shell">
      {/* Sticky Minimal Frosted Top Bar — ZERO Sidebar */}
      <header className="simple-topbar">
        <div className="simple-topbar-inner">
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
              <button type="button" className="btn btn-sm" onClick={() => onChangeCycleOffset(0)}>
                {t.todayCycle}
              </button>
            )}

            <nav className="simple-jump-pills" aria-label="Sections">
              <button
                type="button"
                className="simple-jump-pill"
                onClick={() => scrollToSection(expensesRef)}
              >
                <span>{t.entryTypeExpense}</span>
                <span className="simple-pill-count tabular-nums">{expenses.length}</span>
              </button>
              <button
                type="button"
                className="simple-jump-pill"
                onClick={() => scrollToSection(subsRef)}
              >
                <span>{t.navSubscriptions}</span>
                <span className="simple-pill-count tabular-nums">{subscriptions.length}</span>
              </button>
              <button
                type="button"
                className="simple-jump-pill"
                onClick={() => scrollToSection(debtsRef)}
              >
                <span>{t.navDebts}</span>
                <span className="simple-pill-count tabular-nums">{debts.length}</span>
              </button>
            </nav>
          </div>

          <div className="simple-topbar-right">
            <div className="layout-toggle-segmented" role="group" aria-label={t.layoutLabel}>
              <button
                type="button"
                className={`layout-toggle-btn ${layout === "microsoft" ? "active" : ""}`}
                onClick={() => switchLayout("microsoft")}
                title={t.layoutMicrosoftDesc}
              >
                {t.layoutMicrosoft}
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
              onClick={() => setSettingsDrawerOpen(true)}
              title={t.settingsButton}
              aria-label={t.settingsButton}
            >
              <SettingsIconSvg />
              <span>{t.settingsButton}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Calm Centered Single-Page Flow */}
      <main className="simple-page">
        {guard_notice && (
          <div className="guard-banner" role="alert">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangleIcon size={15} className="text-amber" />
              <span>
                {guard_notice.banner_message ||
                  `${t.guardNoticeBannerPrefix}${guard_notice.latest_process_name}${t.guardNoticeBannerSuffix}`}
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

        {/* 1. Calm Hero Balance Sheet */}
        <section className="simple-balance-strip" aria-label={t.heroAvailableLabel}>
          <div className="simple-balance-primary">
            <div className="simple-balance-kicker">
              <span>
                {rollover_strip.available_is_negative ? t.heroOverspentLabel : t.heroAvailableLabel}
              </span>
              <span className="simple-cycle-tag tabular-nums">{cycle_header.label}</span>
            </div>
            <div
              className={`simple-balance-amount tabular-nums selectable-text ${
                rollover_strip.available_is_negative ? "negative" : ""
              }`}
            >
              {rollover_strip.available_for_next_cycle_formatted}
            </div>
            <div className="simple-balance-sub tabular-nums">
              <span>
                {daysLeft} {t.heroDaysLeftSuffix}
              </span>
              {perDayCents > 0 && (
                <span className="simple-daily-chip">
                  {fmt(perDayCents)} {t.heroPerDaySuffix}
                </span>
              )}
              {rollover_strip.previous_carryover_cents !== 0 && (
                <span>
                  · {t.heroCarryoverPrefix} {rollover_strip.previous_carryover_formatted}
                </span>
              )}
            </div>
          </div>

          <div className="simple-balance-stats">
            <button
              type="button"
              className="simple-stat-item simple-stat-clickable"
              onClick={() => onOpenEntryModal("income")}
              title={t.adjustSalaryButton}
            >
              <span className="simple-stat-label">{t.kpiSalary}</span>
              <span className="simple-stat-value tabular-nums text-emerald">
                {rollover_strip.salary_formatted}
              </span>
            </button>
            <div className="simple-stat-item">
              <span className="simple-stat-label">{t.cardTotalExpenses}</span>
              <span className="simple-stat-value tabular-nums">
                {rollover_strip.total_committed_formatted}
              </span>
            </div>
            <div className="simple-stat-item">
              <span className="simple-stat-label">{t.openFilter}</span>
              <span className="simple-stat-value tabular-nums text-amber">{openItemsCount}</span>
            </div>
          </div>
        </section>

        {/* 2. Instant 1-Line Quick-Add Bar (Zero Modal!) */}
        <QuickExpenseBar
          categories={categories}
          currencyCode={currency}
          defaultDate={cycle_header.today_date ?? todayCalendarDate()}
          onSubmitExpense={onUpsertExpense}
          onCreateCategory={(title, colorToken, scope) =>
            onUpsertCategory({ id: null, title, color_token: colorToken, scope })
          }
          onDeleteCategory={onDeleteCategory}
          ensureCategoryInScope={ensureCategoryInScope}
        />

        {/* 3. Unified Filter + Search + Secondary Quick-Actions Strip */}
        <section className="simple-toolbar" aria-label="Filter and actions">
          <div className="simple-quick-actions">
            <div className="simple-filter-pills" role="group" aria-label={t.filterLabel}>
              {(["all", "open", "paid"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`filter-btn ${statusFilter === mode ? "active" : ""}`}
                  onClick={() => setStatusFilter(mode)}
                >
                  {mode === "all" ? t.allFilter : mode === "open" ? t.openFilter : t.paidFilter}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onOpenEntryModal("subscription")}
            >
              <PlusIcon size={12} />
              <span>{t.entryTypeSubscription}</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onOpenEntryModal("debt")}>
              <PlusIcon size={12} />
              <span>{t.entryTypeDebt}</span>
            </button>
          </div>

          <div className="simple-search-wrap">
            <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
              placeholder={t.searchExpensesPlaceholder}
              aria-label={t.searchLabel}
            />
          </div>
        </section>

        {/* 4. Section: Single Expenses — Calm Checklist Cards */}
        <section ref={expensesRef} className="simple-section" aria-label={t.entryTypeExpense}>
          <div className="simple-section-head">
            <div className="simple-section-title-group">
              <h2 className="simple-section-title">{t.entryTypeExpense}</h2>
              <span className="simple-section-count tabular-nums">{filteredExpenses.length}</span>
            </div>
            <div className="simple-section-meta">
              <span className="simple-section-total tabular-nums selectable-text">
                {fmt(expensesTotalCents)}
              </span>
            </div>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="simple-empty-row">
              {expenses.length === 0 ? t.emptyCycleTitle : t.noMatchingExpenses}
            </div>
          ) : (
            <div className="simple-list">
              {filteredExpenses.map((exp) => {
                const isPaid = exp.payment_status === "Paid";
                return (
                  <div key={exp.id} className={`simple-row ${isPaid ? "is-paid" : ""}`}>
                    <button
                      type="button"
                      className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                      onClick={() => onTogglePaid("SingleExpense", exp.id, exp.cycle_index)}
                      title={exp.status_label}
                      aria-label={`${exp.title}: ${exp.status_label}`}
                    >
                      {isPaid && <CheckIcon size={12} />}
                    </button>

                    <div className="simple-row-main">
                      <div className="simple-row-title">
                        <InlineEditableText
                          value={exp.title}
                          onCommit={(nextTitle) => onRenameInline("SingleExpense", exp.id, nextTitle)}
                        />
                      </div>
                      <span className="simple-row-sub tabular-nums">{exp.occurred_on_human}</span>
                    </div>

                    <div className="simple-row-cat">
                      <CategoryPicker
                        variant="pill"
                        scope="SingleExpenses"
                        categories={categories}
                        selectedId={exp.category_id}
                        onSelect={(nextCatId) =>
                          onMoveRank("SingleExpense", exp.id, nextCatId, null, null)
                        }
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onDeleteCategory={onDeleteCategory}
                      />
                    </div>

                    <div className="simple-row-amount tabular-nums selectable-text">
                      {exp.amount_formatted}
                    </div>

                    <div className="simple-row-actions row-hover-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onEditExpense(exp)}
                      >
                        {t.editItem}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDeleteExpense(exp.id)}
                        title={t.deleteItem}
                        aria-label={t.deleteItem}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Section: Subscriptions — Directly on the Same Page */}
        <section ref={subsRef} className="simple-section" aria-label={t.subscriptionsTitle}>
          <div className="simple-section-head">
            <div className="simple-section-title-group">
              <h2 className="simple-section-title">{t.subscriptionsTitle}</h2>
              <span className="simple-section-count tabular-nums">
                {filteredSubscriptions.length}
              </span>
            </div>
            <div className="simple-section-meta">
              <span className="simple-section-total tabular-nums selectable-text">
                {fmt(subscriptionsCycleTotalCents)}
              </span>
              {dueSubCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-emerald"
                  onClick={onMarkDueSubscriptionsPaid}
                >
                  <SparkleCheckIcon size={13} />
                  <span>
                    {t.markDueItemsPaid} ({dueSubCount})
                  </span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenEntryModal("subscription")}
              >
                <PlusIcon size={12} />
                <span>{t.entryTypeSubscription}</span>
              </button>
            </div>
          </div>

          {filteredSubscriptions.length === 0 ? (
            <div className="simple-empty-row">{t.noSubscriptions}</div>
          ) : (
            <div className="simple-list">
              {filteredSubscriptions.map((sub) => {
                const isPaid = sub.payment_status === "Paid";
                const canToggle = sub.active && sub.charged_in_cycle;
                return (
                  <div
                    key={sub.id}
                    className={`simple-row ${isPaid ? "is-paid" : ""} ${
                      !sub.active ? "is-paused" : ""
                    }`}
                  >
                    {canToggle ? (
                      <button
                        type="button"
                        className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                        onClick={() =>
                          onTogglePaid("Subscription", sub.id, cycle_header.cycle_index)
                        }
                        title={sub.status_label}
                        aria-label={`${sub.title}: ${sub.status_label}`}
                      >
                        {isPaid && <CheckIcon size={12} />}
                      </button>
                    ) : (
                      <span className="status-badge">
                        {!sub.active ? sub.state_label : sub.cadence_label}
                      </span>
                    )}

                    <div className="simple-row-main">
                      <div className="simple-row-title">
                        <InlineEditableText
                          value={sub.title}
                          onCommit={(nextTitle) => onRenameInline("Subscription", sub.id, nextTitle)}
                        />
                        {sub.is_due && sub.payment_status === "Open" && (
                          <span className="status-badge amber" style={{ marginLeft: 8 }}>
                            {t.dueNowBadge}
                          </span>
                        )}
                      </div>
                      <span className="simple-row-sub tabular-nums">
                        {sub.cadence_label} · {sub.billing_day_label}
                      </span>
                    </div>

                    <div className="simple-row-cat">
                      <CategoryPicker
                        variant="pill"
                        scope="Subscriptions"
                        categories={categories}
                        selectedId={sub.category_id}
                        onSelect={(nextCatId) =>
                          onMoveRank("Subscription", sub.id, nextCatId, null, null)
                        }
                        onCreateCategory={(title, colorToken, scope) =>
                          onUpsertCategory({ id: null, title, color_token: colorToken, scope })
                        }
                        onDeleteCategory={onDeleteCategory}
                      />
                    </div>

                    <div className="simple-row-amount tabular-nums selectable-text">
                      {sub.charged_in_cycle ? sub.cycle_charge_formatted : sub.amount_formatted}
                    </div>

                    <div className="simple-row-actions row-hover-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onEditSubscription(sub)}
                      >
                        {t.editItem}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDeleteSubscription(sub.id)}
                        title={t.deleteItem}
                        aria-label={t.deleteItem}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 6. Section: Debts & Installments — Directly on the Same Page */}
        <section ref={debtsRef} className="simple-section" aria-label={t.debtsTitle}>
          <div className="simple-section-head">
            <div className="simple-section-title-group">
              <h2 className="simple-section-title">{t.debtsTitle}</h2>
              <span className="simple-section-count tabular-nums">{filteredDebts.length}</span>
            </div>
            <div className="simple-section-meta">
              {debtsRemainingTotalCents > 0 && (
                <span className="simple-section-total tabular-nums selectable-text">
                  {fmt(debtsRemainingTotalCents)} {t.debtRemainingSuffix}
                </span>
              )}
              <button type="button" className="btn btn-sm" onClick={() => onOpenEntryModal("debt")}>
                <PlusIcon size={12} />
                <span>{t.entryTypeDebt}</span>
              </button>
            </div>
          </div>

          {filteredDebts.length === 0 ? (
            <div className="simple-empty-row">{t.noDebts}</div>
          ) : (
            <div className="simple-list">
              {filteredDebts.map((debt) => {
                const isPaid = debt.payment_status === "Paid";
                return (
                  <div
                    key={debt.id}
                    className={`simple-row simple-debt-row ${isPaid ? "is-paid" : ""} ${
                      !debt.active ? "is-paused" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className={`simple-check-btn ${isPaid ? "checked" : ""}`}
                      onClick={() => onTogglePaid("Debt", debt.id, cycle_header.cycle_index)}
                      title={debt.status_label}
                      aria-label={`${debt.creditor_name}: ${debt.status_label}`}
                    >
                      {isPaid && <CheckIcon size={12} />}
                    </button>

                    <div className="simple-row-main">
                      <div className="simple-row-title">
                        <InlineEditableText
                          value={debt.creditor_name}
                          onCommit={(nextTitle) => onRenameInline("Debt", debt.id, nextTitle)}
                        />
                      </div>
                      <div className="simple-debt-progress-row tabular-nums">
                        <div className="progress-track" style={{ width: 120 }}>
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.min(100, debt.payoff_percent)}%` }}
                          />
                        </div>
                        <span className="simple-row-sub">
                          {debt.payoff_percent}% · {debt.remaining_balance_formatted}{" "}
                          {t.debtRemainingSuffix}
                        </span>
                      </div>
                    </div>

                    {debt.has_iban && (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost tabular-nums"
                        onClick={() => handleCopyIbanClick(debt.id)}
                        title={debt.iban_masked || "IBAN"}
                      >
                        <CopyIcon size={12} />
                        <span>{copiedDebtId === debt.id ? "✓" : debt.iban_masked || "IBAN"}</span>
                      </button>
                    )}

                    <div className="simple-row-amount tabular-nums selectable-text">
                      {debt.monthly_installment_formatted}
                      <span className="simple-row-amount-unit">/{t.debtPerMonthSuffix}</span>
                    </div>

                    <div className="simple-row-actions row-hover-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onEditDebt(debt)}
                      >
                        {t.editItem}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDeleteDebt(debt.id)}
                        title={t.deleteItem}
                        aria-label={t.deleteItem}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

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
                <div className="page-caption">{payload.settings.mode_label}</div>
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
