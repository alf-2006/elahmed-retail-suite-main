#!/usr/bin/env python3
"""Installed native persistence acceptance for the Rust M2 experiment.

The test deliberately uses the real Tauri app-local-data directory.  It never
sets a database path or temp directory for the application on Windows.  The
optional ``--linux-xdg-home`` switch is only for a guarded Linux synthetic run.

Usage (Windows, from the repository root, under a Medium-integrity user):
    python -X utf8 elahmed2/tools/native_persistence.py APP.exe OUT_DIR

The application must implement these local-main-window commands:
    storage_status() -> {mode: str, ready: bool, code?: str}
    create_backup() -> {id: str} (or a string id)
    list_backups() -> [{id: str}] (or {backups: [...]})
    restore_backup({id: str}) -> an acknowledgement

Persistence expectations:
    <tauri app_local_data_dir>/production/catalog.sqlite
    <tauri app_local_data_dir>/production/generations/g-<32 lowercase hex>.sqlite
    <tauri app_local_data_dir>/production/store.lock

The helper reads SQLite files through an ordinary read-only URI (never using
SQLite's immutable URI mode), so WAL visibility is governed by normal locking.
"""

from __future__ import annotations

import argparse
import base64
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import time
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


PRODUCTION = "production"
GENERATION_RE = re.compile(r"^g-[0-9a-f]{32}\.sqlite$")
OWNER_RE = re.compile(r"^[0-9a-f]{32}$")
TEST_IDS = {
    "storage_status": "storage-status",
    "backup_create": "backup-create",
    "backup_refresh": "backup-refresh",
    "backup_list": "backup-list",
    "backup_restore": "backup-restore",
}


class AcceptanceError(AssertionError):
    pass


def fail(message: str) -> None:
    raise AcceptanceError(message)


def require(condition: bool, message: str) -> None:
    if not condition:
        fail(message)


def wait_until(fn: Callable[[], Any], reason: str, timeout: float = 20.0, interval: float = 0.15) -> Any:
    deadline = time.monotonic() + timeout
    last_error: Exception | None = None
    while True:
        try:
            value = fn()
            if value:
                return value
        except Exception as exc:  # WebDriver and filesystem state can be transient.
            last_error = exc
        if time.monotonic() >= deadline:
            suffix = f"; last error: {last_error}" if last_error else ""
            fail(f"Timed out waiting for {reason}{suffix}")
        time.sleep(interval)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def json_safe(value: Any) -> Any:
    if isinstance(value, bytes):
        return {"__bytes__": value.hex()}
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    if isinstance(value, dict):
        return {str(key): json_safe(item) for key, item in value.items()}
    return repr(value)


def read_only_uri(path: Path) -> str:
    # Path.as_uri() is valid for both POSIX and Windows absolute paths.  Do not
    # Do not add SQLite's immutable URI mode: the test must observe a live WAL
    # through normal SQLite locking and checkpoint behavior.
    return f"{path.resolve().as_uri()}?mode=ro"


def canonical_database(path: Path) -> dict[str, Any]:
    require(path.is_file(), f"SQLite file is missing: {path}")
    connection = sqlite3.connect(read_only_uri(path), uri=True, timeout=15)
    try:
        tables = [
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master "
                "WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
            )
        ]
        output: dict[str, Any] = {}
        for table in tables:
            columns = [row[1] for row in connection.execute(f'PRAGMA table_info("{table}")')]
            rows = [json_safe(tuple(row)) for row in connection.execute(f'SELECT * FROM "{table}"')]
            rows.sort(key=lambda row: json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(",", ":")))
            output[table] = {"columns": columns, "rows": rows}
        return output
    finally:
        connection.close()


def digest_json(value: Any) -> str:
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def load_identifier() -> str:
    config = Path(__file__).resolve().parents[1] / "desktop" / "src-tauri" / "tauri.conf.json"
    data = json.loads(config.read_text(encoding="utf-8"))
    identifier = data.get("identifier")
    require(isinstance(identifier, str) and identifier and "/" not in identifier and "\\" not in identifier,
            f"Invalid Tauri identifier in {config}: {identifier!r}")
    return identifier


def app_local_data_root(identifier: str, linux_xdg_home: Path | None) -> tuple[Path, Path]:
    if os.name == "nt":
        require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("GITHUB_REPOSITORY") == "alf-2006/elahmed-retail-suite-main" and os.environ.get("GITHUB_REF") == "refs/heads/experiment/rust-persistence-m2", "Windows destructive fault tests require the disposable M2 GitHub runner, never an ordinary user profile")
        base = os.environ.get("LOCALAPPDATA")
        require(base, "LOCALAPPDATA is missing; refusing to guess a Windows data path")
        profile = Path(base) / identifier
    else:
        if linux_xdg_home is not None:
            resolved = linux_xdg_home.resolve()
            require(not str(resolved).startswith(str(Path(os.getenv("TMPDIR", "/tmp")).resolve()) + os.sep),
                    "Linux synthetic XDG_DATA_HOME must be outside the temporary directory")
            require(not resolved.exists(), "Synthetic XDG directory must be new for this run")
            resolved.mkdir(parents=True, exist_ok=False)
            os.environ["XDG_DATA_HOME"] = str(resolved)
            base = resolved
        else:
            fail("Linux acceptance requires a dedicated new --linux-xdg-home; refusing the normal user profile")
        profile = base / identifier
    return profile, profile / PRODUCTION


def permissions(path: Path) -> str:
    try:
        return oct(path.stat().st_mode & 0o777)
    except OSError as exc:
        return f"unreadable:{exc}"


def filesystem_evidence(root: Path) -> dict[str, Any]:
    files: list[dict[str, Any]] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        try:
            files.append({
                "path": str(path),
                "relative": str(path.relative_to(root)),
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
                "permissions": permissions(path),
            })
        except OSError as exc:
            files.append({"path": str(path), "relative": str(path.relative_to(root)), "error": str(exc)})
    return {"root": str(root), "root_permissions": permissions(root), "files": files}


def catalog_and_generation(root: Path) -> dict[str, Any]:
    catalog = root / "catalog.sqlite"
    require(catalog.is_file(), f"catalog.sqlite is missing: {catalog}")
    connection = sqlite3.connect(read_only_uri(catalog), uri=True, timeout=15)
    try:
        row = connection.execute("SELECT owner, active FROM profile WHERE singleton=1").fetchone()
    finally:
        connection.close()
    require(row is not None and len(row) == 2, "catalog profile singleton row is missing")
    owner, active = row
    require(isinstance(owner, str) and OWNER_RE.fullmatch(owner),
            f"catalog owner must be a 32-character lowercase hex store owner, got {owner!r}")
    require(isinstance(active, str) and GENERATION_RE.fullmatch(active),
            f"catalog active must be g-<32 lowercase hex>.sqlite, got {active!r}")
    generation = root / "generations" / active
    require(generation.is_file() and generation.parent == (root / "generations"),
            f"active generation is not under root/generations: {generation}")
    return {
        "owner": owner,
        "active": active,
        "catalog_path": str(catalog),
        "generation_path": str(generation),
        "catalog_rows": canonical_database(catalog),
        "generation_rows": canonical_database(generation),
    }


def persistence_state(root: Path, expected_snapshot: dict[str, int] | None = None) -> dict[str, Any]:
    state = catalog_and_generation(root)
    state["catalog_digest"] = digest_json(state.pop("catalog_rows"))
    state["generation_digest"] = digest_json(state.pop("generation_rows"))
    if expected_snapshot is not None:
        state["snapshot"] = expected_snapshot
    return state


def parse_backup_items(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, dict):
        for key in ("backups", "items", "data"):
            if isinstance(value.get(key), list):
                value = value[key]
                break
        else:
            value = [value] if any(key in value for key in ("id", "backup_id", "backupId")) else []
    if not isinstance(value, list):
        return []
    output = []
    for item in value:
        if isinstance(item, str):
            output.append({"id": item})
        elif isinstance(item, dict):
            backup_id = item.get("id", item.get("backup_id", item.get("backupId")))
            if isinstance(backup_id, str) and backup_id:
                output.append({**item, "id": backup_id})
    return output


def backup_id_from(value: Any) -> str | None:
    if isinstance(value, str) and value:
        return value
    if isinstance(value, dict):
        for key in ("id", "backup_id", "backupId"):
            if isinstance(value.get(key), str) and value[key]:
                return value[key]
    return None


def safe_backup_id(backup_id: str) -> None:
    require(backup_id and backup_id not in (".", "..") and "/" not in backup_id and "\\" not in backup_id,
            f"unsafe backup id returned by native API: {backup_id!r}")


def locate_backup(root: Path, backup_id: str) -> Path:
    safe_backup_id(backup_id)
    backup_root = root / "backups"
    require(backup_root.is_dir(), f"backup directory is missing: {backup_root}")
    exact = [backup_root / backup_id, backup_root / f"{backup_id}.sqlite", backup_root / f"{backup_id}.db"]
    for candidate in exact:
        if candidate.is_file():
            return candidate
    matches = [path for path in backup_root.rglob("*") if path.is_file() and (path.name == backup_id or path.stem == backup_id)]
    require(len(matches) == 1, f"could not identify exactly one backup file for id {backup_id!r}: {matches}")
    return matches[0]


def arabic_piasters(amount: int) -> str:
    sign = "-" if amount < 0 else ""
    amount = abs(amount)
    whole, fraction = divmod(amount, 100)
    text = f"{whole:,}.{fraction:02d}"
    return sign + text.translate(str.maketrans("0123456789,.", "٠١٢٣٤٥٦٧٨٩٬٫"))


def as_snapshot(value: Any) -> dict[str, int]:
    fields = ("cash", "receivable", "payable", "available", "sold", "purchases", "sales", "payments", "cogs")
    require(isinstance(value, dict), f"snapshot must be an object, got {value!r}")
    result = {}
    for field in fields:
        require(isinstance(value.get(field), int) and not isinstance(value.get(field), bool),
                f"snapshot.{field} must be an integer: {value!r}")
        result[field] = value[field]
    return result


def extract_snapshot(value: Any) -> dict[str, int]:
    return as_snapshot(value)


def run_process_probe(binary: Path, args: list[str], log_path: Path, timeout: float, label: str) -> tuple[int, str]:
    with log_path.open("w", encoding="utf-8") as log:
        process = subprocess.Popen([str(binary), *args], stdout=log, stderr=subprocess.STDOUT,
                                   cwd=str(binary.parent), env=os.environ.copy())
        try:
            return_code = process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            fail(f"{label} process remained alive; expected the native startup guard to stop it")
    text = log_path.read_text(encoding="utf-8", errors="replace")
    return return_code, text


def windows_deny_share_probe(lock_path: Path) -> dict[str, Any] | None:
    if os.name != "nt":
        return None
    require(lock_path.is_file(), f"store.lock is missing while the app is running: {lock_path}")
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    create_file = kernel32.CreateFileW
    create_file.argtypes = [ctypes.c_wchar_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p,
                            ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p]
    create_file.restype = ctypes.c_void_p
    close_handle = kernel32.CloseHandle
    close_handle.argtypes = [ctypes.c_void_p]
    close_handle.restype = ctypes.c_int
    generic_read = 0x80000000
    generic_write = 0x40000000
    open_existing = 3
    handle = create_file(str(lock_path), generic_read | generic_write, 0, None, open_existing, 0, None)
    if handle in (None, ctypes.c_void_p(-1).value):
        error = ctypes.get_last_error()
        require(error in (32, 33), f"store.lock did not deny a second Windows share/open (Win32 error {error})")
        return {"path": str(lock_path), "blocked": True, "method": "deny-share", "win32_error": error}

    class Overlapped(ctypes.Structure):
        _fields_ = [("internal", ctypes.c_void_p), ("internal_high", ctypes.c_void_p),
                    ("offset", ctypes.c_uint32), ("offset_high", ctypes.c_uint32),
                    ("event", ctypes.c_void_p)]

    lock_file = kernel32.LockFileEx
    lock_file.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
                          ctypes.POINTER(Overlapped)]
    lock_file.restype = ctypes.c_int
    unlock_file = kernel32.UnlockFileEx
    unlock_file.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
                            ctypes.POINTER(Overlapped)]
    unlock_file.restype = ctypes.c_int
    overlapped = Overlapped()
    flags = 0x00000001 | 0x00000002  # LOCKFILE_FAIL_IMMEDIATELY | LOCKFILE_EXCLUSIVE_LOCK
    acquired = lock_file(handle, flags, 0, 1, ctypes.byref(overlapped))
    if acquired:
        unlock_file(handle, 0, 0, 1, ctypes.byref(overlapped))
        close_handle(handle)
        fail("store.lock allowed a second exclusive Windows byte-range lock")
    error = ctypes.get_last_error()
    close_handle(handle)
    require(error in (32, 33), f"store.lock did not reject a second Windows byte-range lock (Win32 error {error})")
    return {"path": str(lock_path), "blocked": True, "method": "byte-range-lock", "win32_error": error}


def hide_active_generation(path: Path) -> list[str]:
    """Rename a test generation and any SQLite sidecars as one reversible fault."""
    require(path.is_file(), f"active generation is not a SQLite file: {path}")
    moved: list[str] = []
    peer = path.with_name(path.name + ".m2-damaged")
    require(not peer.exists(), f"damage peer already exists: {peer}")
    for suffix in ("-wal", "-shm", "-journal"):
        sidecar = Path(str(path) + suffix)
        side_peer = Path(str(peer) + suffix)
        if sidecar.exists():
            require(not side_peer.exists(), f"damage sidecar peer already exists: {side_peer}")
            sidecar.rename(side_peer)
            moved.append(str(side_peer))
    path.rename(peer)
    moved.append(str(peer))
    return moved


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--linux-xdg-home", type=Path, default=None,
                        help="optional unique XDG_DATA_HOME outside /tmp for a Linux synthetic run")
    options = parser.parse_args()
    binary = options.binary.resolve(strict=True)
    out = options.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    identifier = load_identifier()
    profile_root, production_root = app_local_data_root(identifier, options.linux_xdg_home)
    require(production_root.parent == profile_root, "production path must be directly under the Tauri profile root")
    # WebView2 may legitimately create files under the identifier directory;
    # only the production store itself must be fresh for this hosted-user run.
    require(not production_root.exists(), f"pre-existing production store refused: {production_root}")
    require(not (profile_root / "development").exists(), "pre-existing development store refused")
    if os.name == "nt":
        groups = subprocess.check_output(["whoami", "/groups"], encoding="utf-8", errors="replace")
        require("S-1-16-8192" in groups and "S-1-16-12288" not in groups, "actual native test host is not Medium integrity")

    executable = os.environ.get("TAURI_DRIVER") or shutil.which("tauri-driver")
    require(executable is not None, "Install tauri-driver (and the platform WebDriver) first")
    with __import__("socket").socket() as first_socket, __import__("socket").socket() as second_socket:
        first_socket.bind(("127.0.0.1", 0)); second_socket.bind(("127.0.0.1", 0))
        driver_port, native_port = first_socket.getsockname()[1], second_socket.getsockname()[1]
    endpoint = f"http://127.0.0.1:{driver_port}"

    def http(method: str, path: str, body: Any = None) -> Any:
        request = Request(endpoint + path,
                          data=None if body is None else json.dumps(body).encode("utf-8"),
                          headers={"Content-Type": "application/json"}, method=method)
        try:
            with urlopen(request, timeout=60) as response:
                payload = json.load(response)
                return payload.get("value", payload)
        except HTTPError as error:
            raise RuntimeError(f"WebDriver {path}: {error.read().decode(errors='replace')}") from error

    def driver_ready() -> bool:
        try:
            return bool(http("GET", "/status"))
        except (URLError, RuntimeError):
            return False

    driver_log = out / "driver.log"
    trail: list[dict[str, Any]] = []
    sessions: list[str] = []
    active_session: str | None = None
    driver_process: subprocess.Popen[bytes] | None = None
    proof: dict[str, Any] = {
        "status": "failed",
        "identifier": identifier,
        "profile_root": str(profile_root),
        "production_root": str(production_root),
        "binary": str(binary),
        "startup_args": ["--db-mode=production", "--initialize-store"],
    }

    def post(path: str, body: Any) -> Any:
        require(active_session is not None, "no active WebDriver session")
        return http("POST", active_session + path, body)

    def js(script: str, *args: Any) -> Any:
        return post("/execute/sync", {"script": script, "args": list(args)})

    def invoke(command: str, args: dict[str, Any] | None = None) -> Any:
        result = post("/execute/async", {"script": """
            const [name, args, done] = arguments;
            window.__TAURI_INTERNALS__.invoke(name, args || {})
              .then(value => done({ok: true, value}))
              .catch(error => done({ok: false, error: String(error)}));
        """, "args": [command, args or {}]})
        require(isinstance(result, dict) and result.get("ok") is True,
                f"native command {command} failed: {result!r}")
        return result.get("value")

    def element_exists(test_id: str) -> bool:
        return bool(js("return !!document.querySelector(arguments[0])", f'[data-testid="{test_id}"]'))

    def element(test_id: str) -> str:
        result = post("/element", {"using": "css selector", "value": f'[data-testid="{test_id}"]'})
        return result["element-6066-11e4-a52e-4f735466cecf"]

    def click(test_id: str) -> None:
        post("/element/" + element(test_id) + "/click", {})

    def fill(test_id: str, value: str) -> None:
        current = element(test_id)
        post("/element/" + current + "/clear", {})
        post("/element/" + current + "/value", {"text": value})

    def visible_text(selector: str = "main") -> str:
        return str(js("return document.querySelector(arguments[0])?.textContent.trim() || ''", selector))

    def receipt() -> str:
        return str(wait_until(lambda: visible_text('[data-testid="receipt-op-id"]'), "visible operation receipt"))

    def ui_snapshot(expected: dict[str, int]) -> None:
        if element_exists("nav-overview"):
            click("nav-overview")
        if element_exists("refresh-button"):
            click("refresh-button")
        expected_cash = arabic_piasters(expected["cash"])
        wait_until(lambda: expected_cash in visible_text('.metric-card.primary .metric-value'),
                   f"UI cash metric {expected_cash}")
        require(element_exists("financial-snapshot"), "financial-snapshot UI is missing")
        require(visible_text('[data-testid="financial-snapshot"]').strip(),
                "financial-snapshot UI is empty after native refresh")
        trail.append({"step": "visible UI snapshot", "cash": expected["cash"], "sales": expected["sales"], "available": expected["available"]})

    def raw_storage_status() -> dict[str, Any]:
        value = invoke("storage_status")
        require(isinstance(value, dict), f"storage_status must return an object: {value!r}")
        require(value.get("mode") == PRODUCTION, f"storage_status.mode must be production: {value!r}")
        require(isinstance(value.get("ready"), bool), f"storage_status.ready must be boolean: {value!r}")
        if "code" in value:
            require(value["code"] is None or isinstance(value["code"], str), f"storage_status.code is invalid: {value!r}")
        if element_exists(TEST_IDS["storage_status"]):
            mode_text = visible_text('[data-testid="storage-mode"]') if element_exists(TEST_IDS["storage_status"]) and element_exists(TEST_IDS["storage_status"].replace("status", "mode")) else ""
            if value.get("ready"):
                require(mode_text.strip(), "ready storage UI does not expose a non-empty storage-mode")
        return value

    def storage_status(expected_code: str | None = None) -> dict[str, Any]:
        value = raw_storage_status()
        require(value.get("ready") is True, f"storage_status.ready must be true: {value!r}")
        if expected_code is not None:
            require(value.get("code") in (None, expected_code), f"expected status code {expected_code!r}: {value!r}")
        return value

    def new_session(args: list[str]) -> str:
        created = http("POST", "/session", {"capabilities": {"alwaysMatch": {
            "tauri:options": {"application": str(binary), "args": args}
        }}})
        session_id = created.get("sessionId") if isinstance(created, dict) else None
        require(isinstance(session_id, str) and session_id, f"WebDriver did not return a session id: {created!r}")
        session = "/session/" + session_id
        sessions.append(session)
        return session

    def separate_driver_lock_probe() -> dict[str, Any]:
        """Launch a second real desktop process through its own driver."""
        with socket.socket() as driver_socket, socket.socket() as native_socket:
            driver_socket.bind(("127.0.0.1", 0)); native_socket.bind(("127.0.0.1", 0))
            contender_port, contender_native_port = driver_socket.getsockname()[1], native_socket.getsockname()[1]
        contender_endpoint = f"http://127.0.0.1:{contender_port}"

        def contender_http(method: str, path: str, body: Any = None) -> Any:
            request = Request(contender_endpoint + path,
                              data=None if body is None else json.dumps(body).encode("utf-8"),
                              headers={"Content-Type": "application/json"}, method=method)
            with urlopen(request, timeout=60) as response:
                payload = json.load(response)
                return payload.get("value", payload)

        contender_log_path = out / "second-process-driver.log"
        with contender_log_path.open("w", encoding="utf-8") as contender_log:
            contender_driver = subprocess.Popen(
                [str(executable), "--port", str(contender_port), "--native-port", str(contender_native_port)],
                env={**os.environ, "TAURI_WEBVIEW_AUTOMATION": "true"},
                stdout=contender_log, stderr=subprocess.STDOUT)
        contender_session: str | None = None
        try:
            wait_until(lambda: bool(contender_http("GET", "/status")), "second tauri-driver startup")
            created = contender_http("POST", "/session", {"capabilities": {"alwaysMatch": {
                "tauri:options": {"application": str(binary), "args": ["--db-mode=production"]}
            }}})
            session_id = created.get("sessionId") if isinstance(created, dict) else None
            require(isinstance(session_id, str) and session_id, f"second WebDriver did not return a session id: {created!r}")
            contender_session = "/session/" + session_id
            wait_until(lambda: "storage-code" in str(contender_http("GET", contender_session + "/source")), "second app blocked UI")
            source = contender_http("GET", contender_session + "/source")
            require("storage-status" in str(source), "second app did not expose its blocked storage UI")
            response = contender_http("POST", contender_session + "/execute/async", {"script": """
                const done = arguments[arguments.length - 1];
                window.__TAURI_INTERNALS__.invoke('storage_status')
                  .then(value => done({ok: true, value}))
                  .catch(error => done({ok: false, error: String(error)}));
            """, "args": []})
            require(isinstance(response, dict) and response.get("ok") is True,
                    f"second app storage_status invocation failed: {response!r}")
            status = response.get("value")
            require(isinstance(status, dict) and status.get("mode") == PRODUCTION
                    and status.get("ready") is False and status.get("code") == "store_busy",
                    f"second process was not blocked by the instance lock: {status!r}")
            return status
        finally:
            if contender_session:
                try:
                    contender_http("DELETE", contender_session)
                except Exception:
                    pass
            contender_driver.terminate()
            try:
                contender_driver.wait(timeout=8)
            except subprocess.TimeoutExpired:
                contender_driver.kill()
                contender_driver.wait()

    try:
        with driver_log.open("w", encoding="utf-8") as logs:
            environment = {**os.environ, "TAURI_WEBVIEW_AUTOMATION": "true"}
            driver_process = subprocess.Popen([str(executable), "--port", str(driver_port), "--native-port", str(native_port)],
                                              env=environment, stdout=logs, stderr=subprocess.STDOUT)
        wait_until(driver_ready, "tauri-driver startup")

        # A production start without --initialize-store must remain blocked
        # while the actual hosted-user profile is absent. This guards against
        # silent init through the real native UI, not a synthetic process.
        active_session = new_session(["--db-mode=production"])
        wait_until(lambda: bool(element_exists(TEST_IDS["storage_status"])), "missing-store blocked UI")
        missing_status = raw_storage_status()
        require(missing_status.get("ready") is False and missing_status.get("code") == "store_missing",
                f"missing-store startup did not expose store_missing: {missing_status!r}")
        (out / "missing-store-status.json").write_text(json.dumps(missing_status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        require(not production_root.exists(), "missing-store startup silently created the production store")
        trail.append({"step": "missing store rejected", "status": missing_status})
        http("DELETE", active_session)
        active_session = None

        active_session = new_session(["--db-mode=production", "--initialize-store"])
        wait_until(lambda: bool(js("return !!document.querySelector('[data-testid=nav-purchase]')")), "React startup")
        require(str(js("return location.href")).startswith(("tauri://localhost", "http://tauri.localhost", "https://tauri.localhost")),
                "native session did not load the packaged local origin")
        initial_status = storage_status(expected_code="store_created")
        require(profile_root.exists() and production_root.is_dir(), "initialize-store did not create the production profile")
        initial_path_state = catalog_and_generation(production_root)
        trail.append({"step": "production store initialized", "status": initial_status,
                      "active": initial_path_state["active"]})

        imei_a, imei_b = "490154203237518", "356938035643809"
        click("nav-purchase")
        fill("purchase-supplier", "Vendor-M2-QA")
        fill("purchase-sku", "PHONE-M2-QA")
        fill("purchase-imeis", imei_a + "," + imei_b)
        fill("purchase-unit-cost", "6000.00")
        click("purchase-submit")
        receipt()
        after_purchase = {"cash": 0, "receivable": 0, "payable": 1200000, "available": 2, "sold": 0,
                          "purchases": 1, "sales": 0, "payments": 0, "cogs": 0}
        require(extract_snapshot(invoke("snapshot")) == after_purchase, "purchase snapshot mismatch")
        ui_snapshot(after_purchase)

        click("nav-sale")
        fill("sale-imei", imei_a)
        fill("sale-price", "8500.25")
        fill("sale-paid-now", "8500.25")
        click("sale-submit")
        sale_id = receipt()
        baseline = {"cash": 850025, "receivable": 0, "payable": 1200000, "available": 1, "sold": 1,
                    "purchases": 1, "sales": 1, "payments": 1, "cogs": 600000}
        require(extract_snapshot(invoke("snapshot")) == baseline, "cash sale snapshot mismatch")
        ui_snapshot(baseline)
        baseline_state = catalog_and_generation(production_root)
        trail.append({"step": "baseline purchase and cash sale", "sale_id": sale_id,
                      "snapshot": baseline, "active": baseline_state["active"],
                      "rows_digest": digest_json({"catalog": baseline_state["catalog_rows"], "generation": baseline_state["generation_rows"]})})

        # Backup and restore are deliberately driven by the visible lifecycle
        # controls. IPC is used only for read-only listing/status/snapshot
        # oracles from this guarded native main webview.
        require(element_exists(TEST_IDS["storage_status"]), "storage-status UI is missing")
        require(element_exists(TEST_IDS["backup_create"]), "backup-create UI is missing")
        backup_create_method = "ui"
        click(TEST_IDS["backup_create"])
        wait_until(lambda: bool(element_exists(TEST_IDS["backup_list"])), "backup list after visible creation")
        if element_exists(TEST_IDS["backup_refresh"]):
            click(TEST_IDS["backup_refresh"])
            wait_until(lambda: bool(element_exists(TEST_IDS["backup_list"])), "backup list refresh")
        backup_items = parse_backup_items(invoke("list_backups"))
        require(backup_items, "list_backups returned no backup after create_backup")
        backup_id = backup_items[0]["id"]
        safe_backup_id(backup_id)
        require(element_exists(f"backup-id-{backup_id}"), f"visible backup selector is missing for id {backup_id}")
        click(f"backup-id-{backup_id}")
        backup_path = wait_until(lambda: locate_backup(production_root, backup_id), "backup file materialization")
        backup_file_digest = sha256_file(backup_path)
        trail.append({"step": "manual backup created", "id": backup_id, "method": backup_create_method,
                      "path": str(backup_path), "sha256": backup_file_digest})

        # Prove the saved rows survive a real application close/restart before
        # any mutation or restore is attempted.
        http("DELETE", active_session)
        active_session = None
        time.sleep(1.0)
        active_session = new_session(["--db-mode=production"])
        wait_until(lambda: bool(js("return !!document.querySelector('[data-testid=nav-purchase]')")), "pre-restore restart React startup")
        pre_restore_restart_status = storage_status(expected_code="store_exists")
        pre_restore_restart_snapshot = extract_snapshot(invoke("snapshot"))
        require(pre_restore_restart_snapshot == baseline, "pre-restore restart snapshot differs from baseline")
        ui_snapshot(baseline)
        pre_restore_restart_state = catalog_and_generation(production_root)
        require(pre_restore_restart_state["active"] == baseline_state["active"],
                "pre-restore restart selected a different active generation")
        require(pre_restore_restart_state["generation_rows"] == baseline_state["generation_rows"],
                "pre-restore restart changed complete generation rows")
        trail.append({"step": "rows survived restart before restore", "status": pre_restore_restart_status,
                      "snapshot": pre_restore_restart_snapshot, "active": pre_restore_restart_state["active"]})

        # Mutate via the real sale form, then prove that both financial state and
        # complete SQLite contents changed before restoring the saved generation.
        click("nav-sale")
        click("sale-new-op")
        fill("sale-imei", imei_b)
        fill("sale-customer", "Customer-M2-QA")
        fill("sale-price", "9000.00")
        fill("sale-paid-now", "0")
        click("sale-submit")
        receipt()
        mutated = {"cash": 850025, "receivable": 900000, "payable": 1200000, "available": 0, "sold": 2,
                   "purchases": 1, "sales": 2, "payments": 1, "cogs": 1200000}
        require(extract_snapshot(invoke("snapshot")) == mutated, "mutation snapshot mismatch")
        ui_snapshot(mutated)
        mutated_state = catalog_and_generation(production_root)
        require(mutated_state["active"] == baseline_state["active"], "mutation unexpectedly switched generation")
        require(mutated_state["generation_rows"] != baseline_state["generation_rows"],
                "sale mutation did not change complete generation rows")
        trail.append({"step": "post-backup sale mutation", "snapshot": mutated,
                      "rows_digest": digest_json({"catalog": mutated_state["catalog_rows"], "generation": mutated_state["generation_rows"]})})

        restore_method = "ui"
        click("backup-refresh")
        wait_until(lambda: element_exists(f"backup-id-{backup_id}"), "existing backup choice after restart")
        click(f"backup-id-{backup_id}")
        require(element_exists(TEST_IDS["backup_restore"]), "backup-restore UI is missing")
        click(TEST_IDS["backup_restore"])
        require(element_exists("backup-restore-confirm"), "backup restore confirmation UI is missing")
        click("backup-restore-confirm")
        wait_until(lambda: extract_snapshot(invoke("snapshot")) == baseline, "verified restore to baseline")
        restored = extract_snapshot(invoke("snapshot"))
        require(restored == baseline, f"restore snapshot mismatch: {restored!r} != {baseline!r}")
        ui_snapshot(baseline)
        restored_state = catalog_and_generation(production_root)
        require(restored_state["active"] != baseline_state["active"],
                "restore must publish a new active generation rather than reuse the old one")
        require((production_root / "generations" / baseline_state["active"]).is_file(),
                "restore must retain the old generation on disk")
        require(restored_state["generation_rows"] == baseline_state["generation_rows"],
                "restore did not recover every generation row")
        trail.append({"step": "backup restored", "id": backup_id, "method": restore_method,
                      "snapshot": restored, "active": restored_state["active"]})

        http("DELETE", active_session)
        active_session = None
        time.sleep(1.0)
        require(production_root.is_dir(), "production profile disappeared on normal app close")

        # Create-only must reject the already-existing profile and must not
        # replace its catalog or active generation.
        before_existing_create = catalog_and_generation(production_root)
        active_session = new_session(["--db-mode=production", "--initialize-store"])
        wait_until(lambda: bool(element_exists(TEST_IDS["storage_status"])), "create-existing blocked UI")
        existing_create_status = raw_storage_status()
        require(existing_create_status.get("ready") is False and existing_create_status.get("code") == "store_exists",
                f"create-existing did not expose store_exists: {existing_create_status!r}")
        (out / "create-existing-status.json").write_text(json.dumps(existing_create_status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        http("DELETE", active_session)
        active_session = None
        after_existing_create = catalog_and_generation(production_root)
        require(after_existing_create["active"] == before_existing_create["active"],
                "rejected create-existing changed the active generation")
        require(after_existing_create["generation_rows"] == before_existing_create["generation_rows"],
                "rejected create-existing changed generation rows")
        trail.append({"step": "create existing store rejected", "status": existing_create_status})

        # Deliberately remove only the currently active test generation while
        # the app is closed. Existing mode must expose active_unavailable and
        # allow recovery only after the user selects a verified backup.
        damaged_active = restored_state["active"]
        damaged_path = production_root / "generations" / damaged_active
        damaged_peers = hide_active_generation(damaged_path)
        require(not damaged_path.exists(), "active generation damage simulation did not remove the test generation")
        active_session = new_session(["--db-mode=production"])
        wait_until(lambda: bool(element_exists(TEST_IDS["storage_status"])), "active-unavailable blocked UI")
        unavailable_status = raw_storage_status()
        require(unavailable_status.get("ready") is False and unavailable_status.get("code") == "active_unavailable",
                f"missing active ledger did not expose active_unavailable: {unavailable_status!r}")
        require(element_exists(TEST_IDS["backup_refresh"]), "recovery backup-refresh UI is missing")
        click(TEST_IDS["backup_refresh"])
        wait_until(lambda: bool(element_exists(TEST_IDS["backup_list"])), "recovery backup list")
        require(element_exists(f"backup-id-{backup_id}"), "selected recovery backup is not visible")
        click(f"backup-id-{backup_id}")
        click(TEST_IDS["backup_restore"])
        require(element_exists("backup-restore-confirm"), "recovery confirmation UI is missing")
        click("backup-restore-confirm")
        wait_until(lambda: element_exists("nav-purchase"), "restored ready application UI")
        recovered_status = storage_status()
        recovered_snapshot = extract_snapshot(wait_until(lambda: invoke("snapshot"), "explicit recovery snapshot"))
        require(recovered_snapshot == baseline, "explicit recovery snapshot differs from the saved baseline")
        ui_snapshot(baseline)
        recovered_state = catalog_and_generation(production_root)
        require(recovered_state["active"] != damaged_active, "explicit recovery reused the missing active generation")
        require(recovered_state["generation_rows"] == baseline_state["generation_rows"],
                "explicit recovery did not recover every generation row")
        (out / "active-unavailable-status.json").write_text(json.dumps(unavailable_status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        trail.append({"step": "explicit active-unavailable recovery", "blocked": unavailable_status,
                      "ready": recovered_status, "snapshot": recovered_snapshot,
                      "active": recovered_state["active"], "renamed_fault_files": damaged_peers})
        http("DELETE", active_session)
        active_session = None
        time.sleep(1.0)

        # Restart without --initialize-store. Existing data must be opened, not
        # silently replaced, and the full row set must remain identical.
        active_session = new_session(["--db-mode=production"])
        wait_until(lambda: bool(js("return !!document.querySelector('[data-testid=nav-purchase]')")), "restart React startup")
        restart_status = storage_status(expected_code="store_exists")
        restart_snapshot = extract_snapshot(invoke("snapshot"))
        require(restart_snapshot == baseline, "restart snapshot differs from restored baseline")
        ui_snapshot(baseline)
        restart_state = catalog_and_generation(production_root)
        require(restart_state["active"] == recovered_state["active"], "restart selected a different active generation")
        require(restart_state["generation_rows"] == baseline_state["generation_rows"], "restart changed generation rows")
        trail.append({"step": "existing store reopened", "status": restart_status,
                      "snapshot": restart_snapshot, "active": restart_state["active"]})

        # A second real app process, driven by a separate driver, must render a
        # blocked native UI while the primary WebDriver session owns store.lock.
        lock_status = separate_driver_lock_probe()
        (out / "second-process-lock.json").write_text(json.dumps(lock_status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        share_probe = windows_deny_share_probe(production_root / "store.lock")
        trail.append({"step": "second app blocked by instance lock", "status": lock_status,
                      "share_probe": share_probe})

        http("DELETE", active_session)
        active_session = None
        time.sleep(1.0)
        # Neither the no-flag launch nor the separate development profile may see production.
        zero = {key: 0 for key in baseline}
        for args, mode in [([], "test"), (["--db-mode=development", "--initialize-store"], "development")]:
            active_session = new_session(args)
            wait_until(lambda: element_exists("nav-purchase"), f"{mode} native UI startup")
            status = invoke("storage_status")
            require(status.get("ready") and status.get("mode") == mode, f"wrong native {mode} state: {status}")
            require(extract_snapshot(invoke("snapshot")) == zero, f"{mode} leaked production transactions")
            http("DELETE", active_session); active_session = None
            trail.append({"step": f"{mode} isolated from production", "snapshot": zero})
        dev = catalog_and_generation(profile_root / "development")
        require(dev["owner"] != baseline_state["owner"], "development owner must differ from production")
        final_state = catalog_and_generation(production_root)
        require(final_state["generation_rows"] == baseline_state["generation_rows"], "final generation rows changed after close")
        proof.update({
            "status": "passed",
            "binary_sha256": sha256_file(binary),
            "process_integrity": "Medium (S-1-16-8192)" if os.name == "nt" else "unprivileged user",
            "steps": trail,
            "baseline_snapshot": baseline,
            "restored_snapshot": restored,
            "restart_snapshot": restart_snapshot,
            "final_active": final_state["active"],
            "baseline_generation_digest": digest_json(baseline_state["generation_rows"]),
            "final_generation_digest": digest_json(final_state["generation_rows"]),
            "backup_id": backup_id,
        })
        (out / "filesystem.json").write_text(json.dumps(filesystem_evidence(production_root), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (out / "result.json").write_text(json.dumps(proof, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except BaseException as exc:
        proof["reason"] = str(exc)
        proof["steps"] = trail
        try:
            if active_session:
                proof["failure_source"] = http("GET", active_session + "/source")
                (out / "failure-screenshot.b64").write_text(str(http("GET", active_session + "/screenshot")), encoding="utf-8")
        except Exception:
            pass
        try:
            if production_root.exists():
                (out / "filesystem-failure.json").write_text(json.dumps(filesystem_evidence(production_root), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        except Exception:
            pass
        (out / "failure.json").write_text(json.dumps(proof, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        raise
    finally:
        for session in reversed(sessions):
            try:
                http("DELETE", session)
            except Exception:
                pass
        if driver_process is not None:
            driver_process.terminate()
            try:
                driver_process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                driver_process.kill()
                driver_process.wait()


if __name__ == "__main__":
    try:
        main()
    except AcceptanceError as error:
        print(f"native persistence acceptance failed: {error}", file=sys.stderr)
        raise SystemExit(1)
