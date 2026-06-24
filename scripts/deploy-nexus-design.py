#!/usr/bin/env python3
"""
Deploy Nexus UI design system files into production paths.

Copies .nexus / v2 staging files over the live config entrypoints so
Tailwind and global CSS pick up Duplet + Nexus tokens.

Usage:
  python3 scripts/deploy-nexus-design.py
  python3 scripts/deploy-nexus-design.py --dry-run
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

DEPLOYMENTS: list[tuple[Path, Path]] = [
    (ROOT / "tailwind.config.nexus.ts", ROOT / "tailwind.config.ts"),
    (ROOT / "src/index.nexus.css", ROOT / "src/index.css"),
]

MAIN_TSX = ROOT / "src/main.tsx"
MAIN_IMPORT_NEXUS = 'import "./index.nexus.css";'
MAIN_IMPORT_DEFAULT = 'import "./index.css";'


def copy_pair(src: Path, dst: Path, dry_run: bool) -> None:
    if not src.exists():
        print(f"SKIP (missing source): {src.relative_to(ROOT)}")
        return
    rel_src = src.relative_to(ROOT)
    rel_dst = dst.relative_to(ROOT)
    if dry_run:
        print(f"DRY-RUN: {rel_src} -> {rel_dst}")
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    print(f"OK: {rel_src} -> {rel_dst}")


def ensure_main_imports_index_css(dry_run: bool) -> None:
    if not MAIN_TSX.exists():
        print("SKIP: src/main.tsx not found")
        return
    text = MAIN_TSX.read_text(encoding="utf-8")
    if MAIN_IMPORT_DEFAULT in text:
        print("OK: main.tsx already imports index.css")
        return
    if MAIN_IMPORT_NEXUS in text:
        new_text = text.replace(MAIN_IMPORT_NEXUS, MAIN_IMPORT_DEFAULT)
        if dry_run:
            print("DRY-RUN: main.tsx would switch index.nexus.css -> index.css")
            return
        MAIN_TSX.write_text(new_text, encoding="utf-8")
        print("OK: main.tsx now imports index.css")
        return
    print("WARN: main.tsx does not import index.css or index.nexus.css — no change")


def main() -> int:
    parser = argparse.ArgumentParser(description="Deploy Nexus design staging files")
    parser.add_argument("--dry-run", action="store_true", help="Print actions without writing")
    args = parser.parse_args()

    print(f"Mindful Muse Nexus deploy — root: {ROOT}")
    for src, dst in DEPLOYMENTS:
        copy_pair(src, dst, args.dry_run)

    ensure_main_imports_index_css(args.dry_run)

    print("\nDone. Restart dev server: npm run dev")
    return 0


if __name__ == "__main__":
    sys.exit(main())
