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
  blockMinusKeyDown,
  CurrencyOption,
  PREDEFINED_CURRENCIES,
  resolveCurrencyOption,
  sanitizeDashFree,
  sanitizeLiveTextInput,
} from "../api/client";
import { STRINGS } from "../strings";
import { CheckIcon, ChevronDownIcon } from "./Icons";

export interface CurrencyPickerProps {
  id?: string;
  value: string;
  onChange: (currencyCode: string) => void;
  align?: "left" | "right";
}

export const CurrencyPicker: React.FC<CurrencyPickerProps> = ({
  id,
  value,
  onChange,
  align = "right",
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIndex, setHighlightIndex] = useState(0);

  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(() => resolveCurrencyOption(value), [value]);

  const allCurrencies = useMemo<readonly CurrencyOption[]>(() => {
    const existsInPredefined = PREDEFINED_CURRENCIES.some(
      (c) => c.code === selectedOption.code
    );
    if (existsInPredefined) {
      return PREDEFINED_CURRENCIES;
    }
    return [selectedOption, ...PREDEFINED_CURRENCIES];
  }, [selectedOption]);

  const queryLower = useMemo(() => sanitizeDashFree(query).toLowerCase(), [query]);

  const filteredCurrencies = useMemo(() => {
    if (!queryLower) return allCurrencies;
    return allCurrencies.filter(
      (c) =>
        c.code.toLowerCase().includes(queryLower) ||
        c.name.toLowerCase().includes(queryLower) ||
        c.unit.toLowerCase().includes(queryLower)
    );
  }, [allCurrencies, queryLower]);

  const activeIdx =
    filteredCurrencies.length === 0
      ? -1
      : Math.min(Math.max(0, highlightIndex), filteredCurrencies.length - 1);

  const openPopover = () => {
    setQuery("");
    const currentIdx = allCurrencies.findIndex((c) => c.code === selectedOption.code);
    setHighlightIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  };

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
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const handleSelect = (code: string) => {
    setOpen(false);
    setQuery("");
    onChange(code);
    triggerRef.current?.focus();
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
      if (filteredCurrencies.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % filteredCurrencies.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredCurrencies.length > 0) {
        setHighlightIndex(
          (prev) => (prev - 1 + filteredCurrencies.length) % filteredCurrencies.length
        );
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (activeIdx >= 0 && activeIdx < filteredCurrencies.length) {
        handleSelect(filteredCurrencies[activeIdx].code);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const triggerTitle = `${selectedOption.code} · ${selectedOption.name} (${selectedOption.unit})`;

  return (
    <div ref={wrapRef} className="category-picker-wrap is-input currency-picker-wrap">
      <button
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={STRINGS.selectCurrencyLabel}
        title={triggerTitle}
        className={`category-picker-trigger variant-input currency-picker-trigger ${
          open ? "open" : ""
        }`}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openPopover();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="currency-code-text tabular-nums">{selectedOption.code}</span>
        {selectedOption.unit !== selectedOption.code && (
          <span className="currency-unit-pill tabular-nums">{selectedOption.unit}</span>
        )}
        <ChevronDownIcon size={12} className="category-picker-chevron" />
      </button>

      {open && (
        <div
          className={`category-picker-popover currency-picker-popover ${
            align === "right" ? "align-right" : ""
          }`}
          role="listbox"
          aria-label={STRINGS.selectCurrencyLabel}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            ref={filterInputRef}
            type="text"
            className="input input-sm category-picker-search"
            value={query}
            onChange={(e) => {
              setQuery(sanitizeLiveTextInput(e.target.value));
              setHighlightIndex(0);
            }}
            onKeyDown={handleFilterKeyDown}
            placeholder={STRINGS.searchCurrencyPlaceholder}
            aria-label={STRINGS.searchCurrencyPlaceholder}
          />

          <div className="category-picker-list currency-picker-list">
            {filteredCurrencies.map((opt, idx) => {
              const isHighlighted = activeIdx === idx;
              const isSelected = opt.code === selectedOption.code;

              return (
                <button
                  key={opt.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`category-picker-option ${isHighlighted ? "highlighted" : ""} ${
                    isSelected ? "selected" : ""
                  }`}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(opt.code)}
                >
                  <span className="currency-option-main">
                    <span className="currency-option-unit tabular-nums">{opt.unit}</span>
                    <span className="currency-option-code tabular-nums">{opt.code}</span>
                    <span className="category-picker-option-text currency-option-name">
                      {opt.name}
                    </span>
                  </span>
                  {isSelected && <CheckIcon size={12} className="text-emerald" />}
                </button>
              );
            })}

            {filteredCurrencies.length === 0 && (
              <div className="category-picker-empty">{STRINGS.noCurrenciesFound}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
