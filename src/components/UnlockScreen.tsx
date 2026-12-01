// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

import React, { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { commands, VaultBootstrapState } from "../bindings";
import {
  blockMinusKeyDown,
  formatLabelWithCurrency,
  sanitizeCurrencyInput,
} from "../api/client";
import { LanguagePicker, useI18n } from "../i18n";
import { CurrencyPicker } from "./CurrencyPicker";
import { DLLusionWordmark, EyeIcon, EyeOffIcon, FiTLogoIcon, TrashIcon } from "./Icons";

export interface OnboardingPayload {
  pin: string;
  secondaryPin: string | null;
  salaryRaw: string;
  paydayDay: number;
  currencyCode: string;
  addSampleData: boolean;
}

interface UnlockScreenProps {
  bootstrapState: VaultBootstrapState;
  onInitialize: (payload: OnboardingPayload) => Promise<void>;
  onUnlock: (pin: string) => Promise<void>;
  onRestoreBackup: (backupPath: string, backupPassword: string, newPin: string) => Promise<void>;
  onWithNativeDialogPaused: <T>(fn: () => Promise<T>) => Promise<T>;
  onOpenDeleteLocalFilesModal?: () => void;
}

const MAX_DOT_INDICATORS = 12;

export const UnlockScreen: React.FC<UnlockScreenProps> = ({
  bootstrapState,
  onInitialize,
  onUnlock,
  onRestoreBackup,
  onWithNativeDialogPaused,
  onOpenDeleteLocalFilesModal,
}) => {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [addSampleData, setAddSampleData] = useState(false);
  const [restoreMode, setRestoreMode] = useState(false);
  const [backupPath, setBackupPath] = useState<string | null>(null);
  const [backupRequiresPassword, setBackupRequiresPassword] = useState(true);
  const [backupPassword, setBackupPassword] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [secondaryPin, setSecondaryPin] = useState("");
  const [confirmSecondaryPin, setConfirmSecondaryPin] = useState("");
  const [salaryRaw, setSalaryRaw] = useState("");
  const [unknownIncome, setUnknownIncome] = useState(false);
  const [paydayDay, setPaydayDay] = useState("1");
  const [currencyCode, setCurrencyCode] = useState("EUR");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  const runWithFade = async (action: () => Promise<void>) => {
    setFadingOut(true);
    try {
      await Promise.all([
        action(),
        new Promise<void>((resolve) => {
          fadeTimerRef.current = window.setTimeout(resolve, 120);
        }),
      ]);
    } catch (err) {
      setFadingOut(false);
      throw err;
    }
  };

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pin.trim().length < 4) {
      setError("Choose a PIN with at least 4 characters.");
      return;
    }
    if (pin !== confirmPin) {
      setError("PIN entries do not match.");
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (secondaryPin.trim().length > 0) {
      if (secondaryPin.trim().length < 4) {
        setError("Secondary Profile PIN must have at least 4 characters.");
        return;
      }
      if (secondaryPin !== confirmSecondaryPin) {
        setError("Secondary Profile PIN entries do not match.");
        return;
      }
      if (secondaryPin.trim() === pin.trim()) {
        setError("Secondary Profile PIN must differ from your Primary Vault PIN.");
        return;
      }
    }
    setStep(3);
  };

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPayday = Number.parseInt(paydayDay, 10);
    if (!Number.isFinite(parsedPayday) || parsedPayday < 1 || parsedPayday > 31) {
      setError("Payday must be a day between 1 and 31.");
      return;
    }
    const effectiveSalary = unknownIncome || !salaryRaw.trim() ? "0,00" : salaryRaw.trim();
    setBusy(true);
    try {
      await runWithFade(() =>
        onInitialize({
          pin,
          secondaryPin: secondaryPin.trim() ? secondaryPin.trim() : null,
          salaryRaw: effectiveSalary,
          paydayDay: parsedPayday,
          currencyCode: currencyCode.trim().toUpperCase() || "EUR",
          addSampleData,
        })
      );
      setPin("");
      setConfirmPin("");
      setSecondaryPin("");
      setConfirmSecondaryPin("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to initialize local vault.");
    } finally {
      setBusy(false);
    }
  };

  const handleDailyUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!pin.trim()) {
      setError("Enter your PIN to continue.");
      return;
    }
    setBusy(true);
    try {
      await runWithFade(() => onUnlock(pin));
      setPin("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The entered PIN is incorrect.");
    } finally {
      setBusy(false);
    }
  };

  const handlePickBackup = async () => {
    setError(null);
    try {
      const selected = await onWithNativeDialogPaused(() =>
        open({
          multiple: false,
          directory: false,
          title: "Select FiT backup",
          filters: [{ name: "FiT backup", extensions: ["fitbackup"] }],
        })
      );
      if (typeof selected === "string" && selected.trim()) {
        setBackupPath(selected);
        try {
          const info = await commands.inspectBackupFile(selected);
          setBackupRequiresPassword(info.requires_password);
          if (!info.requires_password) {
            setBackupPassword("");
          }
        } catch {
          setBackupRequiresPassword(true);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open file dialog.");
    }
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!backupPath) {
      setError("Select a .fitbackup file first.");
      return;
    }
    if (backupRequiresPassword && !backupPassword) {
      setError("Enter the backup password.");
      return;
    }
    if (pin.trim().length < 4) {
      setError("Choose a PIN with at least 4 characters for the restored vault.");
      return;
    }
    if (pin !== confirmPin) {
      setError("PIN entries do not match.");
      return;
    }
    setBusy(true);
    try {
      await runWithFade(() => onRestoreBackup(backupPath, backupPassword, pin));
      setPin("");
      setConfirmPin("");
      setBackupPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to restore the backup.");
    } finally {
      setBusy(false);
    }
  };

  const renderPinDots = (length: number) => {
    const filled = Math.min(length, MAX_DOT_INDICATORS);
    const total = Math.max(6, filled);
    return (
      <div className="pin-dots" aria-hidden="true">
        {Array.from({ length: total }).map((_, idx) => (
          <span key={idx} className={`pin-dot ${idx < filled ? "filled" : ""}`} />
        ))}
      </div>
    );
  };

  const renderPinInput = (opts: {
    id: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    autoFocus?: boolean;
  }) => (
    <div className="pin-input-wrap">
      <input
        id={opts.id}
        type={showPin ? "text" : "password"}
        className="input tabular-nums pin-input-field"
        value={opts.value}
        onChange={(e) => opts.onChange(e.target.value)}
        placeholder={opts.placeholder}
        autoFocus={opts.autoFocus}
        autoComplete="off"
      />
      <button
        type="button"
        className="pin-eye-btn"
        onClick={() => setShowPin((v) => !v)}
        title={showPin ? t.hidePin : t.showPin}
        aria-label={showPin ? t.hidePin : t.showPin}
      >
        {showPin ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
      </button>
    </div>
  );

  return (
    <div className={`unlock-stage ${fadingOut ? "fading-out" : ""}`}>
      <div className="unlock-card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            marginBottom: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FiTLogoIcon size={28} />
            <div>
              <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
                {bootstrapState.initialized ? t.unlockTitle : t.setupTitle}
              </h1>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{t.setupSubtitle}</div>
            </div>
          </div>
          <LanguagePicker align="right" />
        </div>

        {!bootstrapState.initialized && !restoreMode && (
          <div className="onboarding-stepper" aria-label="Onboarding progress">
            {[
              { n: 1 as const, label: t.setupStep1Title },
              { n: 2 as const, label: t.setupStep2Title },
              { n: 3 as const, label: t.setupStep3Title },
            ].map((s) => (
              <div
                key={s.n}
                className={`onboarding-step-item ${step === s.n ? "current" : ""} ${
                  step > s.n ? "done" : ""
                }`}
              >
                <span className="onboarding-step-bar" />
                <span className="onboarding-step-label">{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="error-banner" style={{ marginTop: 10 }}>
            {error}
          </div>
        )}

        {restoreMode ? (
          <form
            onSubmit={handleRestore}
            style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}
          >
            <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
              Restore a .fitbackup file on this PC and choose a new Vault PIN.
            </p>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button type="button" className="btn btn-sm" onClick={handlePickBackup}>
                Select backup file
              </button>
              <span
                className="selectable-text"
                style={{
                  fontSize: 11.5,
                  color: "var(--text-muted)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={backupPath ?? ""}
              >
                {backupPath ?? "No file selected"}
              </span>
            </div>

            {backupRequiresPassword ? (
              <div>
                <label className="field-label" htmlFor="restore-password">
                  Backup password
                </label>
                <input
                  id="restore-password"
                  type="password"
                  className="input"
                  value={backupPassword}
                  onChange={(e) => setBackupPassword(e.target.value)}
                  autoComplete="off"
                />
              </div>
            ) : (
              <div className="status-badge emerald" style={{ alignSelf: "flex-start" }}>
                Quick Backup detected · Bound to your Windows account (no backup password needed)
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div>
                <label className="field-label" htmlFor="restore-pin">
                  New vault PIN
                </label>
                <input
                  id="restore-pin"
                  type="password"
                  className="input tabular-nums"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="restore-pin-confirm">
                  {t.confirmPinLabel}
                </label>
                <input
                  id="restore-pin-confirm"
                  type="password"
                  className="input tabular-nums"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setError(null);
                  setRestoreMode(false);
                }}
              >
                {t.backStep}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy}
                style={{ height: 34 }}
              >
                {busy ? "Restoring…" : t.restoreFromBackupButton}
              </button>
            </div>
          </form>
        ) : bootstrapState.initialized ? (
          <form
            onSubmit={handleDailyUnlock}
            style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 16 }}
          >
            <div>
              <label className="field-label" htmlFor="vault-pin-input">
                {t.pinLabel}
              </label>
              {renderPinInput({
                id: "vault-pin-input",
                value: pin,
                onChange: setPin,
                placeholder: t.pinPlaceholder,
                autoFocus: true,
              })}
              {renderPinDots(pin.length)}
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={busy}
            >
              {busy ? "…" : t.unlockButton}
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{ flex: 1 }}
                onClick={() => {
                  setError(null);
                  setPin("");
                  setRestoreMode(true);
                }}
              >
                {t.restoreFromBackupButton}
              </button>
              {onOpenDeleteLocalFilesModal && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={onOpenDeleteLocalFilesModal}
                  title={t.deleteLocalFilesButton}
                >
                  <TrashIcon size={12} />
                  <span>{t.deleteLocalFilesButton}</span>
                </button>
              )}
            </div>
          </form>
        ) : step === 1 ? (
          <form
            onSubmit={handleNextFromStep1}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div>
              <label className="field-label" htmlFor="vault-pin-input">
                {t.pinLabel}
              </label>
              {renderPinInput({
                id: "vault-pin-input",
                value: pin,
                onChange: setPin,
                placeholder: t.pinPlaceholder,
                autoFocus: true,
              })}
              {renderPinDots(pin.length)}
            </div>

            <div>
              <label className="field-label" htmlFor="vault-confirm-pin">
                {t.confirmPinLabel}
              </label>
              {renderPinInput({
                id: "vault-confirm-pin",
                value: confirmPin,
                onChange: setConfirmPin,
                placeholder: t.confirmPinPlaceholder,
              })}
            </div>

            <button type="submit" className="btn btn-primary btn-lg" style={{ marginTop: 4 }}>
              {t.continueStep}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setError(null);
                setPin("");
                setConfirmPin("");
                setRestoreMode(true);
              }}
            >
              {t.restoreInsteadButton}
            </button>
          </form>
        ) : step === 2 ? (
          <form
            onSubmit={handleNextFromStep2}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
              {t.setupStep2Help}
            </p>
            <div>
              <label className="field-label" htmlFor="vault-secondary-input">
                {t.optionalSecondaryPinLabel}
              </label>
              {renderPinInput({
                id: "vault-secondary-input",
                value: secondaryPin,
                onChange: setSecondaryPin,
                placeholder: t.skipStep,
                autoFocus: true,
              })}
              {renderPinDots(secondaryPin.length)}
            </div>
            <div>
              <label className="field-label" htmlFor="vault-secondary-confirm">
                {t.confirmSecondaryPinLabel}
              </label>
              {renderPinInput({
                id: "vault-secondary-confirm",
                value: confirmSecondaryPin,
                onChange: setConfirmSecondaryPin,
                placeholder: t.confirmPinPlaceholder,
              })}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
              >
                {t.backStep}
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSecondaryPin("");
                    setConfirmSecondaryPin("");
                    setError(null);
                    setStep(3);
                  }}
                >
                  {t.skipStep}
                </button>
                <button type="submit" className="btn btn-primary">
                  {t.continueStep}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleCreateVault}
            style={{ display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 98px 118px", gap: 10 }}>
              <div>
                <label className="field-label" htmlFor="vault-salary-input">
                  {formatLabelWithCurrency(t.monthlySalaryLabel, currencyCode)}
                </label>
                <input
                  id="vault-salary-input"
                  type="text"
                  className="input tabular-nums"
                  value={unknownIncome ? "" : salaryRaw}
                  disabled={unknownIncome}
                  onKeyDown={blockMinusKeyDown}
                  onChange={(e) => setSalaryRaw(sanitizeCurrencyInput(e.target.value))}
                  placeholder={t.salaryPlaceholder}
                  autoFocus
                />
              </div>
              <div>
                <label className="field-label" htmlFor="vault-payday-input">
                  {t.paydayLabel}
                </label>
                <input
                  id="vault-payday-input"
                  type="number"
                  min={1}
                  max={31}
                  className="input tabular-nums"
                  value={paydayDay}
                  onKeyDown={blockMinusKeyDown}
                  onChange={(e) => setPaydayDay(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="vault-currency-input">
                  {t.currencyLabel}
                </label>
                <CurrencyPicker
                  id="vault-currency-input"
                  value={currencyCode}
                  onChange={setCurrencyCode}
                  align="right"
                />
              </div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={unknownIncome}
                onChange={(e) => {
                  setUnknownIncome(e.target.checked);
                  if (e.target.checked) setSalaryRaw("");
                }}
              />
              <span>{t.salaryUnknownCheckbox}</span>
            </label>

            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              {t.salaryNonRetroactiveHint}
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={addSampleData}
                onChange={(e) => setAddSampleData(e.target.checked)}
              />
              <span>{t.addSampleDataCheckbox}</span>
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
              >
                {t.backStep}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy}
                style={{ height: 34 }}
              >
                {t.createVaultButton}
              </button>
            </div>
          </form>
        )}

        <div className="unlock-studio-credit">
          <span>Studio</span>
          <DLLusionWordmark />
          <span aria-hidden="true">·</span>
          <span>.keng</span>
        </div>
      </div>
    </div>
  );
};
