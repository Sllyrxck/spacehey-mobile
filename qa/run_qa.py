#!/usr/bin/env python3
"""Generic Cross-Platform Android Automated QA Pipeline.

Config-driven QA runner for any Android app (Kotlin/Java/Compose/XML/Flutter/RN).
Zero third-party Python dependencies (Python 3.9+ stdlib only).

Stages:
  1. Unit tests (configurable command)
  2. Build APK (debug or release, configurable command)
  3. Attach to running device/emulator or boot headless AVD
  4. Install APK & measure Cold Start TTID
  5. Execute declarative UI flows (uiautomator layout dump + tap/swipe/rotate/assert + screenshots)
  6. Measure RAM (TOTAL PSS MB)
  7. Collect logcat & enforce 0 Crash / 0 ANR gate
  8. Write summary.json + report.md + screenshots under qa/reports/<timestamp>/
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


IS_WINDOWS = platform.system().lower().startswith("win")


@dataclass
class ToolPaths:
    project_root: Path
    android_home: str
    adb: str
    emulator: str

    def env(self) -> Dict[str, str]:
        env = os.environ.copy()
        if self.android_home and os.path.isdir(self.android_home):
            env["ANDROID_HOME"] = self.android_home
            env["ANDROID_SDK_ROOT"] = self.android_home
        extra = [
            os.path.join(self.android_home, "platform-tools") if self.android_home else "",
            os.path.join(self.android_home, "emulator") if self.android_home else "",
        ]
        existing = env.get("PATH", "")
        prefix = os.pathsep.join(p for p in extra if p and os.path.isdir(p))
        env["PATH"] = f"{prefix}{os.pathsep}{existing}" if prefix else existing
        return env


@dataclass
class UiNode:
    text: str
    desc: str
    resource_id: str
    class_name: str
    clickable: bool
    left: int
    top: int
    right: int
    bottom: int

    @property
    def width(self) -> int:
        return max(0, self.right - self.left)

    @property
    def height(self) -> int:
        return max(0, self.bottom - self.top)

    @property
    def center_x(self) -> int:
        return (self.left + self.right) // 2

    @property
    def center_y(self) -> int:
        return (self.top + self.bottom) // 2

    @property
    def label(self) -> str:
        return (self.text or self.desc or "").strip()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "text": self.text,
            "desc": self.desc,
            "resource_id": self.resource_id,
            "class": self.class_name,
            "clickable": self.clickable,
            "bounds": [self.left, self.top, self.right, self.bottom],
        }


@dataclass
class GateResult:
    name: str
    status: str  # "pass", "fail", "skip"
    detail: str = ""
    metrics: Dict[str, Any] = field(default_factory=dict)


def log(msg: str) -> None:
    ts = dt.datetime.now().strftime("%H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def detect_android_home() -> str:
    for env_key in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        val = os.environ.get(env_key)
        if val and os.path.isdir(val):
            return val

    home = Path.home()
    candidates = [
        home / "Android" / "Sdk",
        home / "Library" / "Android" / "sdk",
        home / "AppData" / "Local" / "Android" / "Sdk",
        Path("C:/Android/Sdk"),
    ]
    for c in candidates:
        if c.is_dir():
            return str(c)
    return ""


def resolve_tools(project_root: Path) -> ToolPaths:
    android_home = detect_android_home()
    exe_suffix = ".exe" if IS_WINDOWS else ""

    adb = shutil.which("adb") or (
        os.path.join(android_home, "platform-tools", f"adb{exe_suffix}") if android_home else f"adb{exe_suffix}"
    )
    emulator = shutil.which("emulator") or (
        os.path.join(android_home, "emulator", f"emulator{exe_suffix}") if android_home else f"emulator{exe_suffix}"
    )
    return ToolPaths(
        project_root=project_root,
        android_home=android_home,
        adb=adb,
        emulator=emulator,
    )


def run_cmd(
    cmd: Any,
    tools: ToolPaths,
    cwd: Optional[Path] = None,
    timeout: int = 300,
    shell: bool = False,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        cwd=str(cwd or tools.project_root),
        env=tools.env(),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        shell=shell,
    )


def adb_cmd(
    tools: ToolPaths,
    serial: Optional[str],
    args: List[str],
    timeout: int = 60,
) -> subprocess.CompletedProcess[str]:
    cmd = [tools.adb]
    if serial:
        cmd.extend(["-s", serial])
    cmd.extend(args)
    return run_cmd(cmd, tools, timeout=timeout)


def list_online_devices(tools: ToolPaths) -> List[str]:
    res = adb_cmd(tools, None, ["devices"])
    devices: List[str] = []
    for line in res.stdout.splitlines()[1:]:
        parts = line.strip().split()
        if len(parts) >= 2 and parts[1] == "device":
            devices.append(parts[0])
    return devices


def boot_or_attach_device(
    tools: ToolPaths,
    emu_cfg: Dict[str, Any],
    preferred_serial: Optional[str],
    report_dir: Path,
) -> Tuple[str, Optional[subprocess.Popen[str]]]:
    online = list_online_devices(tools)
    if preferred_serial:
        if preferred_serial in online:
            log(f"Mevcut cihaza baglanildi: {preferred_serial}")
            return preferred_serial, None
        raise RuntimeError(f"Belirtilen cihaz cevrimici degil: {preferred_serial} (mevcut: {online})")

    if online:
        log(f"Acik cihaz/emulator bulundu, ona baglaniliyor: {online[0]}")
        return online[0], None

    avd_name = emu_cfg.get("avd_name", "")
    if not avd_name:
        raise RuntimeError(
            "Acik cihaz/emulator yok ve qa_config.json icinde emulator.avd_name tanimli degil."
        )

    gpu_mode = emu_cfg.get("gpu_mode", "auto")
    snapshot = emu_cfg.get("snapshot", "")
    extra_args = list(emu_cfg.get("extra_args", []))
    boot_timeout = int(emu_cfg.get("boot_timeout_sec", 180))

    cmd = [
        tools.emulator,
        "-avd",
        avd_name,
        "-no-window",
        "-no-audio",
        "-no-boot-anim",
        "-gpu",
        gpu_mode,
    ]
    if snapshot:
        cmd.extend(["-snapshot", snapshot])
    else:
        cmd.append("-no-snapshot-save")
    cmd.extend(extra_args)

    emu_log_path = report_dir / "emulator.log"
    log(f"Headless emulator baslatiliyor: {avd_name}")
    emu_log_file = open(emu_log_path, "w", encoding="utf-8")
    proc = subprocess.Popen(
        cmd,
        cwd=str(tools.project_root),
        env=tools.env(),
        stdout=emu_log_file,
        stderr=subprocess.STDOUT,
        text=True,
    )

    deadline = time.time() + boot_timeout
    serial: Optional[str] = None
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Emulator erken kapandi (kod={proc.returncode}). Log: {emu_log_path}")
        devices = list_online_devices(tools)
        if devices:
            serial = devices[0]
            break
        time.sleep(2)

    if not serial:
        proc.terminate()
        raise RuntimeError(f"Emulator {boot_timeout} sn icinde adb'ye baglanmadi.")

    wait_boot_completed(tools, serial, timeout=boot_timeout)
    log(f"Emulator hazir: {serial}")
    return serial, proc


def wait_boot_completed(tools: ToolPaths, serial: str, timeout: int = 180) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        res = adb_cmd(tools, serial, ["shell", "getprop", "sys.boot_completed"], timeout=15)
        if res.stdout.strip() == "1":
            time.sleep(2)
            return
        time.sleep(2)
    raise RuntimeError(f"Cihaz boot tamamlamadi ({timeout} sn): {serial}")


def prepare_device(tools: ToolPaths, serial: str) -> None:
    adb_cmd(tools, serial, ["shell", "input", "keyevent", "KEYCODE_WAKEUP"])
    adb_cmd(tools, serial, ["shell", "wm", "dismiss-keyguard"])
    adb_cmd(tools, serial, ["shell", "settings", "put", "system", "accelerometer_rotation", "0"])
    adb_cmd(tools, serial, ["shell", "settings", "put", "system", "user_rotation", "0"])


def shutdown_emulator(
    tools: ToolPaths,
    serial: Optional[str],
    proc: Optional[subprocess.Popen[str]],
) -> None:
    if not proc:
        return
    log("Emulator kapatiliyor...")
    if serial:
        try:
            adb_cmd(tools, serial, ["emu", "kill"], timeout=15)
        except Exception:
            pass
    try:
        proc.wait(timeout=15)
    except subprocess.TimeoutExpired:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def install_apk(tools: ToolPaths, serial: str, apk_path: Path) -> Tuple[bool, str]:
    if not apk_path.is_file():
        return False, f"APK bulunamadi: {apk_path}"
    res = adb_cmd(tools, serial, ["install", "-r", "-g", str(apk_path)], timeout=120)
    out = (res.stdout + "\n" + res.stderr).strip()
    ok = res.returncode == 0 and "Success" in out
    return ok, out


def get_screen_size(tools: ToolPaths, serial: str) -> Tuple[int, int]:
    res = adb_cmd(tools, serial, ["shell", "wm", "size"])
    m = re.search(r"(\d+)x(\d+)", res.stdout)
    if m:
        return int(m.group(1)), int(m.group(2))
    return 1080, 2400


def capture_screenshot(tools: ToolPaths, serial: str, out_path: Path) -> bool:
    cmd = [tools.adb, "-s", serial, "exec-out", "screencap", "-p"]
    res = subprocess.run(cmd, env=tools.env(), capture_output=True, timeout=30)
    if res.returncode == 0 and res.stdout.startswith(b"\x89PNG"):
        out_path.write_bytes(res.stdout)
        return True
    return False


def dump_layout(tools: ToolPaths, serial: str, json_out: Optional[Path] = None) -> List[UiNode]:
    remote = "/sdcard/qa_window_dump.xml"
    adb_cmd(tools, serial, ["shell", "uiautomator", "dump", remote], timeout=30)
    res = adb_cmd(tools, serial, ["shell", "cat", remote], timeout=30)
    xml_text = res.stdout.strip()
    nodes: List[UiNode] = []

    if xml_text.startswith("<?xml") or "<hierarchy" in xml_text:
        idx = xml_text.find("<")
        try:
            root = ET.fromstring(xml_text[idx:])
            for elem in root.iter("node"):
                bounds = elem.attrib.get("bounds", "")
                m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
                if not m:
                    continue
                nodes.append(
                    UiNode(
                        text=elem.attrib.get("text", ""),
                        desc=elem.attrib.get("content-desc", ""),
                        resource_id=elem.attrib.get("resource-id", ""),
                        class_name=elem.attrib.get("class", ""),
                        clickable=elem.attrib.get("clickable", "false") == "true",
                        left=int(m.group(1)),
                        top=int(m.group(2)),
                        right=int(m.group(3)),
                        bottom=int(m.group(4)),
                    )
                )
        except ET.ParseError:
            pass

    if json_out is not None:
        json_out.write_text(
            json.dumps([n.to_dict() for n in nodes], indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    return nodes


def find_node(
    nodes: List[UiNode],
    query: str,
    by: str = "any",
    exact: bool = False,
) -> Optional[UiNode]:
    q = query.lower()
    matches: List[UiNode] = []
    for n in nodes:
        if by == "text":
            haystacks = [n.text]
        elif by == "desc":
            haystacks = [n.desc]
        elif by == "id":
            haystacks = [n.resource_id]
        else:
            haystacks = [n.text, n.desc, n.resource_id]

        for h in haystacks:
            hl = h.lower()
            if (exact and hl == q) or (not exact and q in hl):
                matches.append(n)
                break

    if not matches:
        return None
    clickable = [m for m in matches if m.clickable]
    return clickable[0] if clickable else matches[0]


def measure_cold_start(tools: ToolPaths, serial: str, package_name: str, main_activity: str) -> Tuple[bool, Optional[int], str]:
    adb_cmd(tools, serial, ["shell", "am", "force-stop", package_name])
    time.sleep(1)
    component = main_activity if "/" in main_activity else f"{package_name}/{main_activity}"
    res = adb_cmd(tools, serial, ["shell", "am", "start", "-W", "-S", component], timeout=45)
    out = (res.stdout + "\n" + res.stderr).strip()
    m = re.search(r"TotalTime:\s*(\d+)", out)
    if not m:
        m = re.search(r"WaitTime:\s*(\d+)", out)
    ttid = int(m.group(1)) if m else None
    ok = res.returncode == 0 and ttid is not None and "Error" not in out
    return ok, ttid, out


def measure_memory_pss(tools: ToolPaths, serial: str, package_name: str) -> Tuple[bool, Optional[float], str]:
    res = adb_cmd(tools, serial, ["shell", "dumpsys", "meminfo", package_name], timeout=30)
    out = res.stdout
    m = re.search(r"TOTAL PSS:\s*(\d+)", out)
    if not m:
        m = re.search(r"TOTAL\s+(\d+)", out)
    if m:
        pss_mb = round(int(m.group(1)) / 1024.0, 2)
        return True, pss_mb, f"{pss_mb} MB"
    return False, None, "TOTAL PSS okunamadi"


def analyze_logcat(
    logcat_text: str,
    package_name: str,
    perf_tag: Optional[str] = None,
) -> Tuple[List[str], List[str]]:
    crashes: List[str] = []
    perf_lines: List[str] = []
    lines = logcat_text.splitlines()

    for i, line in enumerate(lines):
        if perf_tag and perf_tag in line:
            perf_lines.append(line.strip())

        is_fatal = "FATAL EXCEPTION" in line
        is_anr = f"ANR in {package_name}" in line
        is_native = "Fatal signal" in line and package_name in line
        if is_fatal or is_anr or is_native:
            context = "\n".join(lines[i : min(len(lines), i + 6)])
            if is_fatal and package_name not in context:
                continue
            crashes.append(context)

    return crashes, perf_lines


def execute_flow_step(
    step: Dict[str, Any],
    idx: int,
    tools: ToolPaths,
    serial: str,
    report_dir: Path,
    screen_size: Tuple[int, int],
) -> GateResult:
    name = step.get("name", f"step_{idx:02d}")
    action = step.get("action", "screenshot")
    wait_sec = float(step.get("wait_sec", 2.0))
    optional = bool(step.get("optional", False))
    exact = bool(step.get("exact", False))
    target = str(step.get("target", ""))

    log(f"Akis adimi [{name}]: action={action} target={target!r}")
    nodes = dump_layout(tools, serial)
    w, h = screen_size

    if action in ("tap_text", "tap_desc", "tap_id", "tap_any"):
        by = action.replace("tap_", "")
        node = find_node(nodes, target, by=by, exact=exact)
        if not node:
            status = "skip" if optional else "fail"
            return GateResult(name=f"flow:{name}", status=status, detail=f"Hedef bulunamadi: {target!r}")
        adb_cmd(tools, serial, ["shell", "input", "tap", str(node.center_x), str(node.center_y)])

    elif action == "tap_coords":
        x = int(step.get("x", w // 2))
        y = int(step.get("y", h // 2))
        adb_cmd(tools, serial, ["shell", "input", "tap", str(x), str(y)])

    elif action == "swipe":
        x1 = int(step.get("x1", w // 2))
        y1 = int(step.get("y1", int(h * 0.75)))
        x2 = int(step.get("x2", w // 2))
        y2 = int(step.get("y2", int(h * 0.25)))
        dur = int(step.get("duration_ms", 350))
        adb_cmd(tools, serial, ["shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(dur)])

    elif action == "text_input":
        escaped = target.replace(" ", "%s")
        adb_cmd(tools, serial, ["shell", "input", "text", escaped])

    elif action == "back":
        adb_cmd(tools, serial, ["shell", "input", "keyevent", "KEYCODE_BACK"])

    elif action == "rotate":
        rot = "1" if target.lower() in ("landscape", "1", "90") else "0"
        adb_cmd(tools, serial, ["shell", "settings", "put", "system", "accelerometer_rotation", "0"])
        adb_cmd(tools, serial, ["shell", "settings", "put", "system", "user_rotation", rot])

    elif action == "deeplink":
        adb_cmd(tools, serial, ["shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", target])

    elif action in ("wait", "screenshot"):
        pass

    else:
        return GateResult(name=f"flow:{name}", status="fail", detail=f"Bilinmeyen action: {action}")

    if wait_sec > 0:
        time.sleep(wait_sec)

    # Ekran goruntusu + layout kaydi
    shot_path = report_dir / f"{idx:02d}_{name}.png"
    layout_path = report_dir / f"{idx:02d}_{name}_layout.json"
    shot_ok = capture_screenshot(tools, serial, shot_path)
    after_nodes = dump_layout(tools, serial, json_out=layout_path)

    # Opsiyonel metin dogrulamalari
    must_present = step.get("assert_text_present", [])
    must_absent = step.get("assert_text_absent", [])
    all_text = " ".join(f"{n.text} {n.desc}" for n in after_nodes).lower()

    for expected in must_present:
        if expected.lower() not in all_text:
            status = "skip" if optional else "fail"
            return GateResult(
                name=f"flow:{name}",
                status=status,
                detail=f"Beklenen metin ekranda yok: {expected!r}",
            )

    for forbidden in must_absent:
        if forbidden.lower() in all_text:
            status = "skip" if optional else "fail"
            return GateResult(
                name=f"flow:{name}",
                status=status,
                detail=f"Istenmeyen metin ekranda gorundu: {forbidden!r}",
            )

    return GateResult(
        name=f"flow:{name}",
        status="pass" if shot_ok else "fail",
        detail=f"screenshot={shot_path.name}, nodes={len(after_nodes)}",
    )


def render_markdown_report(summary: Dict[str, Any]) -> str:
    lines = [
        f"# {summary['app_name']} — Otomatik QA Raporu",
        "",
        f"- **Tarih:** `{summary['timestamp']}`",
        f"- **Paket:** `{summary['package_name']}`",
        f"- **Cihaz:** `{summary.get('serial') or '-'}`",
        f"- **APK:** `{summary.get('apk_path') or '-'}`",
        f"- **Genel Sonuc:** **{'GECTI (PASS)' if summary['passed'] else 'KALDI (FAIL)'}**",
        "",
        "## Kapilar (Gates)",
        "",
        "| Kapi | Durum | Detay |",
        "|------|-------|-------|",
    ]
    for g in summary["gates"]:
        badge = {"pass": "PASS", "fail": "FAIL", "skip": "SKIP"}.get(g["status"], g["status"])
        detail = str(g.get("detail", "")).replace("\n", " ").replace("|", "\\|")[:140]
        lines.append(f"| `{g['name']}` | **{badge}** | {detail} |")

    metrics = summary.get("metrics", {})
    if metrics:
        lines.extend(["", "## Metrikler", ""])
        for k, v in metrics.items():
            lines.append(f"- **{k}:** `{v}`")

    lines.append("")
    return "\n".join(lines)


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Generic Android Automated QA Pipeline")
    p.add_argument("--config", default="qa/qa_config.json", help="QA yapilandirma dosyasi (varsayilan: qa/qa_config.json)")
    p.add_argument("--skip-unit", action="store_true", help="Birim testlerini atla")
    p.add_argument("--skip-build", action="store_true", help="APK derlemesini atla")
    p.add_argument("--release", action="store_true", help="Debug yerine release APK derle")
    p.add_argument("--apk", default="", help="Belirtilen APK dosyasini kur")
    p.add_argument("--avd", default="", help="Config'deki AVD adini gecici olarak ez")
    p.add_argument("--serial", default="", help="Belirli bir adb cihazina baglan (gercek telefon veya acik emulator)")
    p.add_argument("--keep-emulator", action="store_true", help="Scriptin actigi emulatoru bitiste kapatma")
    p.add_argument("--dry-run", action="store_true", help="Sadece config ve arac yollarini dogrula, test kosturma")
    return p.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    args = parse_args(argv)
    config_path = Path(args.config).resolve()
    if not config_path.is_file():
        print(f"HATA: Config dosyasi bulunamadi: {config_path}", file=sys.stderr)
        return 2

    cfg = json.loads(config_path.read_text(encoding="utf-8"))
    project_root = Path(cfg.get("project_root", ".")).resolve()
    if not project_root.is_dir():
        project_root = config_path.parent.parent

    tools = resolve_tools(project_root)
    app_cfg = cfg["app"]
    build_cfg = cfg.get("build", {})
    emu_cfg = dict(cfg.get("emulator", {}))
    gates_cfg = cfg.get("gates", {})
    flows = cfg.get("flows", [])

    if args.avd:
        emu_cfg["avd_name"] = args.avd

    if args.dry_run:
        log("Dry-run kontrolu:")
        log(f"  Project root : {project_root}")
        log(f"  App          : {app_cfg['name']} ({app_cfg['package_name']})")
        log(f"  ANDROID_HOME : {tools.android_home or '(bulunamadi)'}")
        log(f"  adb          : {tools.adb}")
        log(f"  emulator     : {tools.emulator}")
        log(f"  Flow adimi   : {len(flows)}")
        return 0

    ts = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    report_dir = project_root / "qa" / "reports" / ts
    report_dir.mkdir(parents=True, exist_ok=True)

    gates: List[GateResult] = []
    metrics: Dict[str, Any] = {}
    serial: Optional[str] = None
    emu_proc: Optional[subprocess.Popen[str]] = None
    apk_path: Optional[Path] = None

    try:
        # 1. Birim testleri
        unit_cmd = build_cfg.get("unit_test_cmd", "")
        if args.skip_unit or not unit_cmd:
            gates.append(GateResult("unit_tests", "skip", "Atlandi veya tanimli degil"))
        else:
            log(f"Birim testleri calistiriliyor: {unit_cmd}")
            res = run_cmd(unit_cmd, tools, shell=True, timeout=600)
            ok = res.returncode == 0
            gates.append(
                GateResult(
                    "unit_tests",
                    "pass" if ok else "fail",
                    "Basarili" if ok else (res.stderr or res.stdout)[-400:],
                )
            )
            if not ok:
                raise RuntimeError("Birim testleri basarisiz.")

        # 2. APK derleme
        if args.apk:
            apk_path = Path(args.apk).resolve()
            gates.append(GateResult("build_apk", "skip", f"Hazir APK kullanildi: {apk_path.name}"))
        else:
            build_key = "release_build_cmd" if args.release else "debug_build_cmd"
            apk_key = "release_apk_path" if args.release else "debug_apk_path"
            apk_path = (project_root / build_cfg.get(apk_key, "")).resolve()
            build_cmd = build_cfg.get(build_key, "")

            if args.skip_build or not build_cmd:
                gates.append(GateResult("build_apk", "skip", f"Derleme atlandi: {apk_path.name}"))
            else:
                log(f"APK derleniyor: {build_cmd}")
                res = run_cmd(build_cmd, tools, shell=True, timeout=900)
                ok = res.returncode == 0 and apk_path.is_file()
                gates.append(
                    GateResult(
                        "build_apk",
                        "pass" if ok else "fail",
                        f"APK hazir: {apk_path.name}" if ok else (res.stderr or res.stdout)[-400:],
                    )
                )
                if not ok:
                    raise RuntimeError("APK derlemesi basarisiz.")

        # 3. Cihaz / emulator
        serial, emu_proc = boot_or_attach_device(tools, emu_cfg, args.serial or None, report_dir)
        prepare_device(tools, serial)
        screen_size = get_screen_size(tools, serial)

        # Logcat temizle
        adb_cmd(tools, serial, ["logcat", "-c"])

        # 4. APK kurulumu
        assert apk_path is not None
        ok, detail = install_apk(tools, serial, apk_path)
        gates.append(GateResult("install_apk", "pass" if ok else "fail", detail))
        if not ok:
            raise RuntimeError(f"APK kurulamadi: {detail}")

        # 5. Soguk baslatma (Cold Start TTID)
        ok, ttid_ms, detail = measure_cold_start(
            tools, serial, app_cfg["package_name"], app_cfg["main_activity"]
        )
        max_ttid = gates_cfg.get("max_ttid_ms")
        ttid_ok = ok and (max_ttid is None or (ttid_ms is not None and ttid_ms <= int(max_ttid)))
        if ttid_ms is not None:
            metrics["cold_start_ttid_ms"] = ttid_ms
        gates.append(
            GateResult(
                "cold_start_ttid",
                "pass" if ttid_ok else "fail",
                f"TTID={ttid_ms} ms (esik={max_ttid or 'yok'})",
                {"ttid_ms": ttid_ms},
            )
        )

        # 6. Deklaratif UI akislari
        for idx, step in enumerate(flows, start=1):
            gate = execute_flow_step(step, idx, tools, serial, report_dir, screen_size)
            gates.append(gate)

        # 7. RAM olcumu
        mem_ok, pss_mb, mem_detail = measure_memory_pss(tools, serial, app_cfg["package_name"])
        max_pss = gates_cfg.get("max_pss_mb")
        pss_pass = mem_ok and (max_pss is None or (pss_mb is not None and pss_mb <= float(max_pss)))
        if pss_mb is not None:
            metrics["total_pss_mb"] = pss_mb
        gates.append(
            GateResult(
                "memory_pss",
                "pass" if pss_pass else "fail",
                f"{mem_detail} (esik={max_pss or 'yok'} MB)",
                {"pss_mb": pss_mb},
            )
        )

        # 8. Logcat + 0 Crash / 0 ANR kapisi
        logcat_res = adb_cmd(tools, serial, ["logcat", "-d"], timeout=45)
        logcat_text = logcat_res.stdout
        (report_dir / "logcat.txt").write_text(logcat_text, encoding="utf-8")

        crashes, perf_lines = analyze_logcat(
            logcat_text, app_cfg["package_name"], gates_cfg.get("perf_log_tag")
        )
        metrics["crash_anr_count"] = len(crashes)
        if perf_lines:
            metrics["perf_log_count"] = len(perf_lines)

        enforce_zero = bool(gates_cfg.get("zero_crash_anr", True))
        crash_pass = (len(crashes) == 0) if enforce_zero else True
        gates.append(
            GateResult(
                "zero_crash_anr",
                "pass" if crash_pass else "fail",
                f"{len(crashes)} crash/ANR bulundu" if crashes else "0 crash / 0 ANR",
            )
        )

    except Exception as exc:
        log(f"HATA: {exc}")
        gates.append(GateResult("pipeline_runtime", "fail", str(exc)))
    finally:
        if not args.keep_emulator:
            shutdown_emulator(tools, serial, emu_proc)

    passed = all(g.status in ("pass", "skip") for g in gates)
    summary = {
        "timestamp": ts,
        "app_name": app_cfg["name"],
        "package_name": app_cfg["package_name"],
        "serial": serial,
        "apk_path": str(apk_path) if apk_path else None,
        "passed": passed,
        "metrics": metrics,
        "gates": [
            {"name": g.name, "status": g.status, "detail": g.detail, "metrics": g.metrics}
            for g in gates
        ],
    }

    (report_dir / "summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (report_dir / "report.md").write_text(render_markdown_report(summary), encoding="utf-8")

    log(f"QA tamamlandi -> {'PASS' if passed else 'FAIL'} | Rapor: {report_dir / 'report.md'}")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
