# Multi-App Odoo Tabs (`mz_odoo_tab`)

Chrome-style **multi-tab & browser tab navigation** for **Odoo 18.0 Community & Enterprise** (`LGPL-3` — **Premium App, Now Free!**). Open multiple Odoo apps, forms, lists, and records in tabs inside one browser window. Ready for Odoo.sh & Odoo Apps Store.

> **Version Availability:** Odoo 18.0 (Available Now) | **Odoo 17.0 & 19.0 (Coming Soon)**

**Search Keywords:** `multi tab odoo`, `odoo browser tabs`, `chrome style tabs odoo 18`, `open multiple tabs in odoo`, `odoo vertical tabs`, `odoo pinned tabs`, `odoo tab manager`, `mz_odoo_tab`.

## Key Features
- **Multi-Tab Backend Navigation:** Open, switch, close, close all (keeping pinned/dirty tabs), and open a new Home tab (App List on Community, Home Menu on Enterprise).
- **Ctrl+Click / Ctrl+Shift+Click:** Open internal Odoo links & menus in background or foreground tabs while keeping external/report links native.
- **Pin, Drag & Reorder, Favourite Tabs:** Pin tabs as compact icons, drag-and-drop reorder within pinned/unpinned groups, and save favourites per user.
- **Dynamic `Alt` Keyboard Shortcuts:** Hold `Alt` to reveal unique shortcut badges on each tab and press `Alt+<key>` to jump instantly.
- **Unsaved Draft Safety:** In-memory draft snapshot & restore when switching away from dirty forms, plus amber dirty dot and red save-error dot indicators.
- **Per-User Preferences:** Toggle **Show Browser Tabs** and choose **Tab Bar Position** (`Bottom`, `Top`, `Left Side`, `Right Side`) directly from User Preferences / User Form.
- **Collapsible Floating Pill:** Collapse the tab strip into a draggable pill showing the open tab count.

## Key Design Principles
- Zero edits to Odoo core files (uses `patch()`, OWL 2 services, registries, and QWeb template inheritance).
- Single active action stack inside `ActionContainer`; per-tab state (`url`, `routerState`, `title`, `appId`, `iconData`, `breadcrumbs`, `globalState`, `localState`, `scrollTop`) is saved before switching and restored on return.
- Uses Odoo's `clearUncommittedChanges(env)` before closing tabs so valid forms save and invalid/failing forms stay open without losing input.
