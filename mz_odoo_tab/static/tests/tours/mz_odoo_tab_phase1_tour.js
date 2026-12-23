/** @odoo-module **/

import { registry } from "@web/core/registry";

registry.category("web_tour.tours").add("mz_odoo_tab_phase1_tour", {
    url: "/odoo",
    steps: () => [
        {
            content: "Tab bar is visible below the navbar",
            trigger: ".o_wbt_bar",
        },
        {
            content: "Open a new tab via the plus button (T01)",
            trigger: ".o_wbt_new_tab_btn",
            run: "click",
        },
        {
            content: "App list home grid renders inside the new tab",
            trigger: ".o_wbt_home",
        },
        {
            content: "Two tabs are now present in the strip",
            trigger: ".o_wbt_tab:nth-of-type(2)",
        },
        {
            content: "Close the active second tab",
            trigger: ".o_wbt_tab_active .o_wbt_tab_close",
            run: "click",
        },
        {
            content: "Close the only remaining tab (T08)",
            trigger: ".o_wbt_tab_active .o_wbt_tab_close",
            run: "click",
        },
        {
            content: "A fresh home tab automatically appears",
            trigger: ".o_wbt_tab_active",
        },
    ],
});
