#!/usr/bin/env python3
"""Add send-clinical-alert route to server/index.ts"""
from pathlib import Path

TARGET = Path("/Users/shimul/Documents/Final/mindful-muse-main/server/index.ts")
text = TARGET.read_text()

import_line = 'import { handleSendClinicalAlert } from "./routes/sendClinicalAlert.js";'
route_block = '''
app.post("/functions/v1/send-clinical-alert", handleSendClinicalAlert);
'''

if import_line not in text:
    # Add import after other imports
    anchor = 'import { sendWellnessAlert } from "./lib/wellnessEmail";'
    if anchor in text:
        text = text.replace(anchor, anchor + "\n" + import_line)
    else:
        text = import_line + "\n" + text

if 'send-clinical-alert' not in text:
    anchor = 'app.post("/functions/v1/send-risk-alert"'
    idx = text.find(anchor)
    if idx == -1:
        raise SystemExit("Could not find send-risk-alert route")
    # Find end of that handler block - insert after closing });
    # Simpler: append before app.listen
    listen = "app.listen("
    if listen in text:
        text = text.replace(listen, route_block + "\n" + listen)
    else:
        text += route_block

TARGET.write_text(text)
print("Patched server/index.ts")
