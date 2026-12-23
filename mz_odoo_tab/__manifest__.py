# -*- coding: utf-8 -*-
{
    "name": "Multi-App Odoo Tabs",
    "version": "18.0.1.0.2",
    "category": "Productivity/Tools",
    "summary": "Odoo multi tab & Chrome-style browser tabs for Odoo 18 Community & Enterprise — open multiple Odoo apps & screens in tabs",
    "description": """
Multi-App Odoo Tabs adds Chrome-style browser tabs and multi-tab navigation to
the Odoo 18 backend (Community & Enterprise, Odoo.sh ready).

Open multiple Odoo apps, records, lists, and forms in tabs inside one single
browser window — switch instantly between Sales, Purchase, Accounting, CRM,
Inventory, Contacts, and Projects without losing filters, group-by, pager,
breadcrumbs, unsaved drafts, or scroll position.

Key SEO & Feature Highlights:
- Multi-tab Odoo backend navigation (open multiple tabs in Odoo 18)
- Chrome-style browser tabs with Ctrl+Click & Ctrl+Shift+Click support
- Pin tabs, drag-and-drop reorder, favourite tabs, and middle-click close
- Dynamic Alt+Key keyboard shortcuts to switch tabs quickly
- Unsaved draft snapshot & restore with dirty / save-error dot indicators
- Per-user Preferences: Show/Hide Browser Tabs & 4 dock positions (Top, Bottom, Left Side, Right Side)
- Collapsible draggable floating pill for maximum screen space
- Compatible with Odoo 18.0 Community & Enterprise (Odoo 17.0 & 19.0 coming soon)
    """,
    "author": "MineZero",
    "license": "LGPL-3",
    # "license": "OPL-1",
    # "price": 19.00,
    # "currency": "USD",
    "depends": ["web"],
    "images": ["static/description/banner.png"],
    "data": [
        "views/res_users_views.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "mz_odoo_tab/static/src/core/tab_utils.js",
            "mz_odoo_tab/static/src/services/tab_service.js",
            "mz_odoo_tab/static/src/components/tab_home/tab_home.js",
            "mz_odoo_tab/static/src/components/tab_home/tab_home.xml",
            "mz_odoo_tab/static/src/components/tab_error_view/tab_error_view.js",
            "mz_odoo_tab/static/src/components/tab_error_view/tab_error_view.xml",
            "mz_odoo_tab/static/src/components/tab_item/tab_item.js",
            "mz_odoo_tab/static/src/components/tab_item/tab_item.xml",
            "mz_odoo_tab/static/src/components/tab_item/tab_item.scss",
            "mz_odoo_tab/static/src/components/tab_bar/tab_bar.js",
            "mz_odoo_tab/static/src/components/tab_bar/tab_bar.xml",
            "mz_odoo_tab/static/src/components/tab_bar/tab_bar.scss",
            "mz_odoo_tab/static/src/patches/form_controller_patch.js",
            "mz_odoo_tab/static/src/patches/menu_service_patch.js",
            "mz_odoo_tab/static/src/patches/action_service_patch.js",
            "mz_odoo_tab/static/src/patches/webclient_patch.js",
            "mz_odoo_tab/static/src/xml/webclient_inherit.xml",
        ],
        "web.assets_unit_tests": [
            "mz_odoo_tab/static/tests/tab_service.test.js",
        ],
        "web.assets_tests": [
            "mz_odoo_tab/static/tests/tours/mz_odoo_tab_phase1_tour.js",
        ],
    },
    "installable": True,
    "application": False,
    "auto_install": False,
}
