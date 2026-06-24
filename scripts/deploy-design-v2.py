#!/usr/bin/env python3
"""Deploy Mindful Muse 2.0 design system and landing page."""
from pathlib import Path

ROOT = Path("/Users/shimul/Documents/Final/mindful-muse-main")
INDEX = ROOT / "src/index.css"
LANDING = ROOT / "src/pages/Landing.tsx"
V4 = ROOT / "src/pages/Landing.v4.tsx"
TOKENS = ROOT / "src/styles/mm-design-tokens.css"

# Patch index.css — add design tokens import at top (after font imports)
css = INDEX.read_text()
import_line = "@import './styles/mm-design-tokens.css';"
if import_line not in css:
    # Insert after existing @imports, before @tailwind
    if "@tailwind base" in css:
        css = css.replace("@tailwind base", import_line + "\n\n@tailwind base")
    else:
        css = import_line + "\n" + css

# Update primary color to Action Blue #0066cc ≈ hsl(210, 100%, 40%)
css = css.replace("--primary: 224 76% 58%", "--primary: 210 100% 40%")
css = css.replace("--ring: 224 76% 58%", "--ring: 210 100% 40%")

# Remove gradient-primary utility override — add mm-safe primary
if ".gradient-primary" not in css:
    css += """

@layer utilities {
  .gradient-primary {
    background: #0066cc !important;
    background-image: none !important;
  }
}
"""

INDEX.write_text(css)
print("Patched index.css")

# Deploy landing
if V4.exists():
    LANDING.write_text(V4.read_text())
    print("Deployed Landing.v4.tsx → Landing.tsx")

print("Design system deployed. Restart dev server to see changes.")
