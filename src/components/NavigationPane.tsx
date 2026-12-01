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
import { sanitizeDashFree, sanitizeLiveTextInput, blockMinusKeyDown } from "../api/client";
import { useI18n } from "../i18n";
import { ContextMenuEntry, useContextMenu } from "./ContextMenu";
import { LandmarkIcon, OverviewIcon, RenameIcon, RepeatIcon, TrashIcon, VaultIcon } from "./Icons";

export type AppPage = "overview" | "subscriptions" | "debts" | "settings";

export interface NavCategoryItem {
  id: string;
  title: string;
  color: string;
  subtotalFormatted: string;
}

interface NavigationPaneProps {
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  openItemCount: number;
  activeSubscriptionCount: number;
  debtCount: number;
  debtModuleEnabled: boolean;
  categories: NavCategoryItem[];
  activeCategoryId: string;
  onSelectCategory: (id: string) => void;
  onRenameCategory?: (categoryId: string, nextTitle: string) => Promise<void>;
  onDeleteCategory?: (categoryId: string) => Promise<void>;
  autoLockMinutes: number;
}

interface NavItemProps {
  label: string;
  icon: React.ReactNode;
  selected: boolean;
  badge?: string;
  onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ label, icon, selected, badge, onClick }) => (
  <button
    type="button"
    className={`nav-item ${selected ? "selected" : ""}`}
    aria-current={selected ? "page" : undefined}
    onClick={onClick}
  >
    <span className="nav-item-icon">{icon}</span>
    <span className="nav-item-label">{label}</span>
    {badge && <span className="nav-item-badge tabular-nums">{badge}</span>}
  </button>
);

export const NavigationPane: React.FC<NavigationPaneProps> = ({
  page,
  onNavigate,
  openItemCount,
  activeSubscriptionCount,
  debtCount,
  debtModuleEnabled,
  categories,
  activeCategoryId,
  onSelectCategory,
  onRenameCategory,
  onDeleteCategory,
  autoLockMinutes,
}) => {
  const { t } = useI18n();
  const ctx = useContextMenu();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const commitRename = async (cat: NavCategoryItem) => {
    const cleaned = sanitizeDashFree(renameDraft);
    setRenamingId(null);
    if (!cleaned || cleaned === cat.title || !onRenameCategory) return;
    await onRenameCategory(cat.id, cleaned).catch(() => {});
  };

  const openCategoryMenu = (e: React.MouseEvent, cat: NavCategoryItem) => {
    if (!onRenameCategory && !onDeleteCategory) return;
    const entries: ContextMenuEntry[] = [{ id: "hdr", header: cat.title }];
    if (onRenameCategory) {
      entries.push({
        id: "rename",
        label: t.contextRename,
        icon: <RenameIcon size={13} />,
        onSelect: () => {
          setRenameDraft(cat.title);
          setRenamingId(cat.id);
        },
      });
    }
    if (onDeleteCategory) {
      if (entries.length > 1) entries.push({ id: "sep", separator: true });
      entries.push({
        id: "delete",
        label: t.deleteItem,
        icon: <TrashIcon size={13} />,
        danger: true,
        onSelect: () => onDeleteCategory(cat.id),
      });
    }
    ctx.openAt(e, entries);
  };

  return (
    <nav className="nav-pane" aria-label={t.navAriaLabel}>
      {ctx.menu}
      <div className="nav-section-group">
        <NavItem
          label={t.navOverview}
          icon={<OverviewIcon size={17} />}
          selected={page === "overview"}
          badge={openItemCount > 0 ? String(openItemCount) : undefined}
          onClick={() => onNavigate("overview")}
        />
        <NavItem
          label={t.navSubscriptions}
          icon={<RepeatIcon size={17} />}
          selected={page === "subscriptions"}
          badge={activeSubscriptionCount > 0 ? String(activeSubscriptionCount) : undefined}
          onClick={() => onNavigate("subscriptions")}
        />
        <NavItem
          label={t.navDebts}
          icon={<LandmarkIcon size={17} />}
          selected={page === "debts"}
          badge={debtModuleEnabled && debtCount > 0 ? String(debtCount) : undefined}
          onClick={() => onNavigate("debts")}
        />
      </div>

      {categories.length > 0 && (
        <div className="nav-categories-wrap">
          <div className="nav-separator" />
          <div className="nav-section-caption">{t.navCategories}</div>
          <div className="nav-categories-list">
            {categories.map((cat) => {
              const selected = page === "overview" && activeCategoryId === cat.id;
              if (renamingId === cat.id) {
                return (
                  <div key={cat.id} className="nav-item nav-item-compact" style={{ padding: "3px 6px" }}>
                    <span className="nav-item-icon">
                      <span className="nav-category-dot" style={{ background: cat.color }} />
                    </span>
                    <input
                      type="text"
                      className="input input-sm"
                      style={{ flex: 1, height: 24, fontSize: 12 }}
                      value={renameDraft}
                      autoFocus
                      onKeyDown={(e) => {
                        blockMinusKeyDown(e);
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void commitRename(cat);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setRenamingId(null);
                        }
                      }}
                      onChange={(e) => setRenameDraft(sanitizeLiveTextInput(e.target.value))}
                      onBlur={() => void commitRename(cat)}
                    />
                  </div>
                );
              }
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`nav-item nav-item-compact ${selected ? "selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onSelectCategory(cat.id)}
                  onContextMenu={(e) => openCategoryMenu(e, cat)}
                  title={onRenameCategory || onDeleteCategory ? t.contextMenuHint : undefined}
                >
                  <span className="nav-item-icon">
                    <span className="nav-category-dot" style={{ background: cat.color }} />
                  </span>
                  <span className="nav-item-label">{cat.title}</span>
                  <span className="nav-item-badge tabular-nums">{cat.subtotalFormatted}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="nav-spacer" />

      <button
        type="button"
        className={`nav-profile-card nav-profile-btn ${page === "settings" ? "selected" : ""}`}
        onClick={() => onNavigate("settings")}
        aria-current={page === "settings" ? "page" : undefined}
      >
        <div className="nav-profile-avatar" aria-hidden="true">
          <VaultIcon size={16} />
        </div>
        <div className="nav-profile-text">
          <span className="nav-profile-name">{t.navProfileName}</span>
          <span className="nav-profile-sub">
            {autoLockMinutes > 0
              ? `${t.navAutoLockPrefix} ${autoLockMinutes} ${t.minutesShort}`
              : t.navAutoLockOff}
          </span>
        </div>
        <span className="nav-profile-gear" aria-hidden="true">
          <SettingsGlyph />
        </span>
      </button>
    </nav>
  );
};

const SettingsGlyph: React.FC = () => (
  <svg width={17} height={17} viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
