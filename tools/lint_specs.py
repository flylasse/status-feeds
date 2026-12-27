#!/usr/bin/env python3
"""Check docs/ with the AIUP linter from the copy in vendor/aiup-marketplace.

    python tools/lint_specs.py            errors fail
    python tools/lint_specs.py --strict   warnings fail too
"""
import os
import subprocess
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
linter = os.path.join(root, "vendor", "aiup-marketplace", "aiup-core", "skills", "spec-review", "scripts", "spec_lint.py")
command = [sys.executable, linter, "--docs", os.path.join(root, "docs"), *sys.argv[1:]]
# The copy is read-only, so Python writes no __pycache__ into it.
sys.exit(subprocess.run(command, env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1")).returncode)
