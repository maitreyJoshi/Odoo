/** @odoo-module **/

import { describe, expect, test } from "@odoo/hoot";
import {
    assignTabShortcuts,
    cloneSerializable,
    generateTabId,
    getStorageKey,
    parseInternalBackendUrl,
} from "@mz_odoo_tab/core/tab_utils";

describe("mz_odoo_tab: tab_utils", () => {
    test("generateTabId returns unique tab_ prefixed strings", () => {
        const a = generateTabId();
        const b = generateTabId();
        expect(a.startsWith("tab_")).toBe(true);
        expect(b.startsWith("tab_")).toBe(true);
        expect(a).not.toBe(b);
    });

    test("getStorageKey scopes by user id", () => {
        const k1 = getStorageKey(1);
        const k2 = getStorageKey(2);
        expect(k1).not.toBe(k2);
        expect(k1.endsWith("_1")).toBe(true);
        expect(k2.endsWith("_2")).toBe(true);
    });

    test("cloneSerializable handles plain objects and drops circular refs", () => {
        const ok = cloneSerializable({ a: 1, b: ["x"] });
        expect(ok).toEqual({ a: 1, b: ["x"] });

        const circular = {};
        circular.self = circular;
        expect(cloneSerializable(circular)).toBe(undefined);
    });

    test("parseInternalBackendUrl accepts /odoo backend URLs and rejects external/report URLs", () => {
        expect(parseInternalBackendUrl("/odoo/sales/12")).not.toBe(null);
        expect(parseInternalBackendUrl("/web#action=1")).not.toBe(null);
        expect(parseInternalBackendUrl("https://example.com/odoo")).toBe(null);
        expect(parseInternalBackendUrl("/report/pdf/sale.report_saleorder/1")).toBe(null);
        expect(parseInternalBackendUrl("/web/content/123")).toBe(null);
        expect(parseInternalBackendUrl("#anchor")).toBe(null);
    });

    test("assignTabShortcuts picks first unused alphanumeric character per tab", () => {
        const res = assignTabShortcuts([
            { id: "t1", title: "S00038" },
            { id: "t2", title: "Test Product" },
            { id: "t3", title: "S00039" },
        ]);
        expect(res).toEqual({
            t1: "s",
            t2: "t",
            t3: "0",
        });
    });
});
