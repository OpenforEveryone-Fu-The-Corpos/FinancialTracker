// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { commands } from "../bindings";

export type LayoutMode = "microsoft" | "simple";

export interface CustomGradientConfig {
  color1: string;
  color2: string;
  color3: string;
  angle: number;
  accent: string;
  isLight: boolean;
}

export interface CustomColorOverrides {
  canvasBg?: string;
  surfaceBg?: string;
  cardBg?: string;
  dividerColor?: string;
  textPrimary?: string;
  textMuted?: string;
  accent?: string;
  salaryColor?: string;
  paidColor?: string;
  openColor?: string;
  freeColor?: string;
  subsAccent?: string;
  expensesAccent?: string;
}

export type CustomColorKey = keyof CustomColorOverrides;

export interface ThemeDefinition {
  id: string;
  name: string;
  category: "solid" | "gradient" | "custom";
  isLight: boolean;
  previewBackground: string;
  previewAccent: string;
  vars: Record<string, string>;
}

export const STORAGE_THEME_KEY = "fit_theme_id";
export const STORAGE_CUSTOM_THEME_KEY = "fit_custom_theme_v1";
export const STORAGE_CUSTOM_COLORS_KEY = "fit_custom_colors_v1";
export const STORAGE_LAYOUT_KEY = "fit_layout_mode";

export const DEFAULT_CUSTOM_GRADIENT: CustomGradientConfig = {
  color1: "#181030",
  color2: "#2c1238",
  color3: "#0f2438",
  angle: 135,
  accent: "#a855f7",
  isLight: false,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(127, 109, 242, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildGradientThemeVars(
  c1: string,
  c2: string,
  c3: string,
  angle: number,
  accent: string,
  isLight: boolean
): Record<string, string> {
  const grad = `linear-gradient(${angle}deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`;
  const heroGrad = isLight
    ? `linear-gradient(${angle}deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.72) 100%)`
    : `linear-gradient(${angle}deg, ${hexToRgba(accent, 0.16)} 0%, rgba(16, 18, 26, 0.78) 65%, rgba(12, 14, 22, 0.88) 100%)`;

  if (isLight) {
    return {
      "--bg-canvas": c1,
      "--bg-canvas-gradient": grad,
      "--bg-nav-gradient": "rgba(255, 255, 255, 0.56)",
      "--bg-hero-gradient": heroGrad,
      "--bg-surface": "rgba(255, 255, 255, 0.72)",
      "--bg-card": "rgba(255, 255, 255, 0.84)",
      "--bg-hover": "rgba(15, 23, 42, 0.06)",
      "--bg-active": "rgba(15, 23, 42, 0.11)",
      "--bg-elevated": "#ffffff",
      "--bg-input": "rgba(255, 255, 255, 0.92)",
      "--border-subtle": "rgba(15, 23, 42, 0.10)",
      "--border-strong": "rgba(15, 23, 42, 0.20)",
      "--border-input-bottom": "rgba(15, 23, 42, 0.24)",
      "--text-primary": "#141824",
      "--text-secondary": "#3e4659",
      "--text-muted": "#667085",
      "--accent": accent,
      "--accent-hover": accent,
      "--accent-soft": hexToRgba(accent, 0.15),
      "--accent-line": hexToRgba(accent, 0.45),
      "--accent-on": "#ffffff",
      "--accent-emerald": "#059669",
      "--accent-emerald-hover": "#10b981",
      "--accent-emerald-soft": "rgba(5, 150, 105, 0.14)",
      "--accent-emerald-line": "rgba(5, 150, 105, 0.36)",
      "--accent-blue": "#0284c7",
      "--accent-blue-soft": "rgba(2, 132, 199, 0.14)",
      "--accent-coral": "#e11d48",
      "--accent-coral-soft": "rgba(225, 29, 72, 0.12)",
      "--accent-amber": "#d97706",
      "--accent-amber-soft": "rgba(217, 119, 6, 0.14)",
    };
  }

  return {
    "--bg-canvas": c1,
    "--bg-canvas-gradient": grad,
    "--bg-nav-gradient": "rgba(8, 9, 15, 0.46)",
    "--bg-hero-gradient": heroGrad,
    "--bg-surface": "rgba(12, 14, 22, 0.62)",
    "--bg-card": "rgba(18, 20, 30, 0.74)",
    "--bg-hover": "rgba(255, 255, 255, 0.07)",
    "--bg-active": "rgba(255, 255, 255, 0.12)",
    "--bg-elevated": "#1b1d2b",
    "--bg-input": "rgba(10, 12, 19, 0.75)",
    "--border-subtle": "rgba(255, 255, 255, 0.09)",
    "--border-strong": "rgba(255, 255, 255, 0.18)",
    "--border-input-bottom": "rgba(255, 255, 255, 0.22)",
    "--text-primary": "#f1f3f9",
    "--text-secondary": "#c3c9d9",
    "--text-muted": "#929ab0",
    "--accent": accent,
    "--accent-hover": accent,
    "--accent-soft": hexToRgba(accent, 0.20),
    "--accent-line": hexToRgba(accent, 0.52),
    "--accent-on": "#ffffff",
    "--accent-emerald": "#34d399",
    "--accent-emerald-hover": "#4ade80",
    "--accent-emerald-soft": "rgba(52, 211, 153, 0.16)",
    "--accent-emerald-line": "rgba(52, 211, 153, 0.42)",
    "--accent-blue": "#38bdf8",
    "--accent-blue-soft": "rgba(56, 189, 248, 0.16)",
    "--accent-coral": "#fb7185",
    "--accent-coral-soft": "rgba(251, 113, 133, 0.16)",
    "--accent-amber": "#fbbf24",
    "--accent-amber-soft": "rgba(251, 191, 36, 0.16)",
  };
}

export const BUILTIN_THEMES: readonly ThemeDefinition[] = [
  {
    id: "obsidian",
    name: "Obsidian Dark",
    category: "solid",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #161616 0%, #0f0f0f 100%)",
    previewAccent: "#7f6df2",
    vars: {
      "--bg-canvas": "#161616",
      "--bg-canvas-gradient": "none",
      "--bg-nav-gradient": "none",
      "--bg-hero-gradient": "none",
      "--bg-surface": "#0f0f0f",
      "--bg-card": "#171717",
      "--bg-hover": "#1f1f1f",
      "--bg-active": "#262626",
      "--bg-elevated": "#1a1a1a",
      "--bg-input": "#141414",
      "--border-subtle": "#232323",
      "--border-strong": "#333333",
      "--border-input-bottom": "#333333",
      "--text-primary": "#dadada",
      "--text-secondary": "#b3b3b3",
      "--text-muted": "#8f8f8f",
      "--accent": "#7f6df2",
      "--accent-hover": "#8f7ff5",
      "--accent-soft": "rgba(127, 109, 242, 0.16)",
      "--accent-line": "rgba(127, 109, 242, 0.45)",
      "--accent-on": "#ffffff",
      "--accent-emerald": "#44c08a",
      "--accent-emerald-hover": "#5bcc9a",
      "--accent-emerald-soft": "rgba(68, 192, 138, 0.14)",
      "--accent-emerald-line": "rgba(68, 192, 138, 0.4)",
      "--accent-blue": "#53b4f0",
      "--accent-blue-soft": "rgba(83, 180, 240, 0.14)",
      "--accent-coral": "#fb7185",
      "--accent-coral-soft": "rgba(251, 113, 133, 0.14)",
      "--accent-amber": "#e8a94f",
      "--accent-amber-soft": "rgba(232, 169, 79, 0.14)",
    },
  },
  {
    id: "midnight",
    name: "Midnight AMOLED",
    category: "solid",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #000000 0%, #0a0a0f 100%)",
    previewAccent: "#6366f1",
    vars: {
      "--bg-canvas": "#050507",
      "--bg-canvas-gradient": "none",
      "--bg-nav-gradient": "none",
      "--bg-hero-gradient": "none",
      "--bg-surface": "#000000",
      "--bg-card": "#0b0b10",
      "--bg-hover": "#15151f",
      "--bg-active": "#1e1e2c",
      "--bg-elevated": "#101018",
      "--bg-input": "#08080c",
      "--border-subtle": "#191924",
      "--border-strong": "#29293a",
      "--border-input-bottom": "#29293a",
      "--text-primary": "#f4f4f8",
      "--text-secondary": "#b8b8c8",
      "--text-muted": "#7c7c92",
      "--accent": "#6366f1",
      "--accent-hover": "#818cf8",
      "--accent-soft": "rgba(99, 102, 241, 0.18)",
      "--accent-line": "rgba(99, 102, 241, 0.50)",
      "--accent-on": "#ffffff",
      "--accent-emerald": "#34d399",
      "--accent-emerald-hover": "#4ade80",
      "--accent-emerald-soft": "rgba(52, 211, 153, 0.14)",
      "--accent-emerald-line": "rgba(52, 211, 153, 0.4)",
      "--accent-blue": "#38bdf8",
      "--accent-blue-soft": "rgba(56, 189, 248, 0.14)",
      "--accent-coral": "#fb7185",
      "--accent-coral-soft": "rgba(251, 113, 133, 0.14)",
      "--accent-amber": "#fbbf24",
      "--accent-amber-soft": "rgba(251, 191, 36, 0.14)",
    },
  },
  {
    id: "discord_ash",
    name: "Discord Blurple",
    category: "solid",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #2b2d31 0%, #1e1f22 100%)",
    previewAccent: "#5865f2",
    vars: {
      "--bg-canvas": "#2b2d31",
      "--bg-canvas-gradient": "none",
      "--bg-nav-gradient": "none",
      "--bg-hero-gradient": "none",
      "--bg-surface": "#313338",
      "--bg-card": "#232428",
      "--bg-hover": "#383a40",
      "--bg-active": "#404249",
      "--bg-elevated": "#1e1f22",
      "--bg-input": "#1e1f22",
      "--border-subtle": "#3b3d44",
      "--border-strong": "#4e5058",
      "--border-input-bottom": "#4e5058",
      "--text-primary": "#f2f3f5",
      "--text-secondary": "#b5bac1",
      "--text-muted": "#949ba4",
      "--accent": "#5865f2",
      "--accent-hover": "#6d78f7",
      "--accent-soft": "rgba(88, 101, 242, 0.20)",
      "--accent-line": "rgba(88, 101, 242, 0.55)",
      "--accent-on": "#ffffff",
      "--accent-emerald": "#23a55a",
      "--accent-emerald-hover": "#2dc770",
      "--accent-emerald-soft": "rgba(35, 165, 90, 0.18)",
      "--accent-emerald-line": "rgba(35, 165, 90, 0.45)",
      "--accent-blue": "#00a8fc",
      "--accent-blue-soft": "rgba(0, 168, 252, 0.16)",
      "--accent-coral": "#f23f43",
      "--accent-coral-soft": "rgba(242, 63, 67, 0.16)",
      "--accent-amber": "#f0b232",
      "--accent-amber-soft": "rgba(240, 178, 50, 0.16)",
    },
  },
  {
    id: "snow_light",
    name: "Daylight Snow",
    category: "solid",
    isLight: true,
    previewBackground: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)",
    previewAccent: "#4f46e5",
    vars: {
      "--bg-canvas": "#f1f5f9",
      "--bg-canvas-gradient": "none",
      "--bg-nav-gradient": "none",
      "--bg-hero-gradient": "none",
      "--bg-surface": "#f8fafc",
      "--bg-card": "#ffffff",
      "--bg-hover": "#e2e8f0",
      "--bg-active": "#cbd5e1",
      "--bg-elevated": "#ffffff",
      "--bg-input": "#ffffff",
      "--border-subtle": "#e2e8f0",
      "--border-strong": "#cbd5e1",
      "--border-input-bottom": "#94a3b8",
      "--text-primary": "#0f172a",
      "--text-secondary": "#334155",
      "--text-muted": "#64748b",
      "--accent": "#4f46e5",
      "--accent-hover": "#4338ca",
      "--accent-soft": "rgba(79, 70, 229, 0.12)",
      "--accent-line": "rgba(79, 70, 229, 0.40)",
      "--accent-on": "#ffffff",
      "--accent-emerald": "#059669",
      "--accent-emerald-hover": "#047857",
      "--accent-emerald-soft": "rgba(5, 150, 105, 0.12)",
      "--accent-emerald-line": "rgba(5, 150, 105, 0.35)",
      "--accent-blue": "#0284c7",
      "--accent-blue-soft": "rgba(2, 132, 199, 0.12)",
      "--accent-coral": "#e11d48",
      "--accent-coral-soft": "rgba(225, 29, 72, 0.12)",
      "--accent-amber": "#d97706",
      "--accent-amber-soft": "rgba(217, 119, 6, 0.12)",
    },
  },
  {
    id: "sunset_bliss",
    name: "Sunset Bliss",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #211033 0%, #4a1932 52%, #472415 100%)",
    previewAccent: "#ff7b54",
    vars: buildGradientThemeVars("#211033", "#42162d", "#3d2014", 135, "#ff7b54", false),
  },
  {
    id: "cyberpunk_neon",
    name: "Cyberpunk Neon",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #090d24 0%, #2d0f3a 52%, #082b38 100%)",
    previewAccent: "#06b6d4",
    vars: buildGradientThemeVars("#090d24", "#280e35", "#082733", 135, "#06b6d4", false),
  },
  {
    id: "aurora_borealis",
    name: "Aurora Borealis",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #071d18 0%, #0e2e29 52%, #0c2138 100%)",
    previewAccent: "#2dd4bf",
    vars: buildGradientThemeVars("#071d18", "#0c2925", "#0c1f35", 140, "#2dd4bf", false),
  },
  {
    id: "cotton_candy",
    name: "Cotton Candy",
    category: "gradient",
    isLight: true,
    previewBackground: "linear-gradient(135deg, #fce7f3 0%, #ede9fe 52%, #e0f2fe 100%)",
    previewAccent: "#db2777",
    vars: buildGradientThemeVars("#fce7f3", "#ede9fe", "#e0f2fe", 135, "#db2777", true),
  },
  {
    id: "crimson_dusk",
    name: "Crimson Dusk",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #1b090e 0%, #38101c 52%, #18111b 100%)",
    previewAccent: "#f43f5e",
    vars: buildGradientThemeVars("#1b090e", "#330f1a", "#161019", 135, "#f43f5e", false),
  },
  {
    id: "ocean_trench",
    name: "Ocean Trench",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #071124 0%, #0d2547 52%, #092c34 100%)",
    previewAccent: "#38bdf8",
    vars: buildGradientThemeVars("#071124", "#0c2240", "#092830", 135, "#38bdf8", false),
  },
  {
    id: "retro_synthwave",
    name: "Retro Synthwave",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #16082e 0%, #33104f 52%, #11153a 100%)",
    previewAccent: "#d946ef",
    vars: buildGradientThemeVars("#16082e", "#2e0e47", "#101436", 135, "#d946ef", false),
  },
  {
    id: "mintberry",
    name: "Mintberry",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #0c221e 0%, #1c1930 55%, #2b1329 100%)",
    previewAccent: "#10b981",
    vars: buildGradientThemeVars("#0c221e", "#1a182c", "#281226", 135, "#10b981", false),
  },
  {
    id: "solar_flare",
    name: "Solar Flare",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #1f140b 0%, #36210e 52%, #1c1512 100%)",
    previewAccent: "#f59e0b",
    vars: buildGradientThemeVars("#1f140b", "#321e0d", "#1a1411", 135, "#f59e0b", false),
  },
  {
    id: "sakura_bloom",
    name: "Sakura Night",
    category: "gradient",
    isLight: false,
    previewBackground: "linear-gradient(135deg, #21121e 0%, #381a2f 52%, #191528 100%)",
    previewAccent: "#ec4899",
    vars: buildGradientThemeVars("#21121e", "#34182b", "#181426", 135, "#ec4899", false),
  },
];

function normalizeToHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const rgbaMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbaMatch) {
    const toHex = (n: string) => Math.max(0, Math.min(255, Number.parseInt(n, 10) || 0)).toString(16).padStart(2, "0");
    return `#${toHex(rgbaMatch[1])}${toHex(rgbaMatch[2])}${toHex(rgbaMatch[3])}`;
  }
  return fallback;
}

export interface ThemeAndLayoutContextValue {
  themeId: string;
  themes: readonly ThemeDefinition[];
  customGradient: CustomGradientConfig;
  customColors: CustomColorOverrides;
  resolvedColors: Record<CustomColorKey, string>;
  layout: LayoutMode;
  setThemeId: (id: string) => void;
  setCustomGradient: (next: CustomGradientConfig) => void;
  setCustomColor: (key: CustomColorKey, hex: string | null) => void;
  resetCustomColors: () => void;
  setLayout: (next: LayoutMode) => void;
}

function loadInitialThemeId(): string {
  try {
    return window.localStorage.getItem(STORAGE_THEME_KEY) || "obsidian";
  } catch {
    return "obsidian";
  }
}

function loadInitialCustomGradient(): CustomGradientConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_CUSTOM_THEME_KEY);
    if (!raw) return DEFAULT_CUSTOM_GRADIENT;
    const parsed = JSON.parse(raw) as Partial<CustomGradientConfig>;
    return {
      color1: parsed.color1 || DEFAULT_CUSTOM_GRADIENT.color1,
      color2: parsed.color2 || DEFAULT_CUSTOM_GRADIENT.color2,
      color3: parsed.color3 || DEFAULT_CUSTOM_GRADIENT.color3,
      angle: typeof parsed.angle === "number" ? parsed.angle : DEFAULT_CUSTOM_GRADIENT.angle,
      accent: parsed.accent || DEFAULT_CUSTOM_GRADIENT.accent,
      isLight: Boolean(parsed.isLight),
    };
  } catch {
    return DEFAULT_CUSTOM_GRADIENT;
  }
}

function loadInitialCustomColors(): CustomColorOverrides {
  try {
    const raw = window.localStorage.getItem(STORAGE_CUSTOM_COLORS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: CustomColorOverrides = {};
    const allowedKeys: CustomColorKey[] = [
      "canvasBg",
      "surfaceBg",
      "cardBg",
      "dividerColor",
      "textPrimary",
      "textMuted",
      "accent",
      "salaryColor",
      "paidColor",
      "openColor",
      "freeColor",
      "subsAccent",
      "expensesAccent",
    ];
    for (const key of allowedKeys) {
      const val = parsed[key];
      if (typeof val === "string" && /^#[0-9a-fA-F]{3,6}$/.test(val.trim())) {
        clean[key] = normalizeToHex(val, "#ffffff");
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function loadInitialLayout(): LayoutMode {
  try {
    const raw = window.localStorage.getItem(STORAGE_LAYOUT_KEY);
    if (raw === "microsoft" || raw === "simple") {
      return raw;
    }
  } catch {
    // ignore
  }
  return "simple";
}

const DEFAULT_RESOLVED_COLORS: Record<CustomColorKey, string> = {
  canvasBg: "#161616",
  surfaceBg: "#0f0f0f",
  cardBg: "#171717",
  dividerColor: "#333333",
  textPrimary: "#dadada",
  textMuted: "#8f8f8f",
  accent: "#7f6df2",
  salaryColor: "#44c08a",
  paidColor: "#44c08a",
  openColor: "#e8a94f",
  freeColor: "#53b4f0",
  subsAccent: "#7f6df2",
  expensesAccent: "#dadada",
};

const ThemeContext = createContext<ThemeAndLayoutContextValue>({
  themeId: "obsidian",
  themes: BUILTIN_THEMES,
  customGradient: DEFAULT_CUSTOM_GRADIENT,
  customColors: {},
  resolvedColors: DEFAULT_RESOLVED_COLORS,
  layout: "simple",
  setThemeId: () => {},
  setCustomGradient: () => {},
  setCustomColor: () => {},
  resetCustomColors: () => {},
  setLayout: () => {},
});

export const ThemeAndLayoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeId, setThemeIdState] = useState<string>(loadInitialThemeId);
  const [customGradient, setCustomGradientState] =
    useState<CustomGradientConfig>(loadInitialCustomGradient);
  const [customColors, setCustomColorsState] =
    useState<CustomColorOverrides>(loadInitialCustomColors);
  const [layout, setLayoutState] = useState<LayoutMode>(loadInitialLayout);

  const customThemeDef = useMemo<ThemeDefinition>(() => {
    const { color1, color2, color3, angle, accent, isLight } = customGradient;
    return {
      id: "custom",
      name: "Custom Gradient",
      category: "custom",
      isLight,
      previewBackground: `linear-gradient(${angle}deg, ${color1} 0%, ${color2} 52%, ${color3} 100%)`,
      previewAccent: accent,
      vars: buildGradientThemeVars(color1, color2, color3, angle, accent, isLight),
    };
  }, [customGradient]);

  const allThemes = useMemo<readonly ThemeDefinition[]>(
    () => [...BUILTIN_THEMES, customThemeDef],
    [customThemeDef]
  );

  const activeTheme = useMemo(
    () => allThemes.find((t) => t.id === themeId) ?? BUILTIN_THEMES[0],
    [allThemes, themeId]
  );

  const resolvedColors = useMemo<Record<CustomColorKey, string>>(() => {
    const v = activeTheme.vars;
    const isLight = activeTheme.isLight;
    return {
      canvasBg: customColors.canvasBg ?? normalizeToHex(v["--bg-canvas"], isLight ? "#f1f5f9" : "#161616"),
      surfaceBg: customColors.surfaceBg ?? normalizeToHex(v["--bg-surface"], isLight ? "#f8fafc" : "#0f0f0f"),
      cardBg: customColors.cardBg ?? normalizeToHex(v["--bg-card"], isLight ? "#ffffff" : "#171717"),
      dividerColor: customColors.dividerColor ?? normalizeToHex(v["--border-strong"], isLight ? "#cbd5e1" : "#333333"),
      textPrimary: customColors.textPrimary ?? normalizeToHex(v["--text-primary"], isLight ? "#0f172a" : "#dadada"),
      textMuted: customColors.textMuted ?? normalizeToHex(v["--text-muted"], isLight ? "#64748b" : "#8f8f8f"),
      accent: customColors.accent ?? normalizeToHex(v["--accent"], "#7f6df2"),
      salaryColor: customColors.salaryColor ?? normalizeToHex(v["--accent-emerald"], "#44c08a"),
      paidColor: customColors.paidColor ?? normalizeToHex(v["--accent-emerald"], "#44c08a"),
      openColor: customColors.openColor ?? normalizeToHex(v["--accent-amber"], "#e8a94f"),
      freeColor: customColors.freeColor ?? normalizeToHex(v["--accent-blue"], "#53b4f0"),
      subsAccent: customColors.subsAccent ?? normalizeToHex(v["--accent"], "#7f6df2"),
      expensesAccent: customColors.expensesAccent ?? normalizeToHex(v["--text-primary"], isLight ? "#0f172a" : "#dadada"),
    };
  }, [activeTheme, customColors]);

  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(activeTheme.vars)) {
      root.style.setProperty(k, v);
    }

    // Apply Simple 1-window semantic CSS variables
    root.style.setProperty("--simple-divider-color", resolvedColors.dividerColor);
    root.style.setProperty("--simple-salary-color", resolvedColors.salaryColor);
    root.style.setProperty("--simple-paid-color", resolvedColors.paidColor);
    root.style.setProperty("--simple-open-color", resolvedColors.openColor);
    root.style.setProperty("--simple-free-color", resolvedColors.freeColor);
    root.style.setProperty("--simple-subs-accent", resolvedColors.subsAccent);
    root.style.setProperty("--simple-expenses-accent", resolvedColors.expensesAccent);

    // Apply user-customized global overrides on top of the active theme
    if (customColors.canvasBg) {
      root.style.setProperty("--bg-canvas", customColors.canvasBg);
      root.style.setProperty("--bg-canvas-gradient", "none");
    }
    if (customColors.surfaceBg) {
      root.style.setProperty("--bg-surface", customColors.surfaceBg);
      root.style.setProperty("--bg-nav-gradient", "none");
    }
    if (customColors.cardBg) {
      root.style.setProperty("--bg-card", customColors.cardBg);
      root.style.setProperty("--bg-hero-gradient", "none");
    }
    if (customColors.dividerColor) {
      root.style.setProperty("--border-strong", customColors.dividerColor);
      root.style.setProperty("--border-subtle", hexToRgba(customColors.dividerColor, 0.72));
    }
    if (customColors.textPrimary) {
      root.style.setProperty("--text-primary", customColors.textPrimary);
    }
    if (customColors.textMuted) {
      root.style.setProperty("--text-muted", customColors.textMuted);
      root.style.setProperty("--text-secondary", hexToRgba(customColors.textMuted, 0.92));
    }
    if (customColors.accent) {
      root.style.setProperty("--accent", customColors.accent);
      root.style.setProperty("--accent-hover", customColors.accent);
      root.style.setProperty("--accent-soft", hexToRgba(customColors.accent, 0.18));
      root.style.setProperty("--accent-line", hexToRgba(customColors.accent, 0.48));
    }
    if (customColors.paidColor) {
      root.style.setProperty("--accent-emerald", customColors.paidColor);
      root.style.setProperty("--accent-emerald-soft", hexToRgba(customColors.paidColor, 0.16));
      root.style.setProperty("--accent-emerald-line", hexToRgba(customColors.paidColor, 0.42));
    }
    if (customColors.openColor) {
      root.style.setProperty("--accent-amber", customColors.openColor);
      root.style.setProperty("--accent-amber-soft", hexToRgba(customColors.openColor, 0.16));
    }
    if (customColors.freeColor) {
      root.style.setProperty("--accent-blue", customColors.freeColor);
      root.style.setProperty("--accent-blue-soft", hexToRgba(customColors.freeColor, 0.16));
    }

    root.dataset.theme = activeTheme.id;
    root.dataset.themeMode = activeTheme.isLight ? "light" : "dark";
    if ("__TAURI_INTERNALS__" in window) {
      void commands.setWindowDarkFrame(!activeTheme.isLight).catch(() => {});
    }
  }, [activeTheme, customColors, resolvedColors]);

  useEffect(() => {
    document.documentElement.dataset.layout = layout;
  }, [layout]);

  useEffect(() => {
    const onReset = () => {
      setThemeIdState("obsidian");
      setCustomGradientState(DEFAULT_CUSTOM_GRADIENT);
      setCustomColorsState({});
      setLayoutState("simple");
    };
    window.addEventListener("fit://local-storage-reset", onReset);
    return () => window.removeEventListener("fit://local-storage-reset", onReset);
  }, []);

  const setThemeId = useCallback((id: string) => {
    setThemeIdState(id);
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, id);
    } catch {
      // ignore
    }
  }, []);

  const setCustomGradient = useCallback((next: CustomGradientConfig) => {
    setCustomGradientState(next);
    setThemeIdState("custom");
    try {
      window.localStorage.setItem(STORAGE_CUSTOM_THEME_KEY, JSON.stringify(next));
      window.localStorage.setItem(STORAGE_THEME_KEY, "custom");
    } catch {
      // ignore
    }
  }, []);

  const setCustomColor = useCallback((key: CustomColorKey, hex: string | null) => {
    setCustomColorsState((prev) => {
      const next: CustomColorOverrides = { ...prev };
      if (!hex) {
        delete next[key];
      } else {
        next[key] = normalizeToHex(hex, "#ffffff");
      }
      try {
        window.localStorage.setItem(STORAGE_CUSTOM_COLORS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const resetCustomColors = useCallback(() => {
    setCustomColorsState({});
    try {
      window.localStorage.removeItem(STORAGE_CUSTOM_COLORS_KEY);
    } catch {
      // ignore
    }
  }, []);

  const setLayout = useCallback((next: LayoutMode) => {
    setLayoutState(next);
    try {
      window.localStorage.setItem(STORAGE_LAYOUT_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<ThemeAndLayoutContextValue>(
    () => ({
      themeId,
      themes: allThemes,
      customGradient,
      customColors,
      resolvedColors,
      layout,
      setThemeId,
      setCustomGradient,
      setCustomColor,
      resetCustomColors,
      setLayout,
    }),
    [
      themeId,
      allThemes,
      customGradient,
      customColors,
      resolvedColors,
      layout,
      setThemeId,
      setCustomGradient,
      setCustomColor,
      resetCustomColors,
      setLayout,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useThemeAndLayout(): ThemeAndLayoutContextValue {
  return useContext(ThemeContext);
}
