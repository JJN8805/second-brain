//! A one-way Markdown mirror: the app writes its pages as `.md` files (and the pictures they use) into a folder the person chose, so any
//! other program can read them. Nothing is ever read back from the folder, and the app only ever deletes files it wrote itself.
//!
//! The page's own code builds the files; this side owns the folder (so the choice survives a restart without any file-system scope for
//! the page) and refuses anything that is not a plain relative path inside it: no `..`, no absolute or drive paths, no symlink escape.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::Manager;

/// What a mirrored file may be called: a plain relative path of at most 240 characters, parts of at most 120, with one of these endings.
const ALLOWED: &[&str] = &["md", "png", "jpg", "jpeg", "gif", "webp", "svg", "mp3", "m4a", "wav", "ogg", "webm", "mp4", "pdf", "bin", "html", "css"];

#[derive(Default, Serialize, Deserialize, Clone)]
pub struct State {
    pub dir: Option<String>,
    /// Relative path → SHA-256 (hex) of what this app last wrote there.
    pub files: BTreeMap<String, String>,
}

/// The path as a safe relative one, or None.
pub fn safe_rel(rel: &str) -> Option<PathBuf> {
    if rel.is_empty() || rel.len() > 240 || rel.contains('\\') || rel.contains(':') || rel.chars().any(|c| c.is_control()) || rel.split('/').any(|part| part.is_empty()) {
        return None;
    }
    let p = Path::new(rel);
    let mut out = PathBuf::new();
    for c in p.components() {
        match c {
            Component::Normal(s) => {
                let s = s.to_str()?;
                if s.len() > 120 || s.starts_with('.') || s.ends_with(' ') || s.ends_with('.') {
                    return None;
                }
                out.push(s);
            }
            _ => return None,
        }
    }
    let ext = out.extension()?.to_str()?.to_ascii_lowercase();
    if !ALLOWED.contains(&ext.as_str()) {
        return None;
    }
    Some(out)
}

pub fn hash_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// Which of `wanted` (path → hash) must be sent: new ones, changed ones, and ones whose file is gone.
pub fn plan(root: &Path, state: &State, wanted: &HashMap<String, String>) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    for (rel, hash) in wanted {
        let p = safe_rel(rel).ok_or_else(|| format!("not a usable file name: {rel}"))?;
        if state.files.get(rel) != Some(hash) || !root.join(&p).is_file() {
            out.push(rel.clone());
        }
    }
    out.sort();
    Ok(out)
}

/// Writes one file inside `root` (never through a link that leads outside), and remembers what it wrote.
pub fn put(root: &Path, state: &mut State, rel: &str, bytes: &[u8]) -> Result<(), String> {
    let p = safe_rel(rel).ok_or("not a usable file name")?;
    let canon_root = fs::canonicalize(root).map_err(|e| e.to_string())?;
    let target = canon_root.join(&p);
    let parent = target.parent().ok_or("no folder")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let canon_parent = fs::canonicalize(parent).map_err(|e| e.to_string())?;
    if !canon_parent.starts_with(&canon_root) {
        return Err("that path leaves the folder".into());
    }
    if let Ok(meta) = fs::symlink_metadata(&target) {
        if meta.file_type().is_symlink() || meta.is_dir() {
            return Err("a link or folder is in the way".into());
        }
    }
    let name = target.file_name().and_then(|n| n.to_str()).ok_or("bad name")?.to_string();
    let tmp = canon_parent.join(format!(".{name}.tmp"));
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &target).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })?;
    state.files.insert(rel.to_string(), hash_hex(bytes));
    Ok(())
}

/// Removes the files this app wrote earlier that are not in `keep` any more (and folders left empty). Returns how many files went.
pub fn finish(root: &Path, state: &mut State, keep: &[String]) -> usize {
    let keep: std::collections::HashSet<&str> = keep.iter().map(String::as_str).collect();
    let gone: Vec<String> = state.files.keys().filter(|k| !keep.contains(k.as_str())).cloned().collect();
    let Ok(canon_root) = fs::canonicalize(root) else { return 0 };
    let mut removed = 0;
    for rel in gone {
        state.files.remove(&rel);
        let Some(p) = safe_rel(&rel) else { continue };
        let target = canon_root.join(&p);
        if let Ok(meta) = fs::symlink_metadata(&target) {
            if meta.is_file() && !meta.file_type().is_symlink() && fs::remove_file(&target).is_ok() {
                removed += 1;
            }
        }
        let mut dir = target.parent().map(Path::to_path_buf);
        while let Some(d) = dir {
            if d == canon_root || !d.starts_with(&canon_root) || fs::remove_dir(&d).is_err() {
                break;
            }
            dir = d.parent().map(Path::to_path_buf);
        }
    }
    removed
}

/// Percent-decodes a header value (the page sends file names URL-encoded so that any letters can travel in a header).
pub fn percent_decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = std::str::from_utf8(b.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/* ---------------- the commands ---------------- */

fn state_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_config_dir().map_err(|e| e.to_string())?.join("mirror.json"))
}

fn load(app: &tauri::AppHandle) -> State {
    state_file(app).ok().and_then(|f| fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn save(app: &tauri::AppHandle, st: &State) -> Result<(), String> {
    let f = state_file(app)?;
    if let Some(d) = f.parent() {
        fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    fs::write(f, serde_json::to_string(st).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

fn root_of(st: &State) -> Result<PathBuf, String> {
    let dir = st.dir.as_deref().ok_or("No folder is chosen.")?;
    let p = PathBuf::from(dir);
    if !p.is_dir() {
        return Err("The chosen folder is not there any more.".into());
    }
    Ok(p)
}

#[tauri::command]
pub fn mirror_get(app: tauri::AppHandle) -> Option<String> {
    load(&app).dir
}

/// Chooses the folder (or, with None, stops mirroring). The app's own data folders and the top of the disk are refused.
#[tauri::command]
pub fn mirror_set(app: tauri::AppHandle, dir: Option<String>) -> Result<(), String> {
    let mut st = load(&app);
    match dir {
        None => st = State::default(),
        Some(d) => {
            let p = fs::canonicalize(&d).map_err(|_| "That folder cannot be opened.".to_string())?;
            if !p.is_dir() || p.parent().is_none() || p.components().count() < 3 {
                return Err("Choose a folder of your own, not the top of the disk.".into());
            }
            for own in [app.path().app_config_dir(), app.path().app_data_dir(), app.path().app_local_data_dir()].into_iter().flatten() {
                if let Ok(own) = fs::canonicalize(own) {
                    if p.starts_with(&own) || own.starts_with(&p) {
                        return Err("That folder holds the app's own data. Choose another.".into());
                    }
                }
            }
            if st.dir.as_deref() != p.to_str() {
                st = State { dir: p.to_str().map(String::from), files: BTreeMap::new() };
            }
        }
    }
    save(&app, &st)
}

#[tauri::command]
pub fn mirror_plan(app: tauri::AppHandle, wanted: HashMap<String, String>) -> Result<Vec<String>, String> {
    let st = load(&app);
    plan(&root_of(&st)?, &st, &wanted)
}

#[tauri::command]
pub fn mirror_put(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("expected the file's bytes".into()) };
    let rel = request.headers().get("x-path").and_then(|v| v.to_str().ok()).and_then(percent_decode).ok_or("no file name")?;
    if bytes.len() > 300 * 1024 * 1024 {
        return Err("that file is too big".into());
    }
    let mut st = load(&app);
    let root = root_of(&st)?;
    put(&root, &mut st, &rel, bytes)?;
    save(&app, &st)
}

#[tauri::command]
pub fn mirror_finish(app: tauri::AppHandle, keep: Vec<String>) -> Result<usize, String> {
    let mut st = load(&app);
    let root = root_of(&st)?;
    let n = finish(&root, &mut st, &keep);
    save(&app, &st)?;
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("sb-mirror-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn only_plain_relative_paths_pass() {
        assert!(safe_rel("Page.md").is_some());
        assert!(safe_rel("images/abc.png").is_some());
        assert!(safe_rel("Café notes.md").is_some());
        for bad in ["", "../x.md", "a/../../x.md", "/etc/passwd.md", "C:/x.md", "a\\b.md", ".hidden.md", "a/.git/x.md", "x.exe", "x.md ", "x.", "noext", "a//b.md", "./x.md", "x\n.md"] {
            assert!(safe_rel(bad).is_none(), "{bad:?} should be refused");
        }
        assert!(safe_rel(&"a".repeat(250)).is_none());
    }

    #[test]
    fn decodes_headers() {
        assert_eq!(percent_decode("Caf%C3%A9%20notes.md").as_deref(), Some("Café notes.md"));
        assert_eq!(percent_decode("%zz"), None);
        assert_eq!(percent_decode("%2"), None);
    }

    #[test]
    fn writes_plans_and_cleans_up_only_its_own_files() {
        let root = tmp("flow");
        fs::write(root.join("mine.md"), "not written by the app").unwrap();
        let mut st = State::default();
        put(&root, &mut st, "A.md", b"one").unwrap();
        put(&root, &mut st, "images/p.png", b"png").unwrap();
        assert_eq!(fs::read(root.join("A.md")).unwrap(), b"one");
        let mut want = HashMap::new();
        want.insert("A.md".to_string(), hash_hex(b"one"));
        want.insert("B.md".to_string(), hash_hex(b"two"));
        assert_eq!(plan(&root, &st, &want).unwrap(), vec!["B.md".to_string()]);
        want.insert("A.md".to_string(), hash_hex(b"changed"));
        assert_eq!(plan(&root, &st, &want).unwrap(), vec!["A.md".to_string(), "B.md".to_string()]);
        fs::remove_file(root.join("A.md")).unwrap();
        want.insert("A.md".to_string(), hash_hex(b"one"));
        assert!(plan(&root, &st, &want).unwrap().contains(&"A.md".to_string())); // gone from disk, so it is written again
        put(&root, &mut st, "A.md", b"one").unwrap();
        let removed = finish(&root, &mut st, &["A.md".to_string()]);
        assert_eq!(removed, 1);
        assert!(!root.join("images").exists(), "the empty folder goes too");
        assert!(root.join("mine.md").exists(), "a file the app did not write stays");
        assert!(root.join("A.md").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn refuses_a_bad_name_and_a_link_that_leaves_the_folder() {
        let root = tmp("escape");
        let outside = tmp("outside");
        let mut st = State::default();
        assert!(put(&root, &mut st, "../x.md", b"x").is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&outside, root.join("link")).unwrap();
            assert!(put(&root, &mut st, "link/x.md", b"x").is_err());
            assert!(!outside.join("x.md").exists());
            fs::write(outside.join("t.md"), "keep").unwrap();
            std::os::unix::fs::symlink(outside.join("t.md"), root.join("t.md")).unwrap();
            assert!(put(&root, &mut st, "t.md", b"overwrite").is_err());
            assert_eq!(fs::read(outside.join("t.md")).unwrap(), b"keep");
        }
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);
    }
}
