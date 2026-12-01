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
  CategoryView,
  commands,
  DashboardBootstrapPayload_Serialize,
  DebtObligationView_Serialize,
  IbanValidationView,
  ItemKind,
  RankEntityKind,
  RenameEntityKind,
  UpsertCategoryInput_Deserialize,
  UpsertDebtInput_Deserialize,
} from "../bindings";
import {
  blockMinusKeyDown,
  CATEGORY_COLOR_OPTIONS,
  centsToEuInput,
  formatCentsClient,
  formatLabelWithCurrency,
  resolveCategoryColor,
  sanitizeCurrencyInput,
  sanitizeDashFree,
  sanitizeLiveTextInput,
  unwrapCommand,
} from "../api/client";
import { CategoryPicker, ColorPaletteSelector } from "../components/CategoryPicker";
import { ContextMenuEntry, useContextMenu } from "../components/ContextMenu";
import {
  CheckIcon,
  CopyIcon,
  DragGripIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  RenameIcon,
  TrashIcon,
} from "../components/Icons";
import { InlineEditableText } from "../components/InlineEditableText";
import { usePointerDrag } from "../components/usePointerDrag";
import { useI18n } from "../i18n";

interface DebtsViewProps {
  payload: DashboardBootstrapPayload_Serialize;
  onUpsertDebt: (input: UpsertDebtInput_Deserialize) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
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
  onValidateIban: (raw: string) => Promise<IbanValidationView>;
  onCopyIban: (debtId: string) => Promise<void>;
}

function chunkIbanInput(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    chunks.push(clean.slice(i, i + 4));
  }
  return chunks.join(" ");
}

export const DebtsView: React.FC<DebtsViewProps> = ({
  payload,
  onUpsertDebt,
  onDeleteDebt,
  onTogglePaid,
  onMoveRank,
  onRenameInline,
  onUpsertCategory,
  onDeleteCategory,
  onValidateIban,
  onCopyIban,
}) => {
  const { t } = useI18n();
  const ctx = useContextMenu();
  const [renameTriggers, setRenameTriggers] = useState<Record<string, number>>({});
  const { debts, categories, cycle_header, salary_schedule } = payload;

  const debtCategories = useMemo(
    () => categories.filter((c) => c.scope === "Debts"),
    [categories]
  );
  const availableCategories = debtCategories.length > 0 ? debtCategories : categories;

  const [editing, setEditing] = useState<DebtObligationView_Serialize | null>(null);
  const [creditorName, setCreditorName] = useState("");
  const [ibanInput, setIbanInput] = useState("");
  const [ibanStatus, setIbanStatus] = useState<IbanValidationView | null>(null);
  const [categoryId, setCategoryId] = useState(availableCategories[0]?.id ?? "");
  const [principalRaw, setPrincipalRaw] = useState("");
  const [installmentRaw, setInstallmentRaw] = useState("");
  const [initialPaidRaw, setInitialPaidRaw] = useState("0,00");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Debt Category Bar state
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [colorSwatchCatId, setColorSwatchCatId] = useState<string | null>(null);
  const [pendingDeleteCatId, setPendingDeleteCatId] = useState<string | null>(null);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatTitle, setNewCatTitle] = useState("");
  const [newCatColor, setNewCatColor] = useState<string>(CATEGORY_COLOR_OPTIONS[0].hex);

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealedIbans, setRevealedIbans] = useState<Record<string, string>>({});
  const [copyToastVisible, setCopyToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (categoryFilter !== "all" && !debtCategories.some((c) => c.id === categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [debtCategories, categoryFilter]);

  const dragMetas = useMemo(
    () =>
      debts.map((debt) => ({
        id: debt.id,
        label: debt.creditor_name,
        subtitle: debt.monthly_installment_formatted,
        categoryId: null,
        sortRank: debt.sort_rank,
      })),
    [debts]
  );

  const { dragging, pointer, dropTarget, startDrag, handleKeyboardReorder, applyPreviewOrder } =
    usePointerDrag({
      items: dragMetas,
      onReorder: (id, _targetCat, prevRank, nextRank) =>
        onMoveRank("Debt", id, null, prevRank, nextRank),
    });

  const catDragMetas = useMemo(
    () =>
      debtCategories.map((c) => ({
        id: c.id,
        label: c.title,
        subtitle: c.subtotal_formatted,
        categoryId: null,
        sortRank: c.sort_rank,
      })),
    [debtCategories]
  );

  const catDrag = usePointerDrag({
    items: catDragMetas,
    itemAttr: "data-debt-cat-id",
    dropContainerAttr: "",
    onReorder: (id, _targetCat, prevRank, nextRank) =>
      onMoveRank("Category", id, null, prevRank, nextRank),
  });

  const orderedDebtCategories = useMemo(
    () => catDrag.applyPreviewOrder(debtCategories),
    [catDrag, debtCategories]
  );

  const orderedDebts = useMemo(() => {
    const base = applyPreviewOrder(debts);
    if (categoryFilter === "all") return base;
    return base.filter((d) => d.category_id === categoryFilter);
  }, [applyPreviewOrder, debts, categoryFilter]);

  const activeCategoryId = categories.some((c) => c.id === categoryId)
    ? categoryId
    : (availableCategories[0]?.id ?? "");

  const handleIbanChange = async (rawValue: string) => {
    const chunked = chunkIbanInput(rawValue);
    setIbanInput(chunked);
    const compact = chunked.replace(/\s+/g, "");
    if (!compact) {
      setIbanStatus(null);
      return;
    }
    try {
      const check = await onValidateIban(compact);
      setIbanStatus(check);
    } catch {
      setIbanStatus(null);
    }
  };

  const handleCopyIbanClick = async (debtId: string) => {
    setErrorMsg(null);
    try {
      await onCopyIban(debtId);
      setCopyToastVisible(true);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setCopyToastVisible(false);
        toastTimerRef.current = null;
      }, 20000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to copy IBAN.");
    }
  };

  const startEdit = (debt: DebtObligationView_Serialize) => {
    setEditing(debt);
    setCreditorName(debt.creditor_name);
    setIbanInput("");
    if (debt.has_iban) {
      void unwrapCommand(commands.revealDebtIban(debt.id))
        .then((iban) => setIbanInput(iban))
        .catch(() => {});
    }
    setIbanStatus(null);
    setCategoryId(debt.category_id);
    setPrincipalRaw(centsToEuInput(debt.total_principal_cents));
    setInstallmentRaw(centsToEuInput(debt.monthly_installment_cents));
    setInitialPaidRaw(centsToEuInput(debt.initial_paid_cents));
    setErrorMsg(null);
  };

  const resetForm = () => {
    setEditing(null);
    setCreditorName("");
    setIbanInput("");
    setIbanStatus(null);
    setPrincipalRaw("");
    setInstallmentRaw("");
    setInitialPaidRaw("0,00");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    let chosenCatId = activeCategoryId;
    try {
      if (!chosenCatId) {
        const created = await onUpsertCategory({
          id: null,
          title: "General",
          color_token: CATEGORY_COLOR_OPTIONS[0].hex,
          scope: "Debts",
        });
        if (typeof created === "string" && created) {
          chosenCatId = created;
          setCategoryId(created);
        }
      }
      if (!chosenCatId) {
        setErrorMsg("Create or select a debt category first.");
        return;
      }
      await onUpsertDebt({
        id: editing ? editing.id : null,
        creditor_name: sanitizeDashFree(creditorName),
        iban_raw: ibanInput.trim() ? ibanInput.trim() : null,
        category_id: chosenCatId,
        total_principal_raw: principalRaw.trim(),
        monthly_installment_raw: installmentRaw.trim(),
        initial_paid_raw: initialPaidRaw.trim() || "0,00",
        active: editing ? editing.active : true,
      });
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to save creditor.");
    }
  };

  const handleDeleteDebtCategory = async (cat: CategoryView, forceAuto: boolean) => {
    setErrorMsg(null);
    const totalLinked = cat.total_item_count ?? cat.item_count;
    if (!forceAuto && totalLinked > 0) {
      setPendingDeleteCatId((prev) => (prev === cat.id ? null : cat.id));
      return;
    }
    try {
      await onDeleteCategory(cat.id, forceAuto ? "__auto__" : null);
      setPendingDeleteCatId(null);
      if (categoryFilter === cat.id) setCategoryFilter("all");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("in use") || msg.toLowerCase().includes("categoryinuse")) {
        setPendingDeleteCatId(cat.id);
      } else {
        setErrorMsg(sanitizeDashFree(msg || "Unable to delete debt category."));
      }
    }
  };

  const handleCreateDebtCategory = async () => {
    const clean = sanitizeDashFree(newCatTitle);
    if (!clean) return;
    setErrorMsg(null);
    try {
      const created = await onUpsertCategory({
        id: null,
        title: clean,
        color_token: newCatColor,
        scope: "Debts",
      });
      if (typeof created === "string" && created) {
        setCategoryId(created);
      }
      setNewCatTitle("");
      setNewCatOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to create category.");
    }
  };

  return (
    <div>
      {ctx.menu}
      {errorMsg && <div className="error-banner">{errorMsg}</div>}

      {/* Debt Category Management Bar (Create, Recolor with 32+ colors, Rename, Reorder & Delete) */}
      <div
        className="fluent-card-compact"
        style={{
          marginBottom: 12,
          background: "var(--bg-surface)",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
            {t.debtCategoriesLabel}:
          </span>
          <button
            type="button"
            className={`category-filter-pill ${categoryFilter === "all" ? "active" : ""}`}
            onClick={() => setCategoryFilter("all")}
          >
            {t.allCategories}
          </button>

          {orderedDebtCategories.map((cat) => {
            const isSel = categoryFilter === cat.id;
            const catBg = resolveCategoryColor(cat.color_token);
            const isColorOpen = colorSwatchCatId === cat.id;
            const isConfirmDel = pendingDeleteCatId === cat.id;

            return (
              <div
                key={cat.id}
                data-debt-cat-id={cat.id}
                className={`category-filter-pill ${isSel ? "active" : ""}`}
                style={{ cursor: "pointer", position: "relative" }}
                onClick={() => setCategoryFilter((prev) => (prev === cat.id ? "all" : cat.id))}
              >
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 16, height: 16, borderRadius: "50%", padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setColorSwatchCatId((prev) => (prev === cat.id ? null : cat.id));
                  }}
                  title={t.cycleCategoryColorHint}
                >
                  <span className="category-dot" style={{ background: catBg }} />
                </button>

                <InlineEditableText
                  value={cat.title}
                  onCommit={(nextTitle) => onRenameInline("Category", cat.id, nextTitle)}
                />

                <span className="tabular-nums" style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                  {cat.total_item_count ?? cat.item_count}
                </span>

                {isConfirmDel && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    style={{ height: 20, padding: "0 7px", fontSize: 10.5, borderRadius: 9999 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteDebtCategory(cat, true);
                    }}
                  >
                    {t.moveAndDeleteCategory}
                  </button>
                )}

                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 18, height: 18 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteDebtCategory(cat, false);
                  }}
                  title={t.deleteEmptyCategoryHint}
                  aria-label={t.deleteItem}
                >
                  <TrashIcon size={11} />
                </button>

                <button
                  type="button"
                  className="drag-handle"
                  style={{ width: 16, height: 18 }}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) =>
                    catDrag.startDrag(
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
                  title="Drag to reorder"
                >
                  <DragGripIcon size={11} />
                </button>

                {isColorOpen && (
                  <div
                    className="category-picker-popover"
                    style={{ top: "calc(100% + 6px)", left: 0, zIndex: 900, minWidth: 230, padding: 8 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ColorPaletteSelector
                      value={cat.color_token}
                      compact
                      onChange={(nextToken) => {
                        setColorSwatchCatId(null);
                        void onUpsertCategory({
                          id: cat.id,
                          title: cat.title,
                          color_token: nextToken,
                          scope: "Debts",
                        });
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}

          <div style={{ position: "relative", display: "inline-flex" }}>
            <button
              type="button"
              className={`category-filter-pill ${newCatOpen ? "active" : ""}`}
              onClick={() => {
                setNewCatTitle("");
                setNewCatColor(
                  CATEGORY_COLOR_OPTIONS[debtCategories.length % CATEGORY_COLOR_OPTIONS.length].hex
                );
                setNewCatOpen((v) => !v);
              }}
            >
              <PlusIcon size={11} className="text-emerald" />
              <span>{t.newCategoryButton}</span>
            </button>

            {newCatOpen && (
              <div
                className="category-picker-popover"
                style={{ top: "calc(100% + 6px)", left: 0, minWidth: 260, padding: 10, gap: 8, zIndex: 900 }}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="text"
                  className="input input-sm"
                  value={newCatTitle}
                  onKeyDown={(e) => {
                    blockMinusKeyDown(e);
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateDebtCategory();
                    } else if (e.key === "Escape") {
                      setNewCatOpen(false);
                    }
                  }}
                  onChange={(e) => setNewCatTitle(sanitizeLiveTextInput(e.target.value))}
                  placeholder={t.newCategoryPlaceholder}
                  autoFocus
                />
                <ColorPaletteSelector value={newCatColor} compact onChange={setNewCatColor} />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setNewCatOpen(false)}>
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={!sanitizeDashFree(newCatTitle)}
                    onClick={() => void handleCreateDebtCategory()}
                  >
                    {t.save}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="fluent-card-compact"
        style={{ marginBottom: 14, background: "var(--bg-surface)" }}
      >
        <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 10 }}>
          {editing ? `${t.editItem}: ${editing.creditor_name}` : t.addDebt}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1.6fr", gap: 10, marginBottom: 10 }}>
          <div>
            <label className="field-label">{t.creditorNameLabel}</label>
            <input
              type="text"
              className="input input-sm"
              value={creditorName}
              onChange={(e) => setCreditorName(sanitizeLiveTextInput(e.target.value))}
              placeholder={t.creditorPlaceholder}
            />
          </div>
          <div>
            <label className="field-label">{t.categoryLabel}</label>
            <CategoryPicker
              scope="Debts"
              variant="input"
              categories={categories}
              selectedId={activeCategoryId}
              onSelect={setCategoryId}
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="field-label">{t.ibanLabel}</label>
              {ibanStatus && (
                <span
                  className={`status-badge ${ibanStatus.valid ? "emerald" : "coral"}`}
                  style={{ marginBottom: 4 }}
                >
                  {ibanStatus.message}
                </span>
              )}
            </div>
            <input
              type="text"
              className="input input-sm tabular-nums"
              value={ibanInput}
              onChange={(e) => handleIbanChange(e.target.value)}
              placeholder={t.ibanPlaceholder}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 10, alignItems: "end" }}>
          <div>
            <label className="field-label">
              {formatLabelWithCurrency(t.totalPrincipalLabel, salary_schedule.currency_code)}
            </label>
            <input
              type="text"
              className="input input-sm tabular-nums"
              value={principalRaw}
              onKeyDown={blockMinusKeyDown}
              onChange={(e) => setPrincipalRaw(sanitizeCurrencyInput(e.target.value))}
              placeholder="119,88"
            />
          </div>
          <div>
            <label className="field-label">
              {formatLabelWithCurrency(t.monthlyInstallmentLabel, salary_schedule.currency_code)}
            </label>
            <input
              type="text"
              className="input input-sm tabular-nums"
              value={installmentRaw}
              onKeyDown={blockMinusKeyDown}
              onChange={(e) => setInstallmentRaw(sanitizeCurrencyInput(e.target.value))}
              placeholder="9,99"
            />
          </div>
          <div>
            <label className="field-label">
              {formatLabelWithCurrency(t.initialPaidLabel, salary_schedule.currency_code)}
            </label>
            <input
              type="text"
              className="input input-sm tabular-nums"
              value={initialPaidRaw}
              onKeyDown={blockMinusKeyDown}
              onChange={(e) => setInitialPaidRaw(sanitizeCurrencyInput(e.target.value))}
              placeholder="0,00"
            />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm">
              <PlusIcon />
              <span>{editing ? t.save : t.addDebt}</span>
            </button>
            {editing && (
              <button type="button" className="btn btn-sm" onClick={resetForm}>
                {t.cancel}
              </button>
            )}
          </div>
        </div>
      </form>

      {orderedDebts.length === 0 ? (
        <div
          className="fluent-card-compact"
          style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}
        >
          {t.noDebts}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: 12 }}>
          {orderedDebts.map((debt) => {
            const revealed = Boolean(revealedIds[debt.id]);
            const isPaid = debt.payment_status === "Paid";
            const paidSoFarCents = Math.max(
              0,
              debt.total_principal_cents - debt.remaining_balance_cents
            );
            const paidSoFarFormatted = formatCentsClient(
              paidSoFarCents,
              salary_schedule.currency_code
            );
            const cyclesRemaining =
              debt.remaining_balance_cents <= 0
                ? 0
                : debt.monthly_installment_cents > 0
                ? Math.ceil(debt.remaining_balance_cents / debt.monthly_installment_cents)
                : 0;
            const isDragging = dragging?.id === debt.id;
            const isDropBefore =
              dropTarget?.targetId === debt.id && dropTarget.position === "before";
            const isDropAfter =
              dropTarget?.targetId === debt.id && dropTarget.position === "after";

            return (
              <div
                key={debt.id}
                data-drag-item-id={debt.id}
                className={`fluent-card debt-card ${isDragging ? "is-dragging" : ""} ${
                  isDropBefore ? "drop-before" : isDropAfter ? "drop-after" : ""
                }`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  background: "var(--bg-surface)",
                }}
                onContextMenu={(e) => {
                  const entries: ContextMenuEntry[] = [
                    { id: "hdr", header: debt.creditor_name },
                    {
                      id: "rename",
                      label: t.contextRename,
                      icon: <RenameIcon size={13} />,
                      onSelect: () =>
                        setRenameTriggers((prev) => ({ ...prev, [debt.id]: (prev[debt.id] ?? 0) + 1 })),
                    },
                    {
                      id: "edit",
                      label: t.editItem,
                      icon: <EditIcon size={13} />,
                      onSelect: () => startEdit(debt),
                    },
                    {
                      id: "toggle",
                      label: isPaid ? t.markAsOpen : t.markAsPaid,
                      icon: <CheckIcon size={13} />,
                      onSelect: () => onTogglePaid("Debt", debt.id, cycle_header.cycle_index),
                    },
                    { id: "sep", separator: true },
                    {
                      id: "delete",
                      label: t.deleteItem,
                      icon: <TrashIcon size={13} />,
                      danger: true,
                      onSelect: () => onDeleteDebt(debt.id),
                    },
                  ];
                  ctx.openAt(e, entries);
                }}
                onKeyDown={(e) => {
                  if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                    e.preventDefault();
                    handleKeyboardReorder(
                      {
                        id: debt.id,
                        label: debt.creditor_name,
                        categoryId: null,
                        sortRank: debt.sort_rank,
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
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <span
                        className="category-dot"
                        style={{ background: resolveCategoryColor(debt.category_color) }}
                      />
                      <strong style={{ fontSize: 14 }}>
                        <InlineEditableText
                          value={debt.creditor_name}
                          editingTrigger={renameTriggers[debt.id]}
                          onCommit={(nextName) => onRenameInline("Debt", debt.id, nextName)}
                        />
                      </strong>
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <CategoryPicker
                        scope="Debts"
                        variant="pill"
                        categories={categories}
                        selectedId={debt.category_id}
                        onSelect={(nextCatId) =>
                          onMoveRank("Debt", debt.id, nextCatId, null, null)
                        }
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
                    </div>
                  </div>

                  <div className="row-hover-actions" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <button
                      type="button"
                      className={`status-toggle-pill ${isPaid ? "paid" : "open"}`}
                      onClick={() => onTogglePaid("Debt", debt.id, cycle_header.cycle_index)}
                    >
                      {isPaid && <CheckIcon size={11} />}
                      {isPaid ? t.paidStatus : t.openStatus}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => startEdit(debt)}
                    >
                      {t.editItem}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onDeleteDebt(debt.id)}
                      title={t.deleteItem}
                    >
                      <TrashIcon />
                    </button>
                    <button
                      type="button"
                      className="drag-handle"
                      onPointerDown={(e) =>
                        startDrag(
                          {
                            id: debt.id,
                            label: debt.creditor_name,
                            subtitle: debt.monthly_installment_formatted,
                            categoryId: null,
                            sortRank: debt.sort_rank,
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

                {debt.has_iban && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      padding: "6px 10px",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <span
                      className="tabular-nums selectable-text"
                      style={{ fontSize: 12, letterSpacing: "0.02em" }}
                    >
                      {revealed ? revealedIbans[debt.id] ?? debt.iban_masked : debt.iban_masked}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          if (!revealed && revealedIbans[debt.id] === undefined) {
                            void unwrapCommand(commands.revealDebtIban(debt.id))
                              .then((iban) =>
                                setRevealedIbans((prev) => ({ ...prev, [debt.id]: iban }))
                              )
                              .catch(() => {});
                          }
                          setRevealedIds((prev) => ({ ...prev, [debt.id]: !prev[debt.id] }));
                        }}
                        title={revealed ? t.hideIban : t.revealIban}
                      >
                        {revealed ? <EyeOffIcon /> : <EyeIcon />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleCopyIbanClick(debt.id)}
                      >
                        <CopyIcon />
                        <span>{t.copyIban}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div
                  style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 12 }}
                  className="tabular-nums"
                >
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>{t.monthlyInstallmentLabel}</div>
                    <div className="text-coral selectable-text" style={{ fontWeight: 600 }}>
                      {debt.monthly_installment_formatted}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>{t.paidStatus}</div>
                    <div className="text-emerald selectable-text" style={{ fontWeight: 600 }}>
                      {paidSoFarFormatted}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)" }}>{t.debtRemainingSuffix}</div>
                    <div className="text-coral selectable-text" style={{ fontWeight: 600 }}>
                      {debt.remaining_balance_formatted}
                    </div>
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 11.5,
                      marginBottom: 4,
                    }}
                  >
                    <span className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                      {cyclesRemaining === 0
                        ? "100%"
                        : `${cyclesRemaining} ${cyclesRemaining === 1 ? "cycle" : "cycles"} ${t.debtRemainingSuffix}`}
                    </span>
                    <span
                      className="tabular-nums selectable-text"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {Math.round(debt.payoff_percent)}% · {debt.total_principal_formatted}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.max(0, Math.min(100, debt.payoff_percent))}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dragging && (
        <div className="drag-ghost" style={{ left: pointer.x + 14, top: pointer.y + 10 }}>
          <span style={{ fontWeight: 600 }}>{dragging.label}</span>
          {dragging.subtitle && <span className="tabular-nums">{dragging.subtitle}</span>}
        </div>
      )}

      {copyToastVisible && (
        <div className="toast-banner" role="status">
          <CheckIcon size={14} className="text-emerald" />
          <span className="tabular-nums">{t.copiedClearsIn20s}</span>
        </div>
      )}
    </div>
  );
};
