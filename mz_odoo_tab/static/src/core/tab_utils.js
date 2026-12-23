/** @odoo-module **/

import { browser } from "@web/core/browser/browser";
import { router } from "@web/core/browser/router";
import { session } from "@web/session";

export const DEFAULT_MAX_TABS = 20;
export const MAX_CLOSED_TABS = 25;
export const HOME_ACTION_TAG = "mz_odoo_tab.home_app_list";

/**
 * Generates a unique lightweight tab ID.
 * @returns {string}
 */
export function generateTabId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return `tab_${crypto.randomUUID()}`;
    }
    return `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns a localStorage key scoped to both database and user ID (T30, T31).
 * @param {number|string} userId
 * @returns {string}
 */
export function getStorageKey(userId) {
    const db = session.db || browser.location.host || "default";
    return `wbt_v1_${encodeURIComponent(db)}_${userId || "anon"}`;
}

/**
 * Detects whether the current backend frame is rendered inside a split-view iframe.
 * @returns {boolean}
 */
export function isSplitViewFrame() {
    try {
        return new URLSearchParams(browser.location.search).get("wbt_split") === "1";
    } catch {
        return false;
    }
}

/**
 * Deep-clones JSON-serializable state safely, dropping unserializable values.
 * @param {any} value
 * @returns {any}
 */
export function cloneSerializable(value) {
    if (value === undefined || value === null) {
        return value;
    }
    try {
        return JSON.parse(JSON.stringify(value));
    } catch {
        return undefined;
    }
}

/**
 * Returns true if the URL points to an internal Odoo backend route (/odoo or /web).
 * Excludes external links, report downloads, POS frontend, and website frontend.
 * @param {string} href
 * @returns {URL|null}
 */
export function parseInternalBackendUrl(href) {
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return null;
    }
    let url;
    try {
        url = new URL(href, browser.location.origin);
    } catch {
        return null;
    }
    if (url.host !== browser.location.host) {
        return null;
    }
    const p = url.pathname;
    const isBackend = p === "/odoo" || p.startsWith("/odoo/") || p === "/web";
    if (!isBackend) {
        return null;
    }
    // Never capture report/download/pos/website URLs as tabs
    if (
        p.startsWith("/odoo/pos") ||
        p.startsWith("/web/content") ||
        p.startsWith("/report/")
    ) {
        return null;
    }
    return url;
}

/**
 * Safely derives a canonical path+search URL from a router state object.
 * @param {object} state
 * @returns {string}
 */
export function safeStateToUrl(state) {
    if (!state) {
        return "/odoo";
    }
    try {
        return router.stateToUrl(state);
    } catch {
        return "/odoo";
    }
}

/**
 * Safely parses a URL string into an Odoo router state object.
 * @param {string} urlStr
 * @returns {object}
 */
export function safeUrlToState(urlStr) {
    try {
        const url = new URL(urlStr, browser.location.origin);
        return router.urlToState(url);
    } catch {
        return {};
    }
}

/**
 * Captures the vertical scroll offset of Odoo's primary scrollable content container.
 * @returns {number}
 */
export function getContentScrollTop() {
    const el = document.querySelector(".o_action_manager .o_content");
    return el ? el.scrollTop : 0;
}

/**
 * Restores the vertical scroll offset of Odoo's primary scrollable content container.
 * @param {number} scrollTop
 */
export function setContentScrollTop(scrollTop) {
    if (!scrollTop) {
        return;
    }
    const apply = () => {
        const el = document.querySelector(".o_action_manager .o_content");
        if (el) {
            el.scrollTop = scrollTop;
        }
    };
    requestAnimationFrame(() => {
        apply();
        // Second frame covers async view rendering completion
        requestAnimationFrame(apply);
    });
}

/**
 * Extracts a concise human-readable tab title from a URL or router state fallback.
 * @param {object} routerState
 * @returns {string}
 */
export function fallbackTitleFromState(routerState) {
    if (!routerState) {
        return "";
    }
    const last = routerState.actionStack?.at(-1);
    if (last?.displayName) {
        return last.displayName;
    }
    if (routerState.model) {
        return routerState.model;
    }
    return "";
}

const FALLBACK_SHORTCUT_KEYS = "abcdefghijklmnopqrstuvwxyz1234567890";

/**
 * Assigns a unique single-character dynamic shortcut (Alt+<key>) to each tab,
 * preferring the first unused alphanumeric character of the tab's title.
 * Example: ["S00038", "Test Product"] -> { id1: "s", id2: "t" }
 * Example: ["S00038", "S00039"] -> { id1: "s", id2: "0" }
 * @param {Array<{id: string, title?: string}>} tabs
 * @returns {Record<string, string>} map of tabId -> lowercase single char key
 */
export function assignTabShortcuts(tabs) {
    const used = new Set();
    const map = {};
    for (const tab of tabs || []) {
        const title = (tab.title || "").toLowerCase();
        const chars = title.replace(/[^a-z0-9]/g, "");
        let chosen = "";
        for (const ch of chars) {
            if (!used.has(ch)) {
                chosen = ch;
                break;
            }
        }
        if (!chosen) {
            for (const ch of FALLBACK_SHORTCUT_KEYS) {
                if (!used.has(ch)) {
                    chosen = ch;
                    break;
                }
            }
        }
        if (chosen) {
            used.add(chosen);
            map[tab.id] = chosen;
        }
    }
    return map;
}
