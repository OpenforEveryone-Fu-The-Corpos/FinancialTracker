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
  CategoryView,
  PaymentStatus,
  UpsertExpenseInput_Deserialize,
} from "../bindings";
import {
  blockMinusKeyDown,
  CalendarDateValue,
  formatCalendarDateSlash,
  parseDecimalToCentsClient,
  sanitizeCurrencyInput,
  sanitizeDashFree,
  sanitizeLiveTextInput,
} from "../api/client";
import { useI18n } from "../i18n";
import { CategoryPicker } from "./CategoryPicker";
import { FluentDatePicker } from "./FluentDatePicker";
import { CheckIcon, PlusIcon } from "./Icons";

export interface QuickExpenseBarProps {
  categories: CategoryView[];
  currencyCode: string;
  defaultDate: CalendarDateValue;
  onSubmitExpense: (input: UpsertExpenseInput_Deserialize) => Promise<void>;
  onCreateCategory: (
    title: string,
    colorToken: string,
    scope: CategoryScope
  ) => Promise<string | void>;
  onRenameCategory?: (categoryId: string, nextTitle: string) => Promise<void>;
  onUpdateCategoryColor?: (category: CategoryView, nextColorToken: string) => Promise<void>;
  onDeleteCategory: (id: string, reassignToCategoryId?: string | null) => Promise<void>;
  ensureCategoryInScope: (chosenId: string, scope: CategoryScope) => Promise<string>;
}

export const QuickExpenseBar: React.FC<QuickExpenseBarProps> = ({
  categories,
  currencyCode,
  defaultDate,
  onSubmitExpense,
  onCreateCategory,
  onRenameCategory,
  onUpdateCategoryColor,
  onDeleteCategory,
  ensureCategoryInScope,
}) => {
  const { t } = useI18n();
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.scope === "SingleExpenses"),
    [categories]
  );

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string>(expenseCategories[0]?.id ?? "");
  const [dateVal, setDateVal] = useState<CalendarDateValue>(defaultDate);
  const [status, setStatus] = useState<PaymentStatus>("Open");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDateVal(defaultDate);
  }, [defaultDate.year, defaultDate.month, defaultDate.day]);

  useEffect(() => {
    if (!expenseCategories.some((c) => c.id === categoryId)) {
      setCategoryId(expenseCategories[0]?.id ?? "");
    }
  }, [expenseCategories, categoryId]);

  const parsedValidAmount = parseDecimalToCentsClient(amount.trim(), false);
  const canSubmit = sanitizeDashFree(title).length > 0 && parsedValidAmount !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanedTitle = sanitizeDashFree(title);
    if (!cleanedTitle) {
      titleInputRef.current?.focus();
      return;
    }
    if (parsedValidAmount === null) {
      setErrorMsg(`${t.amountLabel}: ${t.quickAmountPlaceholder}`);
      return;
    }

    setSaving(true);
    try {
      const catId = await ensureCategoryInScope(categoryId, "SingleExpenses");
      if (!catId) {
        throw new Error(t.selectCategoryFirstError);
      }
      await onSubmitExpense({
        id: null,
        title: cleanedTitle,
        amount_raw: amount.trim(),
        occurred_date: dateVal,
        occurred_on: formatCalendarDateSlash(dateVal),
        category_id: catId,
        payment_status: status,
      });
      setTitle("");
      setAmount("");
      titleInputRef.current?.focus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.addExpenseFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="quick-add-wrap">
      <form className="quick-add-bar" onSubmit={handleSubmit}>
        <div className="quick-add-title-cell">
          <PlusIcon size={15} className="quick-add-lead-icon" />
          <input
            ref={titleInputRef}
            type="text"
            className="quick-add-input"
            value={title}
            onChange={(e) => {
              setTitle(sanitizeLiveTextInput(e.target.value));
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={blockMinusKeyDown}
            placeholder={t.quickAddTitlePlaceholder}
            aria-label={t.quickAddTitlePlaceholder}
            autoComplete="off"
          />
        </div>

        <div className="quick-add-amount-cell">
          <input
            type="text"
            inputMode="decimal"
            className="quick-add-input quick-add-amount-input tabular-nums"
            value={amount}
            onKeyDown={blockMinusKeyDown}
            onChange={(e) => {
              setAmount(sanitizeCurrencyInput(e.target.value));
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={t.quickAmountPlaceholder}
            aria-label={t.amountLabel}
            autoComplete="off"
          />
          <span className="quick-add-currency">{currencyCode}</span>
        </div>

        <div className="quick-add-cat-cell">
          <CategoryPicker
            scope="SingleExpenses"
            variant="pill"
            categories={categories}
            selectedId={categoryId || (expenseCategories[0]?.id ?? "")}
            onSelect={setCategoryId}
            onCreateCategory={onCreateCategory}
            onRenameCategory={onRenameCategory}
            onUpdateCategoryColor={onUpdateCategoryColor}
            onDeleteCategory={onDeleteCategory}
          />
        </div>

        <div className="quick-add-date-cell">
          <FluentDatePicker
            value={dateVal}
            onChange={setDateVal}
            compact
            showQuickChips={false}
          />
        </div>

        <button
          type="button"
          className={`status-toggle-pill ${status === "Paid" ? "paid" : "open"}`}
          onClick={() => setStatus((s) => (s === "Paid" ? "Open" : "Paid"))}
          title={t.colStatus}
        >
          {status === "Paid" && <CheckIcon size={11} />}
          <span>{status === "Paid" ? t.paidStatus : t.openStatus}</span>
        </button>

        <button
          type="submit"
          className="btn btn-primary quick-add-submit"
          disabled={!canSubmit || saving}
        >
          <PlusIcon size={13} />
          <span>{t.quickAddSubmit}</span>
        </button>
      </form>

      {errorMsg && <div className="quick-add-error">{errorMsg}</div>}
    </div>
  );
};
