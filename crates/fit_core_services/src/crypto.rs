// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

use std::fs;
use std::path::Path;

use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};
use chrono::NaiveDate;
use fit_domain::entities::{
    BillingCadence, CategoryScope, OneTimeExpense, PaymentStatus, SalarySchedule, Subscription,
};
use fit_domain::error::DomainError;
use fit_domain::lexorank::LexoRank;
use fit_domain::money::format_date_csv;
use fit_domain::payday::{BillingCycle, PaydayAnchor};
use fit_storage::{
    CategoryRepository, EncryptedDatabase, ExpenseRepository, LedgerRepository,
    SubscriptionRepository,
};
use rand::rngs::OsRng;
use rand::RngCore;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use zeroize::{Zeroize, Zeroizing};

pub const MANIFEST_FILE_NAME: &str = "vault_manifest.json";
pub const PRIMARY_DB_FILE_NAME: &str = "vault.db";
pub const SECONDARY_DB_FILE_NAME: &str = "vault_ext.db";
pub const MANIFEST_MIRROR_FILE_NAME: &str = "vault_manifest.mirror.json";

const MANIFEST_VERSION: u32 = 1;
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;
pub const DEK_LEN: usize = 32;
/// Minimum length of a backup password. Backups are protected by Argon2id only (no DPAPI),
/// so they must withstand offline guessing.
pub const MIN_BACKUP_PASSWORD_LEN: usize = 10;

const ARGON2_M_COST_KIB: u32 = 65_536;
const ARGON2_T_COST: u32 = 3;
const ARGON2_P_COST: u32 = 1;

/// Operating vault mode kept strictly in volatile backend session memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VaultMode {
    Primary,
    Secondary,
}

/// Port implemented by `fit_shell` using Windows DPAPI (`CryptProtectData` / `CryptUnprotectData`).
pub trait DpapiKeyPort: Send + Sync {
    fn protect(&self, data: &[u8]) -> Result<Vec<u8>, DomainError>;
    fn unprotect(&self, data: &[u8]) -> Result<Zeroizing<Vec<u8>>, DomainError>;
}

/// Encrypted key slot in `vault_manifest.json`.
///
/// Primary and secondary slots share identical JSON schema and byte lengths so
/// disk inspection cannot determine whether a secondary profile PIN is configured.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct KeySlot {
    pub salt_b64: String,
    pub nonce_b64: String,
    pub wrapped_dek_b64: String,
}

/// On disk manifest stored at `<vault_dir>/vault_manifest.json`.
///
/// Deliberately omits any plaintext `secondary_configured` flag.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VaultManifest {
    pub version: u32,
    pub primary_slot: KeySlot,
    pub secondary_slot: KeySlot,
}

impl VaultManifest {
    /// Creates a new manifest with a fresh Primary DEK sealed under `primary_pin` + DPAPI
    /// and a cryptographically random `secondary_slot` of identical decoded byte lengths.
    pub fn create_primary(
        primary_pin: &str,
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<(Self, Zeroizing<String>), DomainError> {
        validate_pin_format(primary_pin)?;
        let mut raw_dek = Zeroizing::new([0u8; DEK_LEN]);
        OsRng.fill_bytes(raw_dek.as_mut());

        let (primary_slot, wrapped_byte_len) = seal_key_slot(primary_pin, &raw_dek, dpapi)?;
        let secondary_slot = random_reserved_slot(wrapped_byte_len)?;
        let dek_hex = dek_bytes_to_hex(&raw_dek);

        let manifest = Self {
            version: MANIFEST_VERSION,
            primary_slot,
            secondary_slot,
        };
        Ok((manifest, dek_hex))
    }

    /// Creates a manifest that seals an existing DEK (for example from a restored backup)
    /// under `primary_pin` + DPAPI, with a fresh random `secondary_slot`.
    pub fn create_with_dek(
        primary_pin: &str,
        raw_dek: &[u8; DEK_LEN],
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<Self, DomainError> {
        validate_pin_format(primary_pin)?;
        let (primary_slot, wrapped_byte_len) = seal_key_slot(primary_pin, raw_dek, dpapi)?;
        let secondary_slot = random_reserved_slot(wrapped_byte_len)?;
        Ok(Self {
            version: MANIFEST_VERSION,
            primary_slot,
            secondary_slot,
        })
    }

    /// Returns `true` if a manifest (or its mirror copy) exists in `vault_dir`.
    pub fn exists(vault_dir: &Path) -> bool {
        vault_dir.join(MANIFEST_FILE_NAME).exists()
            || vault_dir.join(MANIFEST_MIRROR_FILE_NAME).exists()
    }

    /// Loads `vault_manifest.json` from `vault_dir`, falling back to the mirror copy when the
    /// main file is missing or unreadable (for example after disk corruption).
    pub fn load(vault_dir: &Path) -> Result<Self, DomainError> {
        let main = vault_dir.join(MANIFEST_FILE_NAME);
        let mirror = vault_dir.join(MANIFEST_MIRROR_FILE_NAME);
        if !main.exists() && !mirror.exists() {
            return Err(DomainError::VaultNotInitialized);
        }
        match Self::load_file(&main) {
            Ok(manifest) => Ok(manifest),
            Err(main_err) => match Self::load_file(&mirror) {
                Ok(manifest) => Ok(manifest),
                Err(_) => Err(main_err),
            },
        }
    }

    fn load_file(path: &Path) -> Result<Self, DomainError> {
        let raw = fs::read_to_string(path)
            .map_err(|e| DomainError::StorageFailure(format!("Cannot read vault manifest: {e}")))?;
        let manifest: Self = serde_json::from_str(&raw).map_err(|e| {
            DomainError::CryptoFailure(format!("Invalid vault manifest format: {e}"))
        })?;
        if manifest.version != MANIFEST_VERSION {
            return Err(DomainError::CryptoFailure(
                "Unsupported vault manifest version.".into(),
            ));
        }
        Ok(manifest)
    }

    /// Atomically persists `vault_manifest.json` inside `vault_dir`.
    ///
    /// The new content is written to a temporary file and flushed to disk (`sync_all`)
    /// before it atomically replaces the old manifest (`MoveFileEx` with replace on Windows),
    /// so a crash at any point leaves either the old or the new manifest, never none.
    /// A mirror copy is refreshed the same way afterwards.
    pub fn save(&self, vault_dir: &Path) -> Result<(), DomainError> {
        fs::create_dir_all(vault_dir).map_err(|e| {
            DomainError::StorageFailure(format!("Cannot create vault directory: {e}"))
        })?;
        let json = serde_json::to_string_pretty(self).map_err(|e| {
            DomainError::CryptoFailure(format!("Cannot serialize vault manifest: {e}"))
        })?;
        write_file_atomically(&vault_dir.join(MANIFEST_FILE_NAME), json.as_bytes())?;
        write_file_atomically(&vault_dir.join(MANIFEST_MIRROR_FILE_NAME), json.as_bytes())?;
        Ok(())
    }

    /// Re seals the Primary DEK under `new_pin` after verifying `old_pin`.
    ///
    /// Rejects a `new_pin` that already opens the Secondary slot, which would otherwise
    /// make the Secondary profile unreachable.
    pub fn change_primary_pin(
        &mut self,
        old_pin: &str,
        new_pin: &str,
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<(), DomainError> {
        validate_pin_format(new_pin)?;
        let dek = try_unseal_slot_raw(&self.primary_slot, old_pin, dpapi, true)?;
        if try_unseal_slot_raw(&self.secondary_slot, new_pin, dpapi, false).is_ok() {
            return Err(DomainError::CryptoFailure(
                "The new PIN must differ from every other PIN of this vault.".into(),
            ));
        }
        let (primary_slot, _) = seal_key_slot(new_pin, &dek, dpapi)?;
        self.primary_slot = primary_slot;
        Ok(())
    }

    /// Attempts to unlock either the Primary slot or the Secondary slot using `pin`.
    pub fn unlock(
        &self,
        pin: &str,
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<(VaultMode, Zeroizing<String>), DomainError> {
        if pin.is_empty() {
            return Err(DomainError::InvalidPin);
        }

        match try_unseal_slot(&self.primary_slot, pin, dpapi, true) {
            Ok(dek_hex) => return Ok((VaultMode::Primary, dek_hex)),
            Err(DomainError::InvalidPin) => {}
            Err(other) => return Err(other),
        }

        match try_unseal_slot(&self.secondary_slot, pin, dpapi, false) {
            Ok(dek_hex) => Ok((VaultMode::Secondary, dek_hex)),
            Err(_) => Err(DomainError::InvalidPin),
        }
    }

    /// Verifies `primary_pin` against `primary_slot` and seals a fresh Secondary DEK into `secondary_slot`.
    pub fn set_secondary_pin(
        &mut self,
        primary_pin: &str,
        secondary_pin: &str,
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<Zeroizing<String>, DomainError> {
        validate_pin_format(secondary_pin)?;
        if primary_pin == secondary_pin {
            return Err(DomainError::CryptoFailure(
                "Secondary Profile PIN must differ from the Primary PIN.".into(),
            ));
        }

        // Verify caller actually knows the Primary PIN.
        let _primary_dek = try_unseal_slot(&self.primary_slot, primary_pin, dpapi, true)?;

        let mut secondary_dek = Zeroizing::new([0u8; DEK_LEN]);
        OsRng.fill_bytes(secondary_dek.as_mut());

        let (secondary_slot, _) = seal_key_slot(secondary_pin, &secondary_dek, dpapi)?;
        self.secondary_slot = secondary_slot;
        Ok(dek_bytes_to_hex(&secondary_dek))
    }

    /// Verifies `primary_pin` against `primary_slot` and replaces `secondary_slot` with indistinguishable random bytes.
    pub fn clear_secondary_pin(
        &mut self,
        primary_pin: &str,
        dpapi: &dyn DpapiKeyPort,
    ) -> Result<(), DomainError> {
        let _primary_dek = try_unseal_slot(&self.primary_slot, primary_pin, dpapi, true)?;
        let primary_wrapped_len = B64
            .decode(&self.primary_slot.wrapped_dek_b64)
            .map_err(|e| DomainError::CryptoFailure(format!("Invalid primary key slot: {e}")))?
            .len();
        self.secondary_slot = random_reserved_slot(primary_wrapped_len)?;
        Ok(())
    }
}

/// Validates minimum PIN policy (`>= 4` non empty characters).
pub fn validate_pin_format(pin: &str) -> Result<(), DomainError> {
    if pin.trim().is_empty() || pin.chars().count() < 4 {
        return Err(DomainError::InvalidPin);
    }
    Ok(())
}

/// Validates the backup password policy (`>= MIN_BACKUP_PASSWORD_LEN` characters).
pub fn validate_backup_password(password: &str) -> Result<(), DomainError> {
    if password.trim().is_empty() || password.chars().count() < MIN_BACKUP_PASSWORD_LEN {
        return Err(DomainError::CryptoFailure(format!(
            "Backup passwords need at least {MIN_BACKUP_PASSWORD_LEN} characters."
        )));
    }
    Ok(())
}

/// Writes `bytes` to `path` crash safely: temporary file, `sync_all`, atomic rename.
pub fn write_file_atomically(path: &Path, bytes: &[u8]) -> Result<(), DomainError> {
    use std::io::Write as _;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "fit_file".to_string());
    let tmp_path = path.with_file_name(format!("{file_name}.tmp"));
    {
        let mut file = fs::File::create(&tmp_path).map_err(|e| {
            DomainError::StorageFailure(format!("Cannot write temporary file: {e}"))
        })?;
        file.write_all(bytes).map_err(|e| {
            DomainError::StorageFailure(format!("Cannot write temporary file: {e}"))
        })?;
        file.sync_all().map_err(|e| {
            DomainError::StorageFailure(format!("Cannot flush temporary file: {e}"))
        })?;
    }
    // `fs::rename` replaces an existing destination atomically on NTFS (MOVEFILE_REPLACE_EXISTING).
    fs::rename(&tmp_path, path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        DomainError::StorageFailure(format!("Cannot finalize file: {e}"))
    })?;
    Ok(())
}

/// Converts a 64 character hex DEK back into raw bytes.
pub fn dek_hex_to_bytes(hex: &str) -> Result<Zeroizing<[u8; DEK_LEN]>, DomainError> {
    let trimmed = hex.trim();
    if trimmed.len() != DEK_LEN * 2 || !trimmed.is_ascii() {
        return Err(DomainError::CryptoFailure("Invalid vault key material.".into()));
    }
    let mut out = Zeroizing::new([0u8; DEK_LEN]);
    for (idx, slot) in out.iter_mut().enumerate() {
        *slot = u8::from_str_radix(&trimmed[idx * 2..idx * 2 + 2], 16)
            .map_err(|_| DomainError::CryptoFailure("Invalid vault key material.".into()))?;
    }
    Ok(out)
}

/// Returns a fresh random DEK as hex (used for indistinguishable decoy databases).
pub fn random_dek_hex() -> Zeroizing<String> {
    let mut raw = Zeroizing::new([0u8; DEK_LEN]);
    OsRng.fill_bytes(raw.as_mut());
    dek_bytes_to_hex(&raw)
}

/// Converts raw DEK bytes into the hex form used by SQLCipher.
pub fn dek_to_hex(dek: &[u8; DEK_LEN]) -> Zeroizing<String> {
    dek_bytes_to_hex(dek)
}

/// Derives a 256 bit key using Argon2id (`m = 65536 KiB`, `t = 3`, `p = 1`).
pub fn derive_argon2id_key(pin: &str, salt: &[u8]) -> Result<Zeroizing<[u8; DEK_LEN]>, DomainError> {
    let params = Params::new(ARGON2_M_COST_KIB, ARGON2_T_COST, ARGON2_P_COST, Some(DEK_LEN))
        .map_err(|e| DomainError::CryptoFailure(format!("Invalid Argon2id parameters: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    let mut out = Zeroizing::new([0u8; DEK_LEN]);
    argon2
        .hash_password_into(pin.as_bytes(), salt, out.as_mut())
        .map_err(|e| DomainError::CryptoFailure(format!("Key derivation failed: {e}")))?;
    Ok(out)
}

/// Encrypts `plaintext` with Argon2id + ChaCha20Poly1305 (no DPAPI, portable across Windows PCs).
///
/// Callers validate the password policy (`validate_backup_password`) first.
pub fn encrypt_portable_payload(
    plaintext: &[u8],
    pin: &str,
) -> Result<([u8; SALT_LEN], [u8; NONCE_LEN], Vec<u8>), DomainError> {
    if pin.is_empty() {
        return Err(DomainError::InvalidPin);
    }
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    let kek = derive_argon2id_key(pin, &salt)?;
    let cipher = ChaCha20Poly1305::new(Key::from_slice(kek.as_ref()));
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| DomainError::CryptoFailure("Backup encryption failed.".into()))?;
    Ok((salt, nonce_bytes, ciphertext))
}

/// Decrypts a portable Argon2id + ChaCha20Poly1305 payload.
pub fn decrypt_portable_payload(
    salt: &[u8],
    nonce_bytes: &[u8],
    ciphertext: &[u8],
    pin: &str,
) -> Result<Zeroizing<Vec<u8>>, DomainError> {
    if pin.is_empty() || salt.len() != SALT_LEN || nonce_bytes.len() != NONCE_LEN {
        return Err(DomainError::InvalidPin);
    }
    let kek = derive_argon2id_key(pin, salt)?;
    let cipher = ChaCha20Poly1305::new(Key::from_slice(kek.as_ref()));
    let nonce = Nonce::from_slice(nonce_bytes);
    let plaintext = cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| DomainError::InvalidPin)?;
    Ok(Zeroizing::new(plaintext))
}

fn seal_key_slot(
    pin: &str,
    raw_dek: &[u8; DEK_LEN],
    dpapi: &dyn DpapiKeyPort,
) -> Result<(KeySlot, usize), DomainError> {
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    let kek = derive_argon2id_key(pin, &salt)?;
    let cipher = ChaCha20Poly1305::new(Key::from_slice(kek.as_ref()));
    let nonce = Nonce::from_slice(&nonce_bytes);
    let aead_ct = Zeroizing::new(
        cipher
            .encrypt(nonce, raw_dek.as_slice())
            .map_err(|_| DomainError::CryptoFailure("Failed to wrap vault key.".into()))?,
    );

    let dpapi_wrapped = dpapi.protect(&aead_ct)?;
    let wrapped_len = dpapi_wrapped.len();

    let slot = KeySlot {
        salt_b64: B64.encode(salt),
        nonce_b64: B64.encode(nonce_bytes),
        wrapped_dek_b64: B64.encode(&dpapi_wrapped),
    };
    Ok((slot, wrapped_len))
}

fn try_unseal_slot(
    slot: &KeySlot,
    pin: &str,
    dpapi: &dyn DpapiKeyPort,
    propagate_dpapi_error: bool,
) -> Result<Zeroizing<String>, DomainError> {
    let raw = try_unseal_slot_raw(slot, pin, dpapi, propagate_dpapi_error)?;
    Ok(dek_bytes_to_hex(&raw))
}

fn try_unseal_slot_raw(
    slot: &KeySlot,
    pin: &str,
    dpapi: &dyn DpapiKeyPort,
    propagate_dpapi_error: bool,
) -> Result<Zeroizing<[u8; DEK_LEN]>, DomainError> {
    let salt = B64
        .decode(&slot.salt_b64)
        .map_err(|e| DomainError::CryptoFailure(format!("Malformed key salt: {e}")))?;
    let nonce_bytes = B64
        .decode(&slot.nonce_b64)
        .map_err(|e| DomainError::CryptoFailure(format!("Malformed key nonce: {e}")))?;
    let wrapped_bytes = B64
        .decode(&slot.wrapped_dek_b64)
        .map_err(|e| DomainError::CryptoFailure(format!("Malformed wrapped key: {e}")))?;

    if salt.len() != SALT_LEN || nonce_bytes.len() != NONCE_LEN {
        return Err(DomainError::CryptoFailure("Invalid key slot dimensions.".into()));
    }

    // Derive KEK before DPAPI unprotect to keep timing uniform across slots.
    let kek = derive_argon2id_key(pin, &salt)?;

    let aead_ct = match dpapi.unprotect(&wrapped_bytes) {
        Ok(ct) => ct,
        Err(err) => {
            if propagate_dpapi_error {
                return Err(err);
            }
            return Err(DomainError::InvalidPin);
        }
    };

    let cipher = ChaCha20Poly1305::new(Key::from_slice(kek.as_ref()));
    let nonce = Nonce::from_slice(&nonce_bytes);
    let mut dek_vec = Zeroizing::new(
        cipher
            .decrypt(nonce, aead_ct.as_slice())
            .map_err(|_| DomainError::InvalidPin)?,
    );

    if dek_vec.len() != DEK_LEN {
        dek_vec.zeroize();
        return Err(DomainError::CryptoFailure("Decoded vault key has invalid length.".into()));
    }

    let mut dek_arr = Zeroizing::new([0u8; DEK_LEN]);
    dek_arr.copy_from_slice(&dek_vec);
    Ok(dek_arr)
}

fn random_reserved_slot(wrapped_len: usize) -> Result<KeySlot, DomainError> {
    let mut salt = [0u8; SALT_LEN];
    let mut nonce = [0u8; NONCE_LEN];
    let mut wrapped = vec![0u8; wrapped_len];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);
    OsRng.fill_bytes(&mut wrapped);

    Ok(KeySlot {
        salt_b64: B64.encode(salt),
        nonce_b64: B64.encode(nonce),
        wrapped_dek_b64: B64.encode(wrapped),
    })
}

fn dek_bytes_to_hex(dek: &[u8; DEK_LEN]) -> Zeroizing<String> {
    let mut hex = Zeroizing::new(String::with_capacity(DEK_LEN * 2));
    for byte in dek {
        use std::fmt::Write as _;
        let _ = write!(&mut *hex, "{byte:02x}");
    }
    hex
}

/// Builds a Secondary workspace database at `path` sealed with `dek_hex` and seeded with
/// starter entries. Used both for a real Secondary profile and for the decoy that exists
/// while no Secondary PIN is configured, so the folder never reveals whether one is set up.
pub fn build_secondary_db(
    path: &Path,
    dek_hex: &Zeroizing<String>,
    today: NaiveDate,
    currency_code: &str,
) -> Result<(), DomainError> {
    let db = EncryptedDatabase::open(path, dek_hex)?;
    let seed_res = seed_secondary_workspace(db.conn(), today, currency_code);
    db.lock_and_wipe();
    seed_res
}

/// Populates a newly initialized Secondary workspace ledger with starter categories and entries.
pub fn seed_secondary_workspace(
    conn: &Connection,
    today: NaiveDate,
    currency_code: &str,
) -> Result<(), DomainError> {
    CategoryRepository::seed_defaults_if_empty(conn)?;

    let anchor = PaydayAnchor::new(1)?;
    let cycle = BillingCycle::cycle_for_date(anchor, today);

    LedgerRepository::set_anchor_cycle_index(conn, cycle.cycle_index)?;
    LedgerRepository::set_debt_module_enabled(conn, false)?;
    LedgerRepository::set_debt_prompt_dismissed(conn, false)?;
    LedgerRepository::set_privacy_blur_on_unfocus(conn, true)?;
    LedgerRepository::set_opening_balance_cents(conn, 0)?;

    let clean_currency = currency_code.trim();
    let effective_currency = if clean_currency.is_empty() {
        "EUR".to_string()
    } else {
        clean_currency.to_uppercase()
    };

    LedgerRepository::upsert_salary_schedule(
        conn,
        &SalarySchedule {
            base_net_salary_cents: 245_000,
            currency_code: effective_currency,
            payday_day: 1,
            updated_at: format_date_csv(today),
        },
    )?;

    let sub_ranks = LexoRank::rebalance(3);
    let initial_subs = [
        (
            "Cloud Music Family",
            1_699,
            5u8,
            "cat_sub_streaming",
            &sub_ranks[0],
        ),
        (
            "Neighborhood Gym",
            3_990,
            10u8,
            "cat_sub_fitness",
            &sub_ranks[1],
        ),
        (
            "Desktop Office Suite",
            999,
            15u8,
            "cat_sub_software",
            &sub_ranks[2],
        ),
    ];

    for (title, amount_cents, billing_day, category_id, rank) in initial_subs {
        let id = format!("sub_{}", Uuid::new_v4().simple());
        SubscriptionRepository::upsert(
            conn,
            &Subscription {
                id: id.clone(),
                title: title.to_string(),
                amount_cents,
                cadence: BillingCadence::Monthly,
                billing_day,
                category_id: category_id.to_string(),
                active: true,
                created_cycle_index: cycle.cycle_index,
                sort_rank: rank.clone(),
                payment_status: PaymentStatus::Open,
                paid_at: None,
                billing_month: None,
            },
        )?;
        // Mark the first subscription paid for standard ledger appearance.
        if billing_day == 5 {
            SubscriptionRepository::toggle_paid(conn, &id, cycle.cycle_index)?;
        }
    }

    let exp_ranks = LexoRank::rebalance(4);
    let day_1 = cycle.start_date;
    let day_2 = (cycle.start_date + chrono::Duration::days(2)).min(cycle.end_date);
    let day_3 = (cycle.start_date + chrono::Duration::days(5)).min(cycle.end_date);
    let day_4 = today.clamp(cycle.start_date, cycle.end_date);

    let initial_expenses = [
        (
            "Weekly Supermarket",
            6_420,
            day_1,
            "cat_exp_groceries",
            PaymentStatus::Paid,
            &exp_ranks[0],
        ),
        (
            "Bakery and Coffee",
            1_150,
            day_2,
            "cat_exp_dining",
            PaymentStatus::Paid,
            &exp_ranks[1],
        ),
        (
            "Transit Monthly Pass",
            4_900,
            day_3,
            "cat_exp_transport",
            PaymentStatus::Paid,
            &exp_ranks[2],
        ),
        (
            "Pharmacy Essentials",
            1_875,
            day_4,
            "cat_exp_household",
            PaymentStatus::Open,
            &exp_ranks[3],
        ),
    ];

    for (title, amount_cents, occurred_on, category_id, payment_status, rank) in initial_expenses {
        let _ = CategoryScope::SingleExpenses;
        ExpenseRepository::upsert(
            conn,
            &OneTimeExpense {
                id: format!("exp_{}", Uuid::new_v4().simple()),
                title: title.to_string(),
                amount_cents,
                occurred_on,
                cycle_index: cycle.cycle_index,
                category_id: category_id.to_string(),
                payment_status,
                sort_rank: rank.clone(),
            },
        )?;
    }

    Ok(())
}

#[cfg(test)]
#[derive(Debug, Default)]
pub struct MockDpapiPort;

#[cfg(test)]
impl MockDpapiPort {
    const TAG: &'static [u8; 8] = b"MOCKDPAP";
}

#[cfg(test)]
impl DpapiKeyPort for MockDpapiPort {
    fn protect(&self, data: &[u8]) -> Result<Vec<u8>, DomainError> {
        let mut out = Vec::with_capacity(Self::TAG.len() + data.len());
        out.extend_from_slice(Self::TAG);
        for (idx, b) in data.iter().enumerate() {
            out.push(b ^ 0xA5 ^ (idx as u8));
        }
        Ok(out)
    }

    fn unprotect(&self, data: &[u8]) -> Result<Zeroizing<Vec<u8>>, DomainError> {
        if data.len() < Self::TAG.len() || &data[..Self::TAG.len()] != Self::TAG {
            return Err(DomainError::OsSecurityFailure(
                "DPAPI payload integrity check failed.".into(),
            ));
        }
        let mut plain = Zeroizing::new(Vec::with_capacity(data.len() - Self::TAG.len()));
        for (idx, b) in data[Self::TAG.len()..].iter().enumerate() {
            plain.push(b ^ 0xA5 ^ (idx as u8));
        }
        Ok(plain)
    }
}
