# -*- coding: utf-8 -*-
{
    "name": "Multi App Odoo Tabs",
    "version": "18.0.1.0.0",
    "category": "Productivity/Tools",
    "summary": "Chrome-style multi-tab backend navigation for Odoo 18 Community & Enterprise",
    "description": """
Adds Chrome-style browser tabs to the Odoo backend so users can keep multiple
screens open and switch between them without losing filters, group-by, pager,
breadcrumbs, unsaved drafts, or scroll position.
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
