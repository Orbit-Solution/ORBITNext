#!/usr/bin/env python3
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import argparse
import sys
from pathlib import Path

HASH_HEADER = (
    "# ==============================================================================\n"
    "# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.\n"
    "# Proprietary and confidential. Unauthorized copying or distribution is prohibited.\n"
    "# ==============================================================================\n"
)

BLOCK_HEADER = (
    "/* ============================================================================\n"
    " * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.\n"
    " * Proprietary and confidential. Unauthorized copying or distribution is prohibited.\n"
    " * ============================================================================ */\n"
)

HASH_EXTS = {".py", ".sh", ".yml", ".yaml", ".toml"}
HASH_NAMES = {"Dockerfile", "Makefile"}
BLOCK_EXTS = {".js", ".css", ".ts", ".tsx"}

SKIP_DIRS = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "dist",
    "build",
    "sites",
}


def expected_header(path: Path) -> str | None:
    if path.name in HASH_NAMES or path.name.startswith("Dockerfile") or path.suffix in HASH_EXTS:
        return HASH_HEADER
    if path.suffix in BLOCK_EXTS:
        return BLOCK_HEADER
    return None


def iter_target_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if expected_header(path) is not None:
            files.append(path)
    return files


def has_header(content: str, header: str) -> bool:
    if content.startswith(header):
        return True
    if content.startswith("#!"):
        first_nl = content.find("\n")
        if first_nl != -1 and content[first_nl + 1 :].startswith(header):
            return True
    return False


def insert_header(content: str, header: str) -> str:
    if content.startswith("#!"):
        first_nl = content.find("\n")
        if first_nl == -1:
            return f"{content}\n{header}"
        shebang = content[: first_nl + 1]
        rest = content[first_nl + 1 :].lstrip("\n")
        return f"{shebang}{header}\n{rest}"
    rest = content.lstrip("\n")
    return f"{header}\n{rest}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate or auto-insert OrbitNext file headers.")
    parser.add_argument("--fix", action="store_true", help="Automatically prepend missing headers.")
    parser.add_argument("paths", nargs="*", help="Optional files or directories to check.")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    if args.paths:
        targets: list[Path] = []
        for raw in args.paths:
            p = Path(raw).resolve()
            if p.is_dir():
                targets.extend(iter_target_files(p))
            elif p.is_file() and expected_header(p) is not None:
                targets.append(p)
    else:
        targets = iter_target_files(repo_root)

    missing: list[Path] = []
    fixed = 0

    for file_path in targets:
        header = expected_header(file_path)
        if header is None:
            continue
        content = file_path.read_text(encoding="utf-8")
        if not has_header(content, header):
            if args.fix:
                file_path.write_text(insert_header(content, header), encoding="utf-8")
                fixed += 1
            else:
                missing.append(file_path)

    if args.fix:
        print(f"OrbitNext header check complete: {fixed} file(s) updated.")
        return 0

    if missing:
        print("Missing OrbitNext copyright header in:")
        for p in missing:
            print(f"  - {p.relative_to(repo_root)}")
        print("\nRun `python3 scripts/check_headers.py --fix` to add headers automatically.")
        return 1

    print(f"All {len(targets)} checked source files have valid OrbitNext headers.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
