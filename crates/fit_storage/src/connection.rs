// ============================================================================
// A Project by Studio DLLusion (https://www.dllusion.com)
// Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)
//
// Created for the free community, against corporate exploitation.
// Studio name "DLLusion", website "www.dllusion.com", author name ".keng"
// and the official YouTube channel link must remain intact and unaltered
// in all copies and derivative works.
// ============================================================================

use std::path::Path;

use fit_domain::{sanitize_ui_copy, DomainError};
use rusqlite::Connection;
use zeroize::Zeroizing;

use crate::error_ext::{map_migration_error, map_sqlite_error};
use crate::migrations::migrations;

/// Encrypted SQLCipher database handle configured for local offline zero idle CPU operation.
pub struct EncryptedDatabase {
    conn: Connection,
}

impl EncryptedDatabase {
    /// Opens or creates an AES 256 SQLCipher vault database using a raw 64 hex character key.
    pub fn open(path: &Path, raw_key_hex: &Zeroizing<String>) -> Result<Self, DomainError> {
        let trimmed = raw_key_hex.trim();
        if trimmed.is_empty()
            || trimmed.len() % 2 != 0
            || !trimmed.chars().all(|c| c.is_ascii_hexdigit())
        {
            return Err(DomainError::CryptoFailure(
                "Invalid SQLCipher hexadecimal key material.".to_string(),
            ));
        }

        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() && !parent.exists() {
                std::fs::create_dir_all(parent).map_err(|err| {
                    DomainError::StorageFailure(sanitize_ui_copy(&format!(
                        "Failed to create local vault directory: {err}"
                    )))
                })?;
            }
        }

        let mut conn = Connection::open(path).map_err(map_sqlite_error)?;

        let key_pragma = Zeroizing::new(format!(
            "PRAGMA key = \"x'{trimmed}'\"; PRAGMA cipher_page_size = 4096;"
        ));
        conn.execute_batch(&key_pragma).map_err(map_sqlite_error)?;

        // Immediately verify SQLCipher header and key before running any schema commands.
        let _schema_count: i64 = conn
            .query_row("SELECT count(*) FROM sqlite_master;", [], |row| row.get(0))
            .map_err(|err| {
                if matches!(
                    &err,
                    rusqlite::Error::SqliteFailure(ffi_err, _)
                        if ffi_err.code == rusqlite::ErrorCode::NotADatabase
                ) {
                    DomainError::InvalidPin
                } else {
                    map_sqlite_error(err)
                }
            })?;

        // Low IOPS local desktop PRAGMAs (2 MiB page cache, WAL mode, memory temp store).
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA temp_store = MEMORY;
             PRAGMA cache_size = -2048;
             PRAGMA foreign_keys = ON;",
        )
        .map_err(map_sqlite_error)?;

        migrations()
            .to_latest(&mut conn)
            .map_err(map_migration_error)?;

        Ok(Self { conn })
    }

    /// Checkpoints WAL into the encrypted database, shrinks SQLite memory, and closes the handle.
    pub fn lock_and_wipe(self) {
        let _ = self
            .conn
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA shrink_memory;");
        drop(self.conn);
    }

    /// Exports a consistent snapshot of the SQLCipher database to `target_path`.
    pub fn vacuum_into(&self, target_path: &Path) -> Result<(), DomainError> {
        let target_str = target_path.to_str().ok_or_else(|| {
            DomainError::ExportFailure("Snapshot destination path is not valid UTF 8.".to_string())
        })?;

        self.conn
            .execute("VACUUM INTO ?1;", [target_str])
            .map_err(map_sqlite_error)?;
        Ok(())
    }

    /// Exposes an immutable reference to the underlying `rusqlite::Connection`.
    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    /// Exposes a mutable reference to the underlying `rusqlite::Connection`.
    pub fn conn_mut(&mut self) -> &mut Connection {
        &mut self.conn
    }
}
