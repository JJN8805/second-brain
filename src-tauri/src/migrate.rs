//! The app used to be called Canvas Notes (identifier `dev.jjn8805.canvasnotes`, database `canvas-notes.db`). Its data folders are named
//! after the identifier, so a renamed app would start empty. On the first start under the new name the old folders are COPIED (never
//! moved or deleted: the old ones stay as a safety copy) to the new names and the database files are renamed inside the copy.
//! Runs before anything opens the database. Desktop only: an Android package cannot read another package's data (a phone installs the
//! new app fresh and syncs from the laptop).

use std::{
    fs, io,
    path::{Path, PathBuf},
};

pub const OLD_ID: &str = "dev.jjn8805.canvasnotes";
pub const NEW_ID: &str = "dev.jjn8805.secondbrain";
const DB_FILES: [(&str, &str); 3] = [
    ("canvas-notes.db", "second-brain.db"),
    ("canvas-notes.db-wal", "second-brain.db-wal"),
    ("canvas-notes.db-shm", "second-brain.db-shm"),
];

fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let (src, dst) = (entry.path(), to.join(entry.file_name()));
        let kind = entry.file_type()?;
        if kind.is_dir() {
            copy_dir(&src, &dst)?;
        } else if kind.is_file() {
            fs::copy(&src, &dst)?; // symlinks and other oddities are skipped on purpose
        }
    }
    Ok(())
}

/// Copies `<base>/<OLD_ID>` to `<base>/<NEW_ID>` when only the old one exists, and renames the database files in the copy.
/// Returns whether a copy was made. The copy is built beside the target and renamed into place, so a crash never leaves half a folder.
pub fn migrate_base(base: &Path) -> io::Result<bool> {
    let (old, new) = (base.join(OLD_ID), base.join(NEW_ID));
    if !old.is_dir() || new.exists() {
        return Ok(false);
    }
    let staging = base.join(format!("{NEW_ID}.migrating"));
    if staging.exists() {
        fs::remove_dir_all(&staging)?;
    }
    copy_dir(&old, &staging)?;
    for (from, to) in DB_FILES {
        let (a, b) = (staging.join(from), staging.join(to));
        if a.is_file() && !b.exists() {
            fs::rename(a, b)?;
        }
    }
    fs::rename(&staging, &new)?;
    Ok(true)
}

/// The folders Tauri keeps per-app data in on this computer (config and data are the same folder on macOS and Windows).
fn bases() -> Vec<PathBuf> {
    let env = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    let home = env("HOME");
    let mut out: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "linux")]
    {
        out.extend(env("XDG_CONFIG_HOME").or_else(|| home.as_ref().map(|h| h.join(".config"))));
        out.extend(env("XDG_DATA_HOME").or_else(|| home.as_ref().map(|h| h.join(".local/share"))));
    }
    #[cfg(target_os = "macos")]
    out.extend(home.as_ref().map(|h| h.join("Library/Application Support")));
    #[cfg(target_os = "windows")]
    out.extend(env("APPDATA"));
    let _ = &home;
    out.dedup();
    out
}

/// Called once at start-up. Never fails the start: a problem is reported and the app opens with whatever the new folder has.
pub fn run() {
    for base in bases() {
        match migrate_base(&base) {
            Ok(true) => eprintln!("Second Brain: copied your data from the old Second Brain folder in {}", base.display()),
            Ok(false) => {}
            Err(e) => eprintln!("Second Brain: could not copy the old Second Brain data in {}: {e}", base.display()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("second-brain-migrate-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn copies_the_old_folder_and_renames_the_database_but_keeps_the_old_one() {
        let base = temp("copy");
        let old = base.join(OLD_ID);
        fs::create_dir_all(old.join("images/sub")).unwrap();
        fs::write(old.join("canvas-notes.db"), b"db").unwrap();
        fs::write(old.join("canvas-notes.db-wal"), b"wal").unwrap();
        fs::write(old.join("ai-keys.json"), b"{}").unwrap();
        fs::write(old.join("images/sub/pic.png"), b"png").unwrap();
        assert!(migrate_base(&base).unwrap());
        let new = base.join(NEW_ID);
        assert_eq!(fs::read(new.join("second-brain.db")).unwrap(), b"db");
        assert_eq!(fs::read(new.join("second-brain.db-wal")).unwrap(), b"wal");
        assert!(!new.join("canvas-notes.db").exists());
        assert_eq!(fs::read(new.join("images/sub/pic.png")).unwrap(), b"png");
        assert_eq!(fs::read(new.join("ai-keys.json")).unwrap(), b"{}");
        assert_eq!(fs::read(old.join("canvas-notes.db")).unwrap(), b"db"); // the old copy is untouched
        assert!(!base.join(format!("{NEW_ID}.migrating")).exists());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn never_touches_a_folder_that_already_exists_and_is_harmless_with_nothing_to_do() {
        let base = temp("skip");
        assert!(!migrate_base(&base).unwrap()); // no old folder
        fs::create_dir_all(base.join(OLD_ID)).unwrap();
        fs::write(base.join(OLD_ID).join("canvas-notes.db"), b"old").unwrap();
        fs::create_dir_all(base.join(NEW_ID)).unwrap();
        fs::write(base.join(NEW_ID).join("second-brain.db"), b"new").unwrap();
        assert!(!migrate_base(&base).unwrap());
        assert_eq!(fs::read(base.join(NEW_ID).join("second-brain.db")).unwrap(), b"new");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn a_leftover_half_copy_is_replaced() {
        let base = temp("half");
        fs::create_dir_all(base.join(OLD_ID)).unwrap();
        fs::write(base.join(OLD_ID).join("canvas-notes.db"), b"whole").unwrap();
        fs::create_dir_all(base.join(format!("{NEW_ID}.migrating"))).unwrap();
        fs::write(base.join(format!("{NEW_ID}.migrating")).join("junk"), b"x").unwrap();
        assert!(migrate_base(&base).unwrap());
        assert!(!base.join(NEW_ID).join("junk").exists());
        assert_eq!(fs::read(base.join(NEW_ID).join("second-brain.db")).unwrap(), b"whole");
        let _ = fs::remove_dir_all(&base);
    }
}
