/** @odoo-module **/

import { Component } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { standardActionServiceProps } from "@web/webclient/actions/action_service";
import { HOME_ACTION_TAG } from "../../core/tab_utils";

export class TabHome extends Component {
    static template = "mz_odoo_tab.TabHome";
    static props = { ...standardActionServiceProps };

    setup() {
        this.menuService = useService("menu");
        this.tabService = useService("tab");
    }

    get apps() {
        return this.menuService.getApps();
    }

    async onAppClick(app, ev) {
        if (ev.ctrlKey || ev.metaKey) {
            ev.preventDefault();
            const href = `/odoo/${app.actionPath || "action-" + app.actionID}`;
            await this.tabService.openInNewTab(href, {
                switchTo: Boolean(ev.shiftKey),
                title: app.name,
                appId: app.id,
            });
            return;
        }
        await this.menuService.selectMenu(app);
    }
}

registry.category("actions").add(HOME_ACTION_TAG, TabHome);
