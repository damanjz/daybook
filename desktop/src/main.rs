// Daybook desktop: a native window around the same HTML/CSS/JS app.
// All app files are embedded in the exe; data lives in the WebView2 profile
// under %LOCALAPPDATA%\app.daybook.desktop.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use tauri::{ipc::InvokeBody, Manager};

/// "report.csv" -> "report (1).csv" if the name is taken, so nothing is overwritten.
fn free_name(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let p = Path::new(name);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("download");
    let ext = p.extension().and_then(|s| s.to_str()).map(|e| format!(".{e}")).unwrap_or_default();
    (1..).map(|i| dir.join(format!("{stem} ({i}){ext}"))).find(|c| !c.exists()).unwrap()
}

/// Decode the percent-encoded file name sent by the page, and keep it a plain file name.
fn clean_name(encoded: &str) -> String {
    let bytes = encoded.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() && encoded.is_char_boundary(i + 3) {
            if let Ok(v) = u8::from_str_radix(&encoded[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    let name: String = String::from_utf8_lossy(&out)
        .chars()
        .map(|c| if "<>:\"/\\|?*".contains(c) || c.is_control() { '-' } else { c })
        .collect();
    let name = name.trim().trim_matches('.').to_string();
    if name.is_empty() { "daybook-download".into() } else { name }
}

/// Saves a file the page produced (backup, CSV, Markdown, setup) into the Downloads folder.
/// The page sends raw bytes, with the file name in the x-file-name header.
#[tauri::command]
fn save_download(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Expected file bytes".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|v| v.to_str().ok())
        .map(clean_name)
        .unwrap_or_else(|| "daybook-download".into());
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = free_name(&dir, &name);
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

const BACKUPS_KEPT: usize = 14;

/// Writes the day's automatic backup to Downloads/Daybook backups/daybook-backup-YYYY-MM-DD.json
/// (replacing that day's file), then keeps only the newest 14 automatic backups. Returns the folder.
#[tauri::command]
fn auto_backup(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Expected backup bytes".into());
    };
    let day = request.headers().get("x-day").and_then(|v| v.to_str().ok()).unwrap_or("");
    let ok_day = day.len() == 10 && day.chars().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() });
    if !ok_day {
        return Err("Expected a date like 2026-12-01".into());
    }
    // Downloads, not Documents: Windows' ransomware protection (Controlled Folder Access) blocks unknown apps from Documents
    let dir = app.path().download_dir().map_err(|e| e.to_string())?.join("Daybook backups");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("daybook-backup-{day}.json"));
    let tmp = dir.join(format!(".daybook-backup-{day}.tmp"));
    std::fs::write(&tmp, data).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &file).map_err(|e| e.to_string())?;
    // names sort by date; only files this app writes are ever removed
    let mut ours: Vec<PathBuf> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.file_name().and_then(|n| n.to_str()).map_or(false, |n| {
                n.len() == "daybook-backup-2026-12-01.json".len() && n.starts_with("daybook-backup-") && n.ends_with(".json")
            })
        })
        .collect();
    ours.sort();
    let extra = ours.len().saturating_sub(BACKUPS_KEPT);
    for old in &ours[..extra] {
        let _ = std::fs::remove_file(old);
    }
    Ok(dir.display().to_string())
}

/// The installed app's own location, if it can remove itself: the install folder that holds
/// the Windows uninstaller, or the macOS .app bundle (not when run from the mounted disk image).
fn installed_at() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    if cfg!(windows) {
        let dir = exe.parent()?.to_path_buf();
        return dir.join("uninstall.exe").is_file().then_some(dir);
    }
    if cfg!(target_os = "macos") {
        let app = exe.ancestors().find(|a| a.extension().map_or(false, |e| e == "app"))?.to_path_buf();
        return (!app.starts_with("/Volumes")).then_some(app);
    }
    None
}

/// What Settings may offer: "installed" (an Uninstall button), "portable" or "other".
#[tauri::command]
fn uninstall_info() -> &'static str {
    if installed_at().is_some() {
        "installed"
    } else if cfg!(windows) || cfg!(target_os = "macos") {
        "portable"
    } else {
        "other"
    }
}

/// Removes the app once this process has exited: the Windows uninstaller, run silently, or the
/// macOS bundle moved to the Trash. With delete_data, the web view's profile folders go too.
#[tauri::command]
fn uninstall(app: tauri::AppHandle, delete_data: bool) -> Result<(), String> {
    let place = installed_at().ok_or("This copy of Daybook is not installed, so there is nothing to uninstall.")?;
    let pid = std::process::id();
    let mut data: Vec<PathBuf> = Vec::new();
    if delete_data {
        data.extend(app.path().app_local_data_dir().ok());
        data.extend(app.path().app_data_dir().ok());
        data.extend(app.path().app_cache_dir().ok());
        #[cfg(target_os = "macos")]
        if let Ok(home) = app.path().home_dir() {
            let id = &app.config().identifier;
            data.push(home.join("Library/WebKit").join(id));
            data.push(home.join("Library/Caches").join(id));
            data.push(home.join("Library/Saved Application State").join(format!("{id}.savedState")));
        }
    }
    spawn_remover(pid, &place, &data)?;
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(400));
        handle.exit(0);
    });
    Ok(())
}

#[cfg(windows)]
fn spawn_remover(pid: u32, dir: &Path, data: &[PathBuf]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let q = |p: &Path| format!("'{}'", p.display().to_string().replace('\'', "''"));
    let mut script = format!(
        "Wait-Process -Id {pid} -ErrorAction SilentlyContinue; Start-Process -FilePath {} -ArgumentList '/S' -Wait;",
        q(&dir.join("uninstall.exe"))
    );
    for d in data {
        // web view helpers can hold files for a moment after exit: retry until one removal succeeds, then stop
        script += &format!(" if (Test-Path -LiteralPath {0}) {{ for ($i = 0; $i -lt 20; $i++) {{ try {{ Remove-Item -LiteralPath {0} -Recurse -Force -ErrorAction Stop; break }} catch {{ Start-Sleep -Milliseconds 500 }} }} }};", q(d));
    }
    let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", &base64(&utf16)])
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not start the uninstaller: {e}"))
}

#[cfg(target_os = "macos")]
fn spawn_remover(pid: u32, bundle: &Path, data: &[PathBuf]) -> Result<(), String> {
    // $1 = pid, $2 = the .app bundle, $3... = data folders. Moves the bundle to the Trash, keeping any same-named item there.
    let script = r#"pid=$1; app=$2; shift 2
while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done
dest="$HOME/.Trash/$(basename "$app")"
[ -e "$dest" ] && dest="$HOME/.Trash/$(basename "$app" .app) $(date +%H.%M.%S).app"
mv "$app" "$dest" || osascript -e 'on run a' -e 'tell application "Finder" to delete (POSIX file (item 1 of a) as alias)' -e 'end run' "$app"
for d in "$@"; do rm -rf "$d"; done"#;
    std::process::Command::new("/bin/sh")
        .arg("-c").arg(script).arg("daybook-uninstall")
        .arg(pid.to_string()).arg(bundle)
        .args(data)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not remove the app: {e}"))
}

#[cfg(not(any(windows, target_os = "macos")))]
fn spawn_remover(_pid: u32, _place: &Path, _data: &[PathBuf]) -> Result<(), String> {
    Err("Uninstall from inside the app is available on Windows and macOS.".into())
}

#[cfg(windows)]
fn base64(bytes: &[u8]) -> String {
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= c.len() { T[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
        }
    }
    out
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_download, uninstall_info, uninstall, auto_backup])
        .setup(|app| {
            tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::App("index.html".into()))
                .title("Daybook")
                .inner_size(1360.0, 880.0)
                .min_inner_size(380.0, 560.0)
                .center()
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Daybook could not start");
}
