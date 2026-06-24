#!/usr/bin/env python3
"""Full design v2 deploy."""
from pathlib import Path
import subprocess

ROOT = Path("/Users/shimul/Documents/Final/mindful-muse-main")

# Run design deploy
subprocess.run(["python3", str(ROOT / "scripts/deploy-design-v2.py")], check=True)

# Patient dashboard
src = ROOT / "src/pages/patient/PatientDashboard.v2.tsx"
dst = ROOT / "src/pages/patient/PatientDashboard.tsx"
if src.exists():
    dst.write_text(src.read_text())
    print("Deployed PatientDashboard.v2")

# Copy DESIGN.md reference
design_src = Path("/Users/shimul/Downloads/DESIGN.md")
if design_src.exists():
    (ROOT / "docs/DESIGN-full-reference.md").write_text(design_src.read_text())
    print("Copied full DESIGN.md reference to docs/")

print("Mindful Muse 2.0 design deployed.")
