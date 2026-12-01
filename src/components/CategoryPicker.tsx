// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CategoryScope, CategoryView } from "../bindings";
import {
  blockMinusKeyDown,
  CATEGORY_COLOR_OPTIONS,
  resolveCategoryColor,
  resolveCategoryHexFallback,
  sanitizeDashFree,
  sanitizeLiveTextInput,
} from "../api/client";
import { useI18n } from "../i18n";
import { CheckIcon, ChevronDownIcon, PlusIcon, TrashIcon } from "./Icons";

export interface ColorPaletteSelectorProps {
  value: string;
  onChange: (nextColorToken: string) => void;
  compact?: boolean;
}

export const ColorPaletteSelector: React.FC<ColorPaletteSelectorProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const { t } = useI18n();
  const hexValue = resolveCategoryHexFallback(value);

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="color-palette-grid" aria-label={t.chooseCategoryColorLabel}>
        {CATEGORY_COLOR_OPTIONS.map((opt) => {
          const storeVal = opt.cssBackground ? opt.token : opt.hex;
          const isColorSelected =
            value.trim().toLowerCase() === storeVal.toLowerCase() ||
            value.trim().toLowerCase() === opt.token.toLowerCase();
          return (
            <button
              key={opt.token}
              type="button"
              className={`color-dot-btn ${isColorSelected ? "selected" : ""}`}
              style={{
                width: compact ? 15 : 17,
                height: compact ? 15 : 17,
                background: opt.cssBackground ?? opt.hex,
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onChange(storeVal);
              }}
              title={opt.label}
              aria-label={opt.label}
            />
          );
        })}
      </div>

      <div className="color-custom-row">
        <input
          type="color"
          className="color-native-input"
          value={hexValue}
          onChange={(e) => onChange(e.target.value)}
          title={t.customColorLabel}
          aria-label={t.customColorLabel}
        />
        <input
          type="text"
          className="input input-sm tabular-nums"
          style={{ height: 24, fontSize: 11.5, padding: "0 7px", width: 88 }}
          value={value.startsWith("#") ? value : hexValue}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
            if (/^#[0-9a-fA-F]{3,6}$/.test(cleaned)) {
              onChange(cleaned);
            }
          }}
          placeholder="#38BDF8"
          aria-label={t.customColorLabel}
        />
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{t.customColorLabel}</span>
      </div>
    </div>
  );
};

export interface CategoryPickerProps {
  scope: CategoryScope;
  categories: CategoryView[];
  selectedId: string;
  onSelect: (categoryId: string) => void | Promise<void>;
  onCreateCategory: (
    title: string,
    colorToken: string,
    scope: CategoryScope
  ) => Promise<string | void>;
  onUpdateCategoryColor?: (category: CategoryView, nextColorToken: string) => Promise<void>;
  onDeleteCategory?: (
    categoryId: string,
    reassignToCategoryId?: string | null
  ) => Promise<void>;
  variant?: "input" | "pill";
  placeholder?: string;
}

export const CategoryPicker: React.FC<CategoryPickerProps> = ({
  scope,
  categories,
  selectedId,
  onSelect,
  onCreateCategory,
  onUpdateCategoryColor,
  onDeleteCategory,
  variant = "input",
  placeholder,
}) => {
  const { t } = useI18n();
  const effectivePlaceholder = placeholder ?? t.selectCategoryPlaceholder;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [creating, setCreating] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [recoloringCatId, setRecoloringCatId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
  } | null>(null);

  const scopedCategories = useMemo(
    () => categories.filter((c) => c.scope === scope),
    [categories, scope]
  );

  const defaultColorToken = useMemo(() => {
    const opt = CATEGORY_COLOR_OPTIONS[scopedCategories.length % CATEGORY_COLOR_OPTIONS.length];
    return opt.cssBackground ? opt.token : opt.hex;
  }, [scopedCategories.length]);

  const [chosenColor, setChosenColor] = useState<string>(defaultColorToken);

  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = Math.max(280, rect.width);
    const estHeight = 320;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(180, Math.min(380, openAbove ? spaceAbove : spaceBelow));
    const top = openAbove
      ? Math.max(8, rect.top - Math.min(estHeight, maxHeight) - 6)
      : Math.min(window.innerHeight - 180, rect.bottom + 6);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popWidth - 8));
    setPopoverPos({ top, left, minWidth: popWidth, maxHeight });
  }, []);

  const selectedCategory = useMemo(
    () =>
      scopedCategories.find((c) => c.id === selectedId) ??
      categories.find((c) => c.id === selectedId) ??
      null,
    [scopedCategories, categories, selectedId]
  );

  const trimmedQuery = useMemo(() => sanitizeDashFree(query), [query]);
  const queryLower = trimmedQuery.toLowerCase();

  const filteredCategories = useMemo(() => {
    if (!queryLower) return scopedCategories;
    return scopedCategories.filter((c) => c.title.toLowerCase().includes(queryLower));
  }, [scopedCategories, queryLower]);

  const exactMatchExists = useMemo(() => {
    if (!queryLower) return false;
    return scopedCategories.some((c) => c.title.trim().toLowerCase() === queryLower);
  }, [scopedCategories, queryLower]);

  const canCreate = trimmedQuery.length > 0 && !exactMatchExists;
  const totalOptions = filteredCategories.length + (canCreate ? 1 : 0);
  const activeIdx =
    totalOptions === 0 ? -1 : Math.min(Math.max(0, highlightIndex), totalOptions - 1);

  const openPopover = () => {
    setQuery("");
    setPendingDeleteId(null);
    setRecoloringCatId(null);
    setDeleteError(null);
    const currentIdx = scopedCategories.findIndex((c) => c.id === selectedId);
    setHighlightIndex(currentIdx >= 0 ? currentIdx : 0);
    const opt = CATEGORY_COLOR_OPTIONS[scopedCategories.length % CATEGORY_COLOR_OPTIONS.length];
    setChosenColor(opt.cssBackground ? opt.token : opt.hex);
    updatePopoverPosition();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
  }, [open, updatePopoverPosition, recoloringCatId, canCreate]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      filterInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
        setPendingDeleteId(null);
        setRecoloringCatId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        setPendingDeleteId(null);
        setRecoloringCatId(null);
        triggerRef.current?.focus();
      }
    };
    const onWindowResize = () => updatePopoverPosition();
    const onWindowScroll = (e: Event) => {
      if (popoverRef.current && popoverRef.current.contains(e.target as Node)) {
        return;
      }
      updatePopoverPosition();
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onWindowResize);
    window.addEventListener("scroll", onWindowScroll, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("scroll", onWindowScroll, true);
    };
  }, [open, updatePopoverPosition]);

  const handleSelectExisting = async (categoryId: string) => {
    setOpen(false);
    setQuery("");
    setPendingDeleteId(null);
    await onSelect(categoryId);
  };

  const handleCreate = async () => {
    if (!canCreate || creating) return;
    setCreating(true);
    try {
      const newId = await onCreateCategory(trimmedQuery, chosenColor, scope);
      if (newId) {
        await onSelect(newId);
      }
      setQuery("");
      setOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteOption = async (cat: CategoryView, forceAutoMove: boolean) => {
    if (!onDeleteCategory) return;
    setDeleteError(null);
    const totalLinked = cat.total_item_count ?? cat.item_count;
    if (!forceAutoMove && totalLinked > 0) {
      setPendingDeleteId((prev) => (prev === cat.id ? null : cat.id));
      return;
    }
    try {
      const fallbackOther = scopedCategories.find((c) => c.id !== cat.id);
      await onDeleteCategory(cat.id, forceAutoMove ? "__auto__" : null);
      setPendingDeleteId(null);
      if (selectedId === cat.id && fallbackOther) {
        await onSelect(fallbackOther.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("in use") || msg.toLowerCase().includes("categoryinuse")) {
        setPendingDeleteId(cat.id);
      } else {
        setDeleteError(sanitizeDashFree(msg || "Unable to delete category."));
      }
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openPopover();
      }
    }
  };

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    blockMinusKeyDown(e);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (totalOptions > 0) {
        setHighlightIndex((prev) => (prev + 1) % totalOptions);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (totalOptions > 0) {
        setHighlightIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (activeIdx >= 0 && activeIdx < filteredCategories.length) {
        void handleSelectExisting(filteredCategories[activeIdx].id);
      } else if (canCreate && activeIdx === filteredCategories.length) {
        void handleCreate();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const displayDotColor = selectedCategory
    ? resolveCategoryColor(selectedCategory.color_token)
    : "#646E80";

  const triggerLabel = selectedCategory
    ? sanitizeDashFree(selectedCategory.title)
    : effectivePlaceholder;

  return (
    <div
      ref={wrapRef}
      className={`category-picker-wrap ${variant === "pill" ? "is-pill" : "is-input"}`}
    >
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={t.selectCategoryLabel}
        title={triggerLabel}
        className={`category-picker-trigger ${
          variant === "pill" ? "variant-pill" : "variant-input"
        } ${open ? "open" : ""}`}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openPopover();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="category-dot" style={{ background: displayDotColor }} />
        <span className="category-picker-label">{triggerLabel}</span>
        <ChevronDownIcon size={12} className="category-picker-chevron" />
      </button>

      {open &&
        popoverPos &&
        createPortal(
          <div
            ref={popoverRef}
            className="category-picker-popover category-picker-popover-portal"
            role="listbox"
            aria-label={t.selectCategoryLabel}
            style={{
              position: "fixed",
              top: popoverPos.top,
              left: popoverPos.left,
              minWidth: popoverPos.minWidth,
              maxHeight: popoverPos.maxHeight,
              zIndex: 9000,
              display: "flex",
              flexDirection: "column",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              ref={filterInputRef}
              type="text"
              className="input input-sm category-picker-search"
              value={query}
              onChange={(e) => {
                const cleaned = sanitizeLiveTextInput(e.target.value);
                setQuery(cleaned);
                setHighlightIndex(0);
              }}
              onKeyDown={handleFilterKeyDown}
              placeholder={t.findOrCreateCategoryPlaceholder}
              aria-label={t.findOrCreateCategoryPlaceholder}
            />

            {deleteError && (
              <div
                className="error-banner"
                style={{ margin: "4px 0", padding: "4px 8px", fontSize: 11 }}
              >
                <span>{deleteError}</span>
              </div>
            )}

            <div className="category-picker-list" style={{ overflowY: "auto", flex: "1 1 auto" }}>
              {filteredCategories.map((cat, idx) => {
                const isHighlighted = activeIdx === idx;
                const isSelected = cat.id === selectedId;
                const catBg = resolveCategoryColor(cat.color_token);
                const isConfirmingDelete = pendingDeleteId === cat.id;
                const isRecoloring = recoloringCatId === cat.id;

                return (
                  <div key={cat.id}>
                    <div
                      className={`category-picker-option ${isHighlighted ? "highlighted" : ""} ${
                        isSelected ? "selected" : ""
                      }`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                      onMouseEnter={() => setHighlightIndex(idx)}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        {onUpdateCategoryColor ? (
                          <button
                            type="button"
                            className="category-dot-trigger"
                            style={{ background: catBg }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecoloringCatId((prev) => (prev === cat.id ? null : cat.id));
                            }}
                            title={t.cycleCategoryColorHint}
                            aria-label={t.cycleCategoryColorHint}
                          />
                        ) : (
                          <span className="category-dot" style={{ background: catBg }} />
                        )}
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            minWidth: 0,
                            flex: 1,
                            border: 0,
                            background: "transparent",
                            padding: 0,
                            textAlign: "left",
                            color: "inherit",
                            cursor: "pointer",
                          }}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => void handleSelectExisting(cat.id)}
                        >
                          <span className="category-picker-option-text">
                            {sanitizeDashFree(cat.title)}
                          </span>
                        </button>
                      </div>

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          flexShrink: 0,
                        }}
                      >
                        {isSelected && !isConfirmingDelete && (
                          <CheckIcon size={12} className="text-emerald" />
                        )}
                        {onDeleteCategory && isConfirmingDelete && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            style={{ height: 20, padding: "0 6px", fontSize: 10.5 }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteOption(cat, true);
                            }}
                          >
                            {t.moveAndDeleteCategory}
                          </button>
                        )}
                        {onDeleteCategory && (
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 20, height: 20 }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteOption(cat, false);
                            }}
                            title={t.deleteEmptyCategoryHint}
                            aria-label={t.deleteEmptyCategoryHint}
                          >
                            <TrashIcon size={11} />
                          </button>
                        )}
                      </span>
                    </div>

                    {isRecoloring && onUpdateCategoryColor && (
                      <div className="category-recolor-box" onClick={(e) => e.stopPropagation()}>
                        <ColorPaletteSelector
                          value={cat.color_token}
                          compact
                          onChange={(nextToken) => {
                            void onUpdateCategoryColor(cat, nextToken);
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredCategories.length === 0 && !canCreate && (
                <div className="category-picker-empty">{t.noCategoriesFound}</div>
              )}
            </div>

            {canCreate ? (
              <div className="category-picker-create">
                <button
                  type="button"
                  role="option"
                  aria-selected={activeIdx === filteredCategories.length}
                  disabled={creating}
                  className={`category-picker-option create-action ${
                    activeIdx === filteredCategories.length ? "highlighted" : ""
                  }`}
                  onMouseEnter={() => setHighlightIndex(filteredCategories.length)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleCreate()}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                    <PlusIcon size={12} className="text-emerald" />
                    <span
                      className="category-dot"
                      style={{ background: resolveCategoryColor(chosenColor) }}
                    />
                    <span className="category-picker-option-text">
                      {`${t.createCategoryPrefix} "${trimmedQuery}"`}
                    </span>
                  </span>
                </button>

                <ColorPaletteSelector
                  value={chosenColor}
                  compact
                  onChange={(nextToken) => {
                    setChosenColor(nextToken);
                    setHighlightIndex(filteredCategories.length);
                  }}
                />
              </div>
            ) : (
              <div className="category-picker-footer-hint">
                <PlusIcon size={11} />
                <span>{t.categoryDropdownHint}</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
