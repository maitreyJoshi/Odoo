/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { registry } from "@web/core/registry";

const menuServiceDef = registry.category("services").get("menu");

patch(menuServiceDef, {
    async start(env) {
        const service = await super.start(env);
        const origSelectMenu = service.selectMenu.bind(service);
        service.selectMenu = async (menu) => {
            const tabService = env.services.tab;
            if (tabService?.state.enabled) {
                tabService.setActiveTabLoading(true);
            }
            try {
                return await origSelectMenu(menu);
            } finally {
                if (tabService?.state.enabled) {
                    tabService.setActiveTabLoading(false);
                    tabService.syncFromCurrentController();
                }
            }
        };
        return service;
    },
});
