/** @odoo-module **/

import { useState } from "@odoo/owl";
import { useBus, useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { WebClient } from "@web/webclient/webclient";
import { TabBar } from "../components/tab_bar/tab_bar";
import { parseInternalBackendUrl } from "../core/tab_utils";

patch(WebClient.prototype, {
    setup() {
        super.setup();
        this.tabService = useService("tab");
        this.tabState = useState(this.tabService.state);
        this.tabService.ensureInitialTab();

        if (this.tabState.isSplitFrame) {
            document.body.classList.add("o_wbt_split_frame");
        }

        useBus(this.env.bus, "ACTION_MANAGER:UI-UPDATED", ({ detail: mode }) => {
            if (mode !== "new" && this.tabState.enabled) {
                this.tabService.syncFromCurrentController();
            }
        });
    },

    get TabBarComponent() {
        return TabBar;
    },

    get showTabBar() {
        return (
            Boolean(this.tabState?.showTabs) &&
            !this.tabState.isSplitFrame &&
            !this.state.fullscreen
        );
    },

    /**
     * Intercepts Ctrl+click / Ctrl+Shift+click on internal Odoo links/menus
     * so they open inside Odoo tabs instead of native browser tabs (F05, F06, T02).
     * External links, report links, and target="_blank" retain native behavior (T40).
     * @param {MouseEvent} ev
     */
    onGlobalClick(ev) {
        if (
            this.tabService?.state.enabled &&
            (ev.ctrlKey || ev.metaKey) &&
            !ev.target.isContentEditable
        ) {
            const anchor =
                ev.target instanceof HTMLAnchorElement && ev.target.href
                    ? ev.target
                    : ev.target instanceof HTMLElement
                      ? ev.target.closest("a[href]:not([href=''])")
                      : null;
            if (anchor && anchor.target !== "_blank") {
                const parsed = parseInternalBackendUrl(anchor.href);
                if (parsed) {
                    ev.preventDefault();
                    ev.stopImmediatePropagation();
                    const appIdAttr = anchor.dataset.section || anchor.closest("[data-section]")?.dataset.section;
                    const title = anchor.textContent?.trim() || "";
                    this.tabService.openInNewTab(parsed.pathname + parsed.search, {
                        switchTo: Boolean(ev.shiftKey),
                        title,
                        appId: appIdAttr ? Number(appIdAttr) : null,
                    });
                    return;
                }
            }
        }
        return super.onGlobalClick(ev);
    },
});
