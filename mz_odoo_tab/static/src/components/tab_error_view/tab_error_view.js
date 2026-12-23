/** @odoo-module **/

import { Component } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { standardActionServiceProps } from "@web/webclient/actions/action_service";

export class TabErrorView extends Component {
    static template = "mz_odoo_tab.TabErrorView";
    static props = { ...standardActionServiceProps };

    setup() {
        this.tabService = useService("tab");
    }

    get params() {
        return this.props.action?.params || {};
    }

    get errorTitle() {
        return this.params.errorTitle || "Unable to Open Tab";
    }

    get errorMessage() {
        return this.params.errorMessage || "This screen could not be loaded.";
    }

    get errorType() {
        return this.params.errorType || "error";
    }

    async onCloseTab() {
        const tabId = this.params.tabId || this.tabService.state.activeTabId;
        if (tabId) {
            await this.tabService.closeTab(tabId);
        }
    }
}

registry.category("actions").add("mz_odoo_tab.error_view", TabErrorView);
