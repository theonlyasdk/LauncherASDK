use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum Framework {
    Tauri,
    Python,
    Android,
    Extension,
    McpServer,
    WebApp,
    Library,
    WindowsApp,
    LinuxApp,
    Lazarus,
    AntigravityPlugin,
    Golang,
    Cli,
    Other,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AppStatus {
    Idle,
    Running,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppEntry {
    pub id: String,
    pub name: String,
    pub framework: Framework,
    pub description: String,
    pub github_repo: String,
    pub homepage_url: Option<String>,
    pub release_tag: Option<String>,
    pub installed_exe: Option<String>,
    pub size_bytes: Option<u64>,
    pub status: AppStatus,
    pub pid: Option<u32>,
    pub last_launched_at: Option<u64>,
    pub last_duration_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub app_id: String,
    pub app_name: String,
    pub percent: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub speed_bps: u64,
    pub eta_secs: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventSpan {
    pub id: String,
    pub app_id: String,
    pub app_name: String,
    pub framework: Framework,
    pub start_offset_pct: f64,
    pub duration_pct: f64,
    pub duration_ms: u64,
    pub status: AppStatus,
    pub timestamp: u64,
    pub log_excerpt: String,
}

pub struct LauncherState {
    pub apps: Mutex<Vec<AppEntry>>,
    pub processes: Mutex<HashMap<String, Child>>,
    pub logs: Arc<Mutex<HashMap<String, Vec<String>>>>,
    pub events: Mutex<Vec<EventSpan>>,
    pub registry_path: Mutex<Option<PathBuf>>,
    pub categories_path: Mutex<Option<PathBuf>>,
    pub saved_apps_dir: Mutex<Option<PathBuf>>,
    pub session_start: Instant,
}

impl LauncherState {
    pub fn new() -> Self {
        Self {
            apps: Mutex::new(Vec::new()),
            processes: Mutex::new(HashMap::new()),
            logs: Arc::new(Mutex::new(HashMap::new())),
            events: Mutex::new(Vec::new()),
            registry_path: Mutex::new(None),
            categories_path: Mutex::new(None),
            saved_apps_dir: Mutex::new(None),
            session_start: Instant::now(),
        }
    }
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn slugify(name: &str) -> String {
    name.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .to_string()
}

fn format_ps_error(raw: &str, context: &str) -> String {
    let lower = raw.to_lowercase();
    if lower.contains("could not be resolved")
        || lower.contains("unable to connect")
        || lower.contains("no such host")
        || lower.contains("timed out")
    {
        return format!("Could not reach GitHub ({context}). Check your internet connection.");
    }
    if lower.contains("rate limit") || lower.contains("(403)") {
        return "GitHub API rate limit exceeded. Please try again in a few minutes.".to_string();
    }
    if lower.contains("(404)") || lower.contains("not found") {
        return format!("No GitHub release found for {context}.");
    }
    let first_line = raw
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty() && !l.starts_with("At line:") && !l.starts_with('+') && !l.starts_with('~'))
        .unwrap_or("Unexpected error");
    first_line
        .trim_start_matches("Invoke-RestMethod :")
        .trim_start_matches("Exception :")
        .trim()
        .to_string()
}

fn default_saved_apps_dir() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("ASDK")
        .join("LauncherASDK")
        .join("SavedApps")
}

/// Maps GitHub repository language, topics, or name to a LauncherASDK framework category.
pub fn infer_framework(language: Option<&str>, name: &str, topics: &[String]) -> Framework {
    let lower_name = name.to_lowercase();
    if topics.iter().any(|t| t.eq_ignore_ascii_case("tauri")) || lower_name.contains("tauri") {
        return Framework::Tauri;
    }
    if topics
        .iter()
        .any(|t| t.eq_ignore_ascii_case("chrome-extension") || t.eq_ignore_ascii_case("extension"))
        || lower_name.contains("extension")
    {
        return Framework::Extension;
    }
    if lower_name.contains("mcp") || topics.iter().any(|t| t.eq_ignore_ascii_case("mcp")) {
        return Framework::McpServer;
    }
    if lower_name.contains("antigravity") || lower_name.contains("plugin") {
        return Framework::AntigravityPlugin;
    }
    match language.unwrap_or("").to_lowercase().as_str() {
        "rust" => {
            if lower_name.contains("cli") {
                Framework::Cli
            } else {
                Framework::Tauri
            }
        }
        "python" => Framework::Python,
        "go" => Framework::Golang,
        "pascal" | "object pascal" => Framework::Lazarus,
        "kotlin" | "java" | "dart" => Framework::Android,
        "c#" | "vb.net" => Framework::WindowsApp,
        "powershell" | "shell" | "batchfile" | "c" | "c++" => Framework::Cli,
        _ => Framework::Other,
    }
}

fn parse_framework_str(s: &str) -> Option<Framework> {
    match s.trim().to_lowercase().as_str() {
        "tauri" => Some(Framework::Tauri),
        "python" => Some(Framework::Python),
        "android" => Some(Framework::Android),
        "extension" | "extensions" | "chrome-extension" => Some(Framework::Extension),
        "mcp" | "mcp_server" | "mcp_servers" => Some(Framework::McpServer),
        "web" | "web_app" | "web_apps" => Some(Framework::WebApp),
        "library" | "libraries" => Some(Framework::Library),
        "windows" | "windows_app" | "windows_apps" => Some(Framework::WindowsApp),
        "linux" | "linux_app" | "linux_apps" => Some(Framework::LinuxApp),
        "lazarus" | "lazarus_app" | "lazarus_apps" => Some(Framework::Lazarus),
        "antigravity" | "antigravity_plugin" | "antigravity_plugins" => {
            Some(Framework::AntigravityPlugin)
        }
        "go" | "golang" => Some(Framework::Golang),
        "cli" => Some(Framework::Cli),
        "other" => Some(Framework::Other),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn is_valid_github_owner(owner: &str) -> bool {
    !owner.is_empty()
        && owner.len() <= 39
        && !owner.starts_with('-')
        && !owner.ends_with('-')
        && owner.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn resolve_categories_path(app_handle: &AppHandle) -> PathBuf {
    #[cfg(debug_assertions)]
    {
        let workspace_file =
            PathBuf::from("C:\\Users\\User\\Documents\\GitHub\\LauncherASDK\\categories.json");
        if workspace_file.parent().is_some_and(|p| p.exists()) {
            return workspace_file;
        }
    }
    app_handle
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("categories.json")
}

const DEFAULT_CATEGORIES_JSON: &str = include_str!("../../categories.json");

fn load_category_overrides(state: &LauncherState) -> HashMap<String, String> {
    let mut map =
        serde_json::from_str::<HashMap<String, String>>(DEFAULT_CATEGORIES_JSON).unwrap_or_default();
    let Ok(guard) = state.categories_path.lock() else {
        return map;
    };
    let Some(path) = guard.as_ref() else {
        return map;
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return map;
    };
    if let Ok(runtime) = serde_json::from_str::<HashMap<String, String>>(&raw) {
        map.extend(runtime);
    }
    map
}

fn save_category_override(state: &LauncherState, id: &str, value: &str) -> Result<(), String> {
    let mut map = load_category_overrides(state);
    map.insert(id.to_string(), value.to_string());
    let guard = state.categories_path.lock().map_err(|e| e.to_string())?;
    let Some(path) = guard.as_ref() else {
        return Ok(());
    };
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}

fn persist_registry(state: &LauncherState) -> Result<(), String> {
    let path_guard = state.registry_path.lock().map_err(|e| e.to_string())?;
    let Some(path) = path_guard.as_ref() else {
        return Ok(());
    };
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let apps = state.apps.lock().map_err(|e| e.to_string())?;
    let json = serde_json::to_string_pretty(&*apps).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}

fn refresh_process_statuses(state: &LauncherState) {
    let Ok(mut procs) = state.processes.lock() else {
        return;
    };
    let Ok(mut apps) = state.apps.lock() else {
        return;
    };

    let mut finished_ids = Vec::new();
    for (id, child) in procs.iter_mut() {
        match child.try_wait() {
            Ok(Some(status)) => {
                finished_ids.push((id.clone(), status.success()));
            }
            Ok(None) => {}
            Err(_) => {
                finished_ids.push((id.clone(), false));
            }
        }
    }

    for (id, success) in finished_ids {
        procs.remove(&id);
        if let Some(app) = apps.iter_mut().find(|a| a.id == id) {
            app.pid = None;
            app.status = if success { AppStatus::Idle } else { AppStatus::Error };
        }
    }
}

#[derive(Debug, Deserialize)]
struct GitHubRepoItem {
    name: String,
    full_name: String,
    description: Option<String>,
    language: Option<String>,
    homepage: Option<String>,
    has_pages: Option<bool>,
    #[allow(dead_code)]
    default_branch: Option<String>,
    topics: Option<Vec<String>>,
    size: u64,
    fork: bool,
    archived: bool,
    manifest_framework: Option<String>,
    manifest_name: Option<String>,
    manifest_description: Option<String>,
    detected_kind: Option<String>,
}

#[tauri::command]
fn get_apps(state: State<LauncherState>) -> Result<Vec<AppEntry>, String> {
    refresh_process_statuses(&state);
    let apps = state.apps.lock().map_err(|e| e.to_string())?;
    Ok(apps.clone())
}

#[tauri::command]
async fn scan_github_owner(
    owner: String,
    state: State<'_, LauncherState>,
) -> Result<Vec<AppEntry>, String> {
    let owner_clean = owner.trim().to_string();
    if !is_valid_github_owner(&owner_clean) {
        return Err("Invalid GitHub username".to_string());
    }

    let owner_for_pages = owner_clean.clone();
    let repos = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<GitHubRepoItem>, String> {
        let ps = format!(
            r#"
            $ErrorActionPreference = 'Stop'
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Add-Type -AssemblyName System.Net.Http
            $headers = @{{ 'User-Agent' = 'LauncherASDK' }}
            $repos = Invoke-RestMethod -Uri 'https://api.github.com/users/{owner}/repos?per_page=100&sort=updated' -Headers $headers
            $filtered = @($repos | Where-Object {{ -not $_.fork -and -not $_.archived -and $_.name -ne 'LauncherASDK' }})

            $client = New-Object System.Net.Http.HttpClient
            $client.Timeout = [TimeSpan]::FromSeconds(3)
            $client.DefaultRequestHeaders.UserAgent.ParseAdd('LauncherASDK')

            # Fire all manifest / tauri / extension probes concurrently
            $tasks = @{{}}
            foreach ($r in $filtered) {{
                $branch = if ($r.default_branch) {{ $r.default_branch }} else {{ 'main' }}
                $tasks[$r.full_name] = @{{
                    mf = $client.GetAsync("https://raw.githubusercontent.com/$($r.full_name)/$branch/.launcher.json")
                    tauri = $client.GetAsync("https://raw.githubusercontent.com/$($r.full_name)/$branch/src-tauri/tauri.conf.json", [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead)
                    ext = $client.GetAsync("https://raw.githubusercontent.com/$($r.full_name)/$branch/manifest.json")
                }}
            }}

            $allTaskList = New-Object 'System.Collections.Generic.List[System.Threading.Tasks.Task]'
            foreach ($k in $tasks.Keys) {{
                $allTaskList.Add($tasks[$k].mf)
                $allTaskList.Add($tasks[$k].tauri)
                $allTaskList.Add($tasks[$k].ext)
            }}
            try {{ [System.Threading.Tasks.Task]::WaitAll($allTaskList.ToArray(), 5000) | Out-Null }} catch {{}}

            $results = foreach ($r in $filtered) {{
                $t = $tasks[$r.full_name]
                $mfFw = $null; $mfName = $null; $mfDesc = $null; $detKind = $null

                if ($t.mf.Status -eq 'RanToCompletion' -and $t.mf.Result.IsSuccessStatusCode) {{
                    try {{
                        $json = $t.mf.Result.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
                        $mfFw = $json.framework
                        $mfName = $json.name
                        $mfDesc = $json.description
                    }} catch {{}}
                }}
                if (-not $mfFw -and $t.tauri.Status -eq 'RanToCompletion' -and $t.tauri.Result.IsSuccessStatusCode) {{
                    $detKind = 'tauri'
                }}
                if (-not $mfFw -and -not $detKind -and $t.ext.Status -eq 'RanToCompletion' -and $t.ext.Result.IsSuccessStatusCode) {{
                    try {{
                        $mText = $t.ext.Result.Content.ReadAsStringAsync().GetAwaiter().GetResult()
                        if ($mText -match 'manifest_version') {{ $detKind = 'extension' }}
                    }} catch {{}}
                }}

                [PSCustomObject]@{{
                    name = $r.name
                    full_name = $r.full_name
                    description = $r.description
                    language = $r.language
                    homepage = $r.homepage
                    has_pages = [bool]$r.has_pages
                    default_branch = if ($r.default_branch) {{ $r.default_branch }} else {{ 'main' }}
                    topics = @($r.topics)
                    size = $r.size
                    fork = [bool]$r.fork
                    archived = [bool]$r.archived
                    manifest_framework = $mfFw
                    manifest_name = $mfName
                    manifest_description = $mfDesc
                    detected_kind = $detKind
                }}
            }}
            $client.Dispose()
            $results | ConvertTo-Json -Compress -Depth 4
            "#,
            owner = owner_clean
        );
        let mut ps_cmd = Command::new("powershell");
        ps_cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps]);
        #[cfg(target_os = "windows")]
        ps_cmd.creation_flags(CREATE_NO_WINDOW);
        let out = ps_cmd
            .output()
            .map_err(|e| format!("Failed to query GitHub API: {e}"))?;

        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            return Err(format_ps_error(&err, "api.github.com"));
        }

        let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if raw.is_empty() {
            return Ok(Vec::new());
        }
        if raw.starts_with('[') {
            serde_json::from_str::<Vec<GitHubRepoItem>>(&raw).map_err(|e| e.to_string())
        } else {
            let single: GitHubRepoItem = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
            Ok(vec![single])
        }
    })
    .await
    .map_err(|e| e.to_string())??;

    let overrides = load_category_overrides(&state);
    {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        for r in repos {
            if r.fork || r.archived || r.name == "LauncherASDK" {
                continue;
            }
            let id = slugify(&r.name);
            if overrides.get(&id).is_some_and(|v| v == "hidden") {
                continue;
            }
            let topics = r.topics.unwrap_or_default();
            let framework = overrides
                .get(&id)
                .and_then(|v| parse_framework_str(v))
                .or_else(|| r.manifest_framework.as_deref().and_then(parse_framework_str))
                .or_else(|| r.detected_kind.as_deref().and_then(parse_framework_str))
                .unwrap_or_else(|| infer_framework(r.language.as_deref(), &r.name, &topics));
            let display_name = r.manifest_name.unwrap_or(r.name.clone());
            let display_desc = r.manifest_description.or(r.description).unwrap_or_default();
            let homepage_url = r
                .homepage
                .filter(|h| !h.trim().is_empty())
                .or_else(|| {
                    if r.has_pages.unwrap_or(false) {
                        Some(format!("https://{owner_for_pages}.github.io/{}", r.name))
                    } else {
                        None
                    }
                });
            let size_bytes = Some(r.size.saturating_mul(1024));
            if let Some(existing) = apps
                .iter_mut()
                .find(|a| a.id == id || a.github_repo.eq_ignore_ascii_case(&r.full_name))
            {
                existing.name = display_name;
                existing.framework = framework;
                existing.description = display_desc;
                existing.homepage_url = homepage_url;
                if existing.installed_exe.is_none() {
                    existing.size_bytes = size_bytes;
                }
            } else {
                apps.push(AppEntry {
                    id,
                    name: display_name,
                    framework,
                    description: display_desc,
                    github_repo: r.full_name,
                    homepage_url,
                    release_tag: None,
                    installed_exe: None,
                    size_bytes,
                    status: AppStatus::Idle,
                    pid: None,
                    last_launched_at: None,
                    last_duration_ms: None,
                });
            }
        }
        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    }

    persist_registry(&state)?;
    let apps = state.apps.lock().map_err(|e| e.to_string())?;
    Ok(apps.clone())
}

fn append_log(logs: &Arc<Mutex<HashMap<String, Vec<String>>>>, app_id: &str, line: String) {
    if let Ok(mut map) = logs.lock() {
        let entry = map.entry(app_id.to_string()).or_default();
        entry.push(line);
        if entry.len() > 250 {
            let excess = entry.len() - 250;
            entry.drain(0..excess);
        }
    }
}

fn spawn_log_reader<R: std::io::Read + Send + 'static>(
    reader: R,
    app_id: String,
    prefix: &'static str,
    logs: Arc<Mutex<HashMap<String, Vec<String>>>>,
) {
    thread::spawn(move || {
        let buf = BufReader::new(reader);
        for line in buf.lines().map_while(Result::ok) {
            append_log(&logs, &app_id, format!("[{prefix}] {line}"));
        }
    });
}

/// Downloads the latest Windows release asset (.exe, .msi, or .zip) from GitHub Releases
/// into `%LOCALAPPDATA%\ASDK\LauncherASDK\SavedApps\<app_id>\<tag>\` while streaming progress events.
fn download_github_release(
    app_handle: &AppHandle,
    repo: &str,
    app_id: &str,
    app_name: &str,
    saved_apps_dir: &Path,
    logs: &Arc<Mutex<HashMap<String, Vec<String>>>>,
) -> Result<(String, String, u64), String> {
    append_log(
        logs,
        app_id,
        format!("[SYS] Fetching latest GitHub release for {repo}..."),
    );

    let target_dir = saved_apps_dir.join(app_id);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;

    let ps_script = format!(
        r#"
        $ErrorActionPreference = 'Stop'
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Add-Type -AssemblyName System.Net.Http
        $headers = @{{ 'User-Agent' = 'LauncherASDK' }}
        $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/{repo}/releases/latest' -Headers $headers
        $tag = $rel.tag_name
        $asset = $rel.assets | Where-Object {{ $_.name -match '\.(exe|msi)$' }} | Select-Object -First 1
        if (-not $asset) {{
            $asset = $rel.assets | Where-Object {{ $_.name -match '\.zip$' }} | Select-Object -First 1
        }}
        if (-not $asset) {{
            throw "No Windows release asset (.exe, .msi, or .zip) found in release $tag"
        }}
        $destDir = Join-Path '{dir}' $tag
        New-Item -ItemType Directory -Force -Path $destDir | Out-Null
        $outFile = Join-Path $destDir $asset.name

        $handler = New-Object System.Net.Http.HttpClientHandler
        $handler.AllowAutoRedirect = $true
        $client = New-Object System.Net.Http.HttpClient($handler)
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('LauncherASDK')
        $resp = $client.GetAsync($asset.browser_download_url, [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        $resp.EnsureSuccessStatusCode() | Out-Null
        $total = $resp.Content.Headers.ContentLength
        if (-not $total) {{ $total = [long]$asset.size }}
        $stream = $resp.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $fs = [System.IO.File]::Create($outFile)
        $buf = New-Object byte[] 65536
        [long]$downloaded = 0
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $lastReport = 0
        while (($read = $stream.Read($buf, 0, $buf.Length)) -gt 0) {{
            $fs.Write($buf, 0, $read)
            $downloaded += $read
            $ms = $sw.ElapsedMilliseconds
            if (($ms - $lastReport) -ge 120 -or $downloaded -eq $total) {{
                $lastReport = $ms
                $secs = [Math]::Max($ms / 1000.0, 0.05)
                $speed = [long]($downloaded / $secs)
                $eta = if ($speed -gt 0 -and $total -gt $downloaded) {{ [long](($total - $downloaded) / $speed) }} else {{ 0 }}
                Write-Output "PROGRESS|$downloaded|$total|$speed|$eta"
            }}
        }}
        $fs.Close()
        $stream.Close()
        $client.Dispose()

        if ($asset.name -match '\.zip$') {{
            Expand-Archive -Path $outFile -DestinationPath $destDir -Force
            $exe = Get-ChildItem -Path $destDir -Filter '*.exe' -Recurse | Select-Object -First 1
            if (-not $exe) {{
                throw "No .exe executable found inside release archive $($asset.name)"
            }}
            $outFile = $exe.FullName
        }}
        Write-Output "DONE|$tag|$outFile|$downloaded"
        "#,
        repo = repo,
        dir = target_dir.to_string_lossy().replace('\'', "''"),
    );

    let mut dl_cmd = Command::new("powershell");
    dl_cmd
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_script])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    dl_cmd.creation_flags(CREATE_NO_WINDOW);
    let mut child = dl_cmd
        .spawn()
        .map_err(|e| format!("Failed to run release downloader: {e}"))?;

    let mut done_result: Option<(String, String, u64)> = None;
    if let Some(stdout) = child.stdout.take() {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if let Some(rest) = trimmed.strip_prefix("PROGRESS|") {
                let parts: Vec<&str> = rest.split('|').collect();
                if parts.len() == 4 {
                    let downloaded = parts[0].parse::<u64>().unwrap_or(0);
                    let total = parts[1].parse::<u64>().unwrap_or(0);
                    let speed_bps = parts[2].parse::<u64>().unwrap_or(0);
                    let eta_secs = parts[3].parse::<u64>().unwrap_or(0);
                    let percent = if total > 0 {
                        ((downloaded as f64 / total as f64) * 100.0).min(100.0)
                    } else {
                        0.0
                    };
                    let _ = app_handle.emit(
                        "download-progress",
                        DownloadProgress {
                            app_id: app_id.to_string(),
                            app_name: app_name.to_string(),
                            percent,
                            downloaded_bytes: downloaded,
                            total_bytes: total,
                            speed_bps,
                            eta_secs,
                        },
                    );
                }
            } else if let Some(rest) = trimmed.strip_prefix("DONE|") {
                let parts: Vec<&str> = rest.split('|').collect();
                if parts.len() == 3 {
                    let size = parts[2].parse::<u64>().unwrap_or(0);
                    done_result = Some((parts[0].to_string(), parts[1].to_string(), size));
                }
            }
        }
    }

    let status = child.wait().map_err(|e| e.to_string())?;
    if !status.success() {
        let mut err_text = String::new();
        if let Some(mut stderr) = child.stderr.take() {
            let _ = std::io::Read::read_to_string(&mut stderr, &mut err_text);
        }
        return Err(format_ps_error(&err_text, repo));
    }

    let (tag, exe_path, size) =
        done_result.ok_or_else(|| "Release download did not complete".to_string())?;
    append_log(
        logs,
        app_id,
        format!("[SYS] Saved release {tag} -> {exe_path}"),
    );

    Ok((tag, exe_path, size))
}

#[tauri::command]
async fn update_release(
    id: String,
    app_handle: AppHandle,
    state: State<'_, LauncherState>,
) -> Result<AppEntry, String> {
    let app_entry = {
        let apps = state.apps.lock().map_err(|e| e.to_string())?;
        apps.iter()
            .find(|a| a.id == id)
            .cloned()
            .ok_or_else(|| format!("App not found: {id}"))?
    };

    let rel_dir = state
        .saved_apps_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .unwrap_or_else(default_saved_apps_dir);

    let logs = Arc::clone(&state.logs);
    let app_name = app_entry.name.clone();
    let repo = app_entry.github_repo.clone();
    let id_clone = id.clone();
    let handle_clone = app_handle.clone();

    let (tag, exe, size) = tauri::async_runtime::spawn_blocking(move || {
        download_github_release(&handle_clone, &repo, &id_clone, &app_name, &rel_dir, &logs)
    })
    .await
    .map_err(|e| e.to_string())??;

    let updated = {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        let a = apps
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or_else(|| format!("App not found: {id}"))?;
        a.release_tag = Some(tag);
        a.installed_exe = Some(exe);
        if size > 0 {
            a.size_bytes = Some(size);
        }
        a.clone()
    };

    let _ = persist_registry(&state);
    Ok(updated)
}

#[tauri::command]
async fn launch_app(
    id: String,
    app_handle: AppHandle,
    state: State<'_, LauncherState>,
) -> Result<EventSpan, String> {
    refresh_process_statuses(&state);
    {
        let procs = state.processes.lock().map_err(|e| e.to_string())?;
        if procs.contains_key(&id) {
            return Err("App is already running".to_string());
        }
    }

    let mut app_entry = {
        let apps = state.apps.lock().map_err(|e| e.to_string())?;
        apps.iter()
            .find(|a| a.id == id)
            .cloned()
            .ok_or_else(|| format!("App not found: {id}"))?
    };

    if let Ok(mut map) = state.logs.lock() {
        map.insert(id.clone(), Vec::new());
    }

    let mut launch_exe = app_entry
        .installed_exe
        .clone()
        .filter(|p| Path::new(p).exists());

    if launch_exe.is_none() {
        let rel_dir = state
            .saved_apps_dir
            .lock()
            .map_err(|e| e.to_string())?
            .clone()
            .unwrap_or_else(default_saved_apps_dir);

        let logs = Arc::clone(&state.logs);
        let app_name = app_entry.name.clone();
        let repo = app_entry.github_repo.clone();
        let id_clone = id.clone();
        let handle_clone = app_handle.clone();

        let (tag, exe, size) = tauri::async_runtime::spawn_blocking(move || {
            download_github_release(&handle_clone, &repo, &id_clone, &app_name, &rel_dir, &logs)
        })
        .await
        .map_err(|e| e.to_string())??;

        app_entry.release_tag = Some(tag.clone());
        app_entry.installed_exe = Some(exe.clone());
        launch_exe = Some(exe.clone());
        if let Ok(mut apps) = state.apps.lock() {
            if let Some(a) = apps.iter_mut().find(|a| a.id == id) {
                a.release_tag = Some(tag);
                a.installed_exe = Some(exe);
                if size > 0 {
                    a.size_bytes = Some(size);
                }
            }
        }
    }

    let exe = launch_exe.ok_or_else(|| "No release executable available".to_string())?;
    let start = Instant::now();

    append_log(&state.logs, &id, format!("[SYS] Launching release: {exe}"));
    let mut cmd = if exe.to_ascii_lowercase().ends_with(".msi") {
        let mut c = Command::new("msiexec");
        c.args(["/i", &exe]);
        c
    } else {
        Command::new(&exe)
    };
    if let Some(parent) = Path::new(&exe).parent() {
        cmd.current_dir(parent);
    }

    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| {
        if let Ok(mut apps) = state.apps.lock() {
            if let Some(a) = apps.iter_mut().find(|a| a.id == id) {
                a.status = AppStatus::Error;
            }
        }
        format!("Failed to launch {}: {e}", app_entry.name)
    })?;

    let spawn_ms = start.elapsed().as_millis().max(1) as u64;
    let pid = child.id();

    append_log(
        &state.logs,
        &id,
        format!("[SYS] Spawned PID {pid} in {spawn_ms}ms"),
    );

    if let Some(stdout) = child.stdout.take() {
        spawn_log_reader(stdout, id.clone(), "OUT", Arc::clone(&state.logs));
    }
    if let Some(stderr) = child.stderr.take() {
        spawn_log_reader(stderr, id.clone(), "ERR", Arc::clone(&state.logs));
    }

    let now = now_unix_secs();
    {
        let mut procs = state.processes.lock().map_err(|e| e.to_string())?;
        procs.insert(id.clone(), child);
    }

    {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        if let Some(a) = apps.iter_mut().find(|a| a.id == id) {
            a.status = AppStatus::Running;
            a.pid = Some(pid);
            a.last_launched_at = Some(now);
            a.last_duration_ms = Some(spawn_ms);
        }
    }

    let elapsed_session = state.session_start.elapsed().as_secs_f64();
    let start_offset_pct = ((elapsed_session % 90.0) / 90.0) * 78.0;
    let duration_pct = ((spawn_ms as f64 / 40.0).clamp(8.0, 28.0)).min(100.0 - start_offset_pct);

    let span = EventSpan {
        id: format!("spn-{}-{}", id, now % 10000),
        app_id: id,
        app_name: app_entry.name,
        framework: app_entry.framework,
        start_offset_pct,
        duration_pct,
        duration_ms: spawn_ms,
        status: AppStatus::Running,
        timestamp: now,
        log_excerpt: format!("PID {pid} started in {spawn_ms}ms"),
    };

    {
        let mut events = state.events.lock().map_err(|e| e.to_string())?;
        events.insert(0, span.clone());
        if events.len() > 60 {
            events.truncate(60);
        }
    }

    let _ = persist_registry(&state);
    Ok(span)
}

#[tauri::command]
fn stop_app(id: String, state: State<LauncherState>) -> Result<(), String> {
    {
        let mut procs = state.processes.lock().map_err(|e| e.to_string())?;
        if let Some(mut child) = procs.remove(&id) {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        if let Some(a) = apps.iter_mut().find(|a| a.id == id) {
            a.status = AppStatus::Idle;
            a.pid = None;
        }
    }

    append_log(
        &state.logs,
        &id,
        "[SYS] Process terminated by user.".to_string(),
    );
    Ok(())
}

#[tauri::command]
fn get_process_logs(id: String, state: State<LauncherState>) -> Result<Vec<String>, String> {
    refresh_process_statuses(&state);
    let logs = state.logs.lock().map_err(|e| e.to_string())?;
    Ok(logs.get(&id).cloned().unwrap_or_default())
}

#[tauri::command]
fn get_event_stream(state: State<LauncherState>) -> Result<Vec<EventSpan>, String> {
    refresh_process_statuses(&state);
    let events = state.events.lock().map_err(|e| e.to_string())?;
    Ok(events.clone())
}

#[tauri::command]
fn set_app_category(
    id: String,
    framework: Framework,
    state: State<LauncherState>,
) -> Result<Vec<AppEntry>, String> {
    let val = serde_json::to_value(&framework)
        .ok()
        .and_then(|v| v.as_str().map(str::to_string))
        .unwrap_or_else(|| "other".to_string());
    save_category_override(&state, &id, &val)?;
    {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        if let Some(app) = apps.iter_mut().find(|a| a.id == id) {
            app.framework = framework;
        }
    }
    persist_registry(&state)?;
    let apps = state.apps.lock().map_err(|e| e.to_string())?;
    Ok(apps.clone())
}

#[tauri::command]
fn hide_app(id: String, state: State<LauncherState>) -> Result<Vec<AppEntry>, String> {
    save_category_override(&state, &id, "hidden")?;
    {
        let mut apps = state.apps.lock().map_err(|e| e.to_string())?;
        apps.retain(|a| a.id != id);
    }
    persist_registry(&state)?;
    let apps = state.apps.lock().map_err(|e| e.to_string())?;
    Ok(apps.clone())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Only http:// and https:// URLs can be opened".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("rundll32");
        cmd.args(["url.dll,FileProtocolHandler", trimmed]);
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn open_saved_folder(id: String, state: State<LauncherState>) -> Result<(), String> {
    let dir = state
        .saved_apps_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .unwrap_or_else(default_saved_apps_dir)
        .join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn load_initial_registry(app_handle: &AppHandle, state: &LauncherState) {
    let saved_apps_dir = default_saved_apps_dir();
    let _ = fs::create_dir_all(&saved_apps_dir);
    if let Ok(mut r) = state.saved_apps_dir.lock() {
        *r = Some(saved_apps_dir);
    }
    let cat_path = resolve_categories_path(app_handle);
    if let Ok(mut c) = state.categories_path.lock() {
        *c = Some(cat_path);
    }
    let overrides = load_category_overrides(state);
    if let Ok(dir) = app_handle.path().app_data_dir() {
        let reg_path = dir.join("apps.json");
        if let Ok(mut p) = state.registry_path.lock() {
            *p = Some(reg_path.clone());
        }
        if reg_path.exists() {
            if let Ok(raw) = fs::read_to_string(&reg_path) {
                if let Ok(mut parsed) = serde_json::from_str::<Vec<AppEntry>>(&raw) {
                    parsed.retain(|app| overrides.get(&app.id).is_none_or(|v| v != "hidden"));
                    for app in &mut parsed {
                        app.status = AppStatus::Idle;
                        app.pid = None;
                        if let Some(fw) = overrides.get(&app.id).and_then(|v| parse_framework_str(v)) {
                            app.framework = fw;
                        }
                        if let Some(ref exe) = app.installed_exe {
                            if !Path::new(exe).exists() {
                                app.installed_exe = None;
                            }
                        }
                    }
                    if let Ok(mut apps) = state.apps.lock() {
                        *apps = parsed;
                    }
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(LauncherState::new())
        .setup(|app| {
            let state = app.state::<LauncherState>();
            load_initial_registry(app.handle(), &state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_apps,
            scan_github_owner,
            set_app_category,
            hide_app,
            update_release,
            launch_app,
            stop_app,
            get_process_logs,
            get_event_stream,
            open_url,
            open_saved_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn infers_frameworks_from_github_language() {
        assert_eq!(infer_framework(Some("Rust"), "wublet", &[]), Framework::Tauri);
        assert_eq!(infer_framework(Some("Python"), "adb-mcp", &[]), Framework::McpServer);
        assert_eq!(infer_framework(Some("Python"), "thumbman", &[]), Framework::Python);
        assert_eq!(infer_framework(Some("Kotlin"), "droidmgr", &[]), Framework::Android);
        assert_eq!(infer_framework(Some("TypeScript"), "vectorflow", &[]), Framework::Other);
        assert_eq!(infer_framework(Some("Go"), "caddy-helper", &[]), Framework::Golang);
        assert_eq!(infer_framework(Some("Pascal"), "lazpad", &[]), Framework::Lazarus);
        assert_eq!(infer_framework(Some("PowerShell"), "LocalModelStudio", &[]), Framework::Cli);
        assert_eq!(
            infer_framework(Some("TypeScript"), "crispsnap", &["chrome-extension".to_string()]),
            Framework::Extension
        );
    }

    #[test]
    fn roundtrips_app_entry_json() {
        let entry = AppEntry {
            id: "wublet".to_string(),
            name: "wublet".to_string(),
            framework: Framework::Tauri,
            description: "Tauri desktop application".to_string(),
            github_repo: "theonlyasdk/wublet".to_string(),
            homepage_url: None,
            release_tag: Some("v0.1.3".to_string()),
            installed_exe: Some("C:\\Users\\User\\AppData\\Local\\ASDK\\LauncherASDK\\SavedApps\\wublet\\v0.1.3\\wublet.exe".to_string()),
            size_bytes: Some(12_400_000),
            status: AppStatus::Idle,
            pid: None,
            last_launched_at: Some(1700000000),
            last_duration_ms: Some(42),
        };
        let json = serde_json::to_string(&entry).unwrap();
        let decoded: AppEntry = serde_json::from_str(&json).unwrap();
        assert_eq!(decoded.id, "wublet");
        assert_eq!(decoded.github_repo, "theonlyasdk/wublet");
    }

    #[test]
    fn default_categories_json_is_valid() {
        let map: HashMap<String, String> =
            serde_json::from_str(DEFAULT_CATEGORIES_JSON).expect("valid categories.json");
        assert!(!map.is_empty());
        for (id, value) in map {
            assert!(
                value == "hidden" || parse_framework_str(&value).is_some(),
                "invalid category '{value}' for '{id}'"
            );
        }
    }
}
