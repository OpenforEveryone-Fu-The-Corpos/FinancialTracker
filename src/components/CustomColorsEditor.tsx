// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { useState } from "react";
import { useI18n } from "../i18n";
import { CustomColorKey, useThemeAndLayout } from "../theme/themes";

interface ColorSlotDef {
  key: CustomColorKey;
  labelKey:
    | "colorSlotCanvas"
    | "colorSlotSurface"
    | "colorSlotCard"
    | "colorSlotDivider"
    | "colorSlotText"
    | "colorSlotTextMuted"
    | "colorSlotAccent"
    | "colorSlotSalary"
    | "colorSlotPaid"
    | "colorSlotOpen"
    | "colorSlotFree"
    | "colorSlotSubs"
    | "colorSlotExpenses";
}

const SURFACE_SLOTS: readonly ColorSlotDef[] = [
  { key: "canvasBg", labelKey: "colorSlotCanvas" },
  { key: "surfaceBg", labelKey: "colorSlotSurface" },
  { key: "cardBg", labelKey: "colorSlotCard" },
  { key: "dividerColor", labelKey: "colorSlotDivider" },
  { key: "textPrimary", labelKey: "colorSlotText" },
  { key: "textMuted", labelKey: "colorSlotTextMuted" },
  { key: "accent", labelKey: "colorSlotAccent" },
];

const SECTION_SLOTS: readonly ColorSlotDef[] = [
  { key: "salaryColor", labelKey: "colorSlotSalary" },
  { key: "paidColor", labelKey: "colorSlotPaid" },
  { key: "openColor", labelKey: "colorSlotOpen" },
  { key: "freeColor", labelKey: "colorSlotFree" },
  { key: "subsAccent", labelKey: "colorSlotSubs" },
  { key: "expensesAccent", labelKey: "colorSlotExpenses" },
];

export interface CustomColorsEditorProps {
  compact?: boolean;
}

export const CustomColorsEditor: React.FC<CustomColorsEditorProps> = ({ compact = false }) => {
  const { t } = useI18n();
  const { customColors, resolvedColors, setCustomColor, resetCustomColors } = useThemeAndLayout();
  const [draftHex, setDraftHex] = useState<Partial<Record<CustomColorKey, string>>>({});

  const overrideCount = Object.keys(customColors).length;

  const renderSlot = (slot: ColorSlotDef) => {
    const activeHex = resolvedColors[slot.key];
    const isOverridden = Boolean(customColors[slot.key]);
    const inputText = draftHex[slot.key] ?? activeHex.toUpperCase();

    return (
      <div key={slot.key} className={`custom-color-slot ${isOverridden ? "is-overridden" : ""}`}>
        <label className="custom-color-slot-main">
          <input
            type="color"
            className="color-native-input custom-color-swatch"
            value={activeHex}
            onChange={(e) => {
              const next = e.target.value;
              setDraftHex((prev) => {
                const copy = { ...prev };
                delete copy[slot.key];
                return copy;
              });
              setCustomColor(slot.key, next);
            }}
            aria-label={t[slot.labelKey]}
          />
          <span className="custom-color-slot-label">{t[slot.labelKey]}</span>
        </label>

        <div className="custom-color-slot-controls">
          <input
            type="text"
            className="input input-sm custom-color-hex tabular-nums"
            value={inputText}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
              setDraftHex((prev) => ({ ...prev, [slot.key]: cleaned }));
              if (/^#[0-9a-fA-F]{6}$/.test(cleaned) || /^#[0-9a-fA-F]{3}$/.test(cleaned)) {
                setCustomColor(slot.key, cleaned);
              }
            }}
            onBlur={() => {
              setDraftHex((prev) => {
                const copy = { ...prev };
                delete copy[slot.key];
                return copy;
              });
            }}
            aria-label={`${t[slot.labelKey]} Hex`}
          />
          {isOverridden && (
            <button
              type="button"
              className="btn btn-sm btn-ghost custom-color-reset-one"
              onClick={() => {
                setDraftHex((prev) => {
                  const copy = { ...prev };
                  delete copy[slot.key];
                  return copy;
                });
                setCustomColor(slot.key, null);
              }}
              title={t.resetSingleColor}
              aria-label={t.resetSingleColor}
            >
              ↺
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={`custom-colors-editor ${compact ? "is-compact" : ""}`}>
      <div className="custom-colors-header">
        <div>
          <div className="custom-colors-title">{t.individualColorsTitle}</div>
          <div className="custom-colors-subtitle">{t.individualColorsSubtitle}</div>
        </div>
        {overrideCount > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setDraftHex({});
              resetCustomColors();
            }}
          >
            {t.resetAllColors} ({overrideCount})
          </button>
        )}
      </div>

      <div className="custom-colors-group">
        <div className="field-label">{t.colorGroupSections}</div>
        <div className="custom-colors-grid">{SECTION_SLOTS.map(renderSlot)}</div>
      </div>

      <div className="custom-colors-group">
        <div className="field-label">{t.colorGroupSurface}</div>
        <div className="custom-colors-grid">{SURFACE_SLOTS.map(renderSlot)}</div>
      </div>
    </div>
  );
};
