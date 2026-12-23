/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { registry } from "@web/core/registry";

const actionServiceDef = registry.category("services").get("action");

patch(actionServiceDef, {
    start(env) {
        const service = super.start(env);
        const origDoAction = service.doAction.bind(service);
        service.doAction = async (actionRequest, options = {}) => {
            const tabService = env.services.tab;
            const isDialog =
                typeof actionRequest === "object" && actionRequest?.target === "new";
            if (tabService?.state.enabled && !isDialog) {
                tabService.setActiveTabLoading(true);
            }
            try {
                return await origDoAction(actionRequest, options);
            } finally {
                if (tabService?.state.enabled && !isDialog) {
                    tabService.setActiveTabLoading(false);
                }
            }
        };
        return service;
    },
});
