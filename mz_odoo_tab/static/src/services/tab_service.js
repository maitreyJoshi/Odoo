/** @odoo-module **/

import { reactive } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { router } from "@web/core/browser/router";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { session } from "@web/session";
import { user } from "@web/core/user";
import { clearUncommittedChanges } from "@web/webclient/actions/action_service";
import {
    DEFAULT_MAX_TABS,
    HOME_ACTION_TAG,
    MAX_CLOSED_TABS,
    cloneSerializable,
    fallbackTitleFromState,
    generateTabId,
    getContentScrollTop,
    getStorageKey,
    isSplitViewFrame,
    safeStateToUrl,
    safeUrlToState,
    setContentScrollTop,
} from "../core/tab_utils";

function makeTabObject(overrides = {}) {
    return {
        id: generateTabId(),
        url: "/odoo",
        routerState: {},
        title: _t("Home"),
        appId: null,
        appName: "",
        iconData: null,
        iconClass: "oi oi-apps",
        viewType: "",
        breadcrumbs: [],
        globalState: null,
        localState: null,
        scrollTop: 0,
        isPinned: false,
        isLocked: false,
        isMuted: false,
        isFavorite: false,
        isDirty: false,
        hasSaveError: false,
        isLoading: false,
        isHome: false,
        errorState: null,
        groupId: null,
        lastAccessedAt: Date.now(),
        ...overrides,
    };
}

function serializeTabForCache(tab) {
    return {
        id: tab.id,
        url: tab.url,
        routerState: cloneSerializable(tab.routerState) || {},
        title: tab.title,
        appId: tab.appId,
        appName: tab.appName,
        iconData: tab.iconData,
        iconClass: tab.iconClass,
        viewType: tab.viewType,
        breadcrumbs: cloneSerializable(tab.breadcrumbs) || [],
        globalState: cloneSerializable(tab.globalState),
        scrollTop: tab.scrollTop || 0,
        isPinned: Boolean(tab.isPinned),
        isLocked: Boolean(tab.isLocked),
        isMuted: Boolean(tab.isMuted),
        isFavorite: Boolean(tab.isFavorite),
        isHome: Boolean(tab.isHome),
        groupId: tab.groupId || null,
        lastAccessedAt: tab.lastAccessedAt || Date.now(),
    };
}

function normalizeTabUrl(urlStr) {
    if (!urlStr) {
        return "/odoo";
    }
    try {
        const u = new URL(urlStr, browser.location.origin);
        let p = u.pathname;
        if (p.length > 1 && p.endsWith("/")) {
            p = p.slice(0, -1);
        }
        return p + u.search;
    } catch {
        return urlStr;
    }
}

export const tabService = {
    dependencies: ["action", "menu", "notification", "title"],

    start(env, { action: actionService, menu: menuService, notification }) {
        const isSplitFrame = isSplitViewFrame();
        let switchSeq = 0;
        let isRestoring = false;
        let persistTimer = null;

        // Live in-memory references (never serialized to localStorage)
        let activeFormController = null;
        const draftSnapshots = new Map();

        const initialShowTabs =
            session.wbt_show_tabs !== undefined ? Boolean(session.wbt_show_tabs) : true;
        const validPositions = ["bottom", "top", "left", "right"];
        const initialPosition = validPositions.includes(session.wbt_position)
            ? session.wbt_position
            : "bottom";

        const state = reactive({
            enabled: !isSplitFrame && initialShowTabs,
            showTabs: initialShowTabs,
            position: initialPosition,
            isSplitFrame,
            collapsed: false,
            maxTabs: DEFAULT_MAX_TABS,
            tabs: [],
            activeTabId: null,
            closedTabs: [],
            favorites: [],
        });

        function _syncBodyPositionClasses() {
            const cls = document.body.classList;
            cls.remove("o_wbt_pos_bottom", "o_wbt_pos_top", "o_wbt_pos_left", "o_wbt_pos_right", "o_wbt_collapsed");
            if (!isSplitFrame && state.showTabs) {
                cls.add(`o_wbt_pos_${state.position}`);
                if (state.collapsed) {
                    cls.add("o_wbt_collapsed");
                }
            }
        }
        _syncBodyPositionClasses();

        function applyUserPreferences({ showTabs, position } = {}) {
            if (showTabs !== undefined) {
                state.showTabs = Boolean(showTabs);
                state.enabled = !isSplitFrame && state.showTabs;
            }
            if (position && validPositions.includes(position)) {
                state.position = position;
            }
            _syncBodyPositionClasses();
            if (state.enabled) {
                ensureInitialTab();
            }
        }

        function getActiveTab() {
            return state.tabs.find((t) => t.id === state.activeTabId) || null;
        }

        function getTabById(tabId) {
            return state.tabs.find((t) => t.id === tabId) || null;
        }

        function _storageKey() {
            return getStorageKey(user.userId);
        }

        function _favStorageKey() {
            return `${_storageKey()}_favs`;
        }

        function _isHomeMenuVisible() {
            const hm = env.services.home_menu;
            if (hm && "hasHomeMenu" in hm && hm.hasHomeMenu) {
                return true;
            }
            const el = document.querySelector(".o_home_menu");
            return Boolean(el && el.offsetParent !== null);
        }

        function _schedulePersist() {
            if (!state.enabled) {
                return;
            }
            if (persistTimer) {
                browser.clearTimeout(persistTimer);
            }
            persistTimer = browser.setTimeout(() => {
                persistTimer = null;
                try {
                    const payload = {
                        version: 1,
                        collapsed: Boolean(state.collapsed),
                        activeTabId: state.activeTabId,
                        tabs: state.tabs.map(serializeTabForCache),
                        closedTabs: state.closedTabs.slice(0, MAX_CLOSED_TABS),
                        updatedAt: Date.now(),
                    };
                    browser.localStorage.setItem(_storageKey(), JSON.stringify(payload));
                    browser.localStorage.setItem(_favStorageKey(), JSON.stringify(state.favorites));
                } catch {
                    // Ignore quota / storage errors gracefully
                }
            }, 150);
        }

        function _loadFromCache() {
            try {
                const rawFavs = browser.localStorage.getItem(_favStorageKey());
                if (rawFavs) {
                    const parsedFavs = JSON.parse(rawFavs);
                    if (Array.isArray(parsedFavs)) {
                        state.favorites = parsedFavs;
                    }
                }
            } catch {
                state.favorites = [];
            }
            try {
                const raw = browser.localStorage.getItem(_storageKey());
                if (!raw) {
                    return null;
                }
                const parsed = JSON.parse(raw);
                if (!parsed || !Array.isArray(parsed.tabs)) {
                    return null;
                }
                if (typeof parsed.collapsed === "boolean") {
                    state.collapsed = parsed.collapsed;
                    _syncBodyPositionClasses();
                }
                return parsed;
            } catch {
                try {
                    browser.localStorage.removeItem(_storageKey());
                } catch {
                    // ignore
                }
                return null;
            }
        }

        function _canOpenAnotherTab() {
            if (state.tabs.length >= state.maxTabs) {
                notification.add(
                    _t("Maximum of %s tabs reached. Close a tab to open a new one.", state.maxTabs),
                    { type: "warning" }
                );
                return false;
            }
            return true;
        }

        function _getAppInfo(appId) {
            if (!appId) {
                return { appId: null, appName: "", iconData: null, iconClass: "oi oi-apps" };
            }
            const app = menuService.getMenu(appId);
            if (!app) {
                return { appId, appName: "", iconData: null, iconClass: "oi oi-apps" };
            }
            return {
                appId: app.id,
                appName: app.name || "",
                iconData: app.webIconData || null,
                iconClass: "oi oi-apps",
            };
        }

        function _isUrlFavorite(url) {
            const norm = normalizeTabUrl(url);
            return state.favorites.some((f) => normalizeTabUrl(f.url) === norm);
        }

        /**
         * Registers the currently mounted FormController so unsaved drafts
         * can be preserved across tab switches without forcing a save.
         */
        function registerFormController(controller) {
            activeFormController = controller;
        }

        function unregisterFormController(controller) {
            if (activeFormController === controller) {
                activeFormController = null;
            }
        }

        /**
         * Captures pure JSON-serializable unsaved form edits (scalars, many2one tuples,
         * and x2many command arrays) so NO live Record/StaticList/ORM references from a
         * destroyed FormController ever leak across tab switches.
         */
        function _extractM2oDisplays(record) {
            const m2o = {};
            for (const [fieldName, value] of Object.entries(record._changes || {})) {
                const field = record.fields?.[fieldName];
                if (field?.type === "many2one") {
                    if (Array.isArray(value) && value.length >= 2) {
                        m2o[fieldName] = [value[0], value[1]];
                    } else if (value === false) {
                        m2o[fieldName] = false;
                    }
                }
            }
            return m2o;
        }

        function _hasUnsavedDraft(root) {
            if (!root) {
                return false;
            }
            if (root.dirty) {
                return true;
            }
            if (root._changes && Object.keys(root._changes).length > 0) {
                return true;
            }
            for (const [fieldName, val] of Object.entries(root.data || {})) {
                const field = root.fields?.[fieldName];
                if (field && (field.type === "one2many" || field.type === "many2many")) {
                    if (val?.editedRecord || val?._commands?.length > 0) {
                        return true;
                    }
                    if (root.isNew && val?.records?.length > 0) {
                        return true;
                    }
                }
            }
            return false;
        }

        function _captureDraftIfDirty(tab) {
            if (!tab || !activeFormController?.model?.root) {
                return false;
            }
            const root = activeFormController.model.root;
            if (!_hasUnsavedDraft(root)) {
                draftSnapshots.delete(tab.id);
                tab.isDirty = false;
                return false;
            }
            const serverChanges = {};
            const m2oChanges = _extractM2oDisplays(root);
            const x2mCommands = {};
            const x2mM2oDisplays = {};

            const fieldKeys = new Set([
                ...Object.keys(root._changes || {}),
                ...Object.keys(root.data || {}).filter((k) => {
                    const f = root.fields?.[k];
                    if (!f || (f.type !== "one2many" && f.type !== "many2many")) {
                        return false;
                    }
                    const v = root.data[k];
                    return Boolean(
                        v && (v._commands?.length > 0 || (root.isNew && v.records?.length > 0))
                    );
                }),
            ]);

            for (const fieldName of fieldKeys) {
                const field = root.fields?.[fieldName];
                if (!field || fieldName === "id" || field.relatedPropertyField) {
                    continue;
                }
                const value =
                    fieldName in (root._changes || {}) ? root._changes[fieldName] : root.data[fieldName];
                if (field.type === "one2many" || field.type === "many2many") {
                    if (value && typeof value._getCommands === "function") {
                        const rawCmds = value._getCommands({ withReadonly: true }) || [];
                        const cleanedCmds = [];
                        const lineDisplays = {};
                        for (const cmd of rawCmds) {
                            const cloned = cloneSerializable(cmd);
                            if (cloned) {
                                cleanedCmds.push(cloned);
                            }
                            if ((cmd[0] === 0 || cmd[0] === 1) && value._cache?.[cmd[1]]) {
                                lineDisplays[cmd[1]] = _extractM2oDisplays(value._cache[cmd[1]]);
                            }
                        }
                        if (cleanedCmds.length) {
                            x2mCommands[fieldName] = cleanedCmds;
                            x2mM2oDisplays[fieldName] = lineDisplays;
                        }
                    }
                } else if (field.type === "many2one") {
                    continue;
                } else {
                    try {
                        serverChanges[fieldName] = cloneSerializable(
                            root._formatServerValue(field.type, value)
                        );
                    } catch {
                        // Skip unserializable transient field
                    }
                }
            }

            draftSnapshots.set(tab.id, {
                resModel: root.resModel,
                resId: root.resId || false,
                isNew: Boolean(root.isNew),
                serverChanges: cloneSerializable(serverChanges) || {},
                m2oChanges: cloneSerializable(m2oChanges) || {},
                x2mCommands,
                x2mM2oDisplays,
                dirty: true,
            });
            tab.isDirty = true;
            activeFormController._wbtSuspendSave = true;
            return true;
        }

        /**
         * Consumes a previously captured draft snapshot when returning to a tab.
         */
        function consumeDraftSnapshot(tabId, resModel, resId) {
            const id = tabId || state.activeTabId;
            if (!id || !draftSnapshots.has(id)) {
                return null;
            }
            const snap = draftSnapshots.get(id);
            const normalizedResId = resId || false;
            if (snap.resModel !== resModel || snap.resId !== normalizedResId) {
                return null;
            }
            draftSnapshots.delete(id);
            return snap;
        }

        function _findExistingTabByUrl(urlStr) {
            const norm = normalizeTabUrl(urlStr);
            if (norm === "/odoo") {
                return state.tabs.find((t) => t.isHome) || null;
            }
            return state.tabs.find((t) => !t.isHome && normalizeTabUrl(t.url) === norm) || null;
        }

        /**
         * Captures the currently mounted controller's state into the active tab.
         */
        function captureActiveTabState() {
            const tab = getActiveTab();
            if (!tab || tab.errorState) {
                return;
            }
            _captureDraftIfDirty(tab);

            const controller = actionService.currentController;
            if (!controller) {
                return;
            }
            if (controller.action?.tag === HOME_ACTION_TAG || _isHomeMenuVisible()) {
                tab.isHome = true;
                tab.title = _t("Home");
                tab.appId = null;
                tab.appName = "";
                tab.iconData = null;
                tab.iconClass = "oi oi-apps";
                tab.url = "/odoo";
                tab.routerState = {};
                tab.breadcrumbs = [];
                tab.globalState = null;
                tab.localState = null;
                tab.scrollTop = 0;
                tab.isFavorite = _isUrlFavorite("/odoo");
                return;
            }
            tab.isHome = false;
            if (controller.state) {
                tab.routerState = cloneSerializable(controller.state) || {};
                tab.url = normalizeTabUrl(safeStateToUrl(tab.routerState));
            }
            const displayName =
                controller.displayName ||
                controller.config?.getDisplayName?.() ||
                fallbackTitleFromState(tab.routerState);
            if (displayName) {
                tab.title = displayName;
            }
            tab.viewType = controller.props?.type || controller.view?.type || "";
            if (controller.config?.breadcrumbs) {
                tab.breadcrumbs = controller.config.breadcrumbs
                    .filter(Boolean)
                    .map((b) => ({ name: b.name || "", url: b.url || "" }));
            }
            if (typeof controller.getGlobalState === "function") {
                const gs = cloneSerializable(controller.getGlobalState());
                if (gs && Object.keys(gs).length) {
                    tab.globalState = gs;
                }
            }
            if (typeof controller.getLocalState === "function") {
                const ls = cloneSerializable(controller.getLocalState());
                if (ls && Object.keys(ls).length) {
                    tab.localState = ls;
                }
            }
            tab.scrollTop = getContentScrollTop();
            const currentApp = menuService.getCurrentApp();
            if (currentApp) {
                const info = _getAppInfo(currentApp.id);
                tab.appId = info.appId;
                tab.appName = info.appName;
                tab.iconData = info.iconData;
            }
            tab.isFavorite = _isUrlFavorite(tab.url);
            _schedulePersist();
        }

        /**
         * Syncs the active tab metadata from the currently mounted controller.
         */
        function syncFromCurrentController() {
            if (!state.enabled || isRestoring) {
                return;
            }
            if (!state.tabs.length) {
                const initialUrl = normalizeTabUrl(browser.location.pathname + browser.location.search);
                const initialState = cloneSerializable(router.current) || {};
                const onHome = _isHomeMenuVisible() || (initialUrl === "/odoo" && !Object.keys(initialState).length);
                const tab = makeTabObject({
                    url: onHome ? "/odoo" : initialUrl,
                    routerState: onHome ? {} : initialState,
                    title: onHome ? _t("Home") : fallbackTitleFromState(initialState) || _t("New Tab"),
                    isHome: onHome,
                    isFavorite: _isUrlFavorite(onHome ? "/odoo" : initialUrl),
                });
                state.tabs.push(tab);
                state.activeTabId = tab.id;
            }
            const tab = getActiveTab();
            if (!tab) {
                return;
            }
            const controller = actionService.currentController;
            tab.isLoading = false;
            tab.errorState = null;

            if (controller?.action?.tag === HOME_ACTION_TAG || _isHomeMenuVisible()) {
                tab.isHome = true;
                tab.title = _t("Home");
                tab.appId = null;
                tab.appName = "";
                tab.iconData = null;
                tab.iconClass = "oi oi-apps";
                tab.url = "/odoo";
                tab.breadcrumbs = [];
                tab.isFavorite = _isUrlFavorite("/odoo");
                _schedulePersist();
                return;
            }
            if (!controller) {
                return;
            }

            tab.isHome = false;
            if (controller.state) {
                tab.routerState = cloneSerializable(controller.state) || {};
                tab.url = normalizeTabUrl(safeStateToUrl(tab.routerState));
            }
            const displayName =
                controller.displayName ||
                controller.config?.getDisplayName?.() ||
                fallbackTitleFromState(tab.routerState);
            if (displayName) {
                tab.title = displayName;
            }
            tab.viewType = controller.props?.type || controller.view?.type || "";
            if (controller.config?.breadcrumbs) {
                tab.breadcrumbs = controller.config.breadcrumbs
                    .filter(Boolean)
                    .map((b) => ({ name: b.name || "", url: b.url || "" }));
            }
            const currentApp = menuService.getCurrentApp();
            if (currentApp) {
                const info = _getAppInfo(currentApp.id);
                tab.appId = info.appId;
                tab.appName = info.appName;
                tab.iconData = info.iconData;
            }
            tab.isFavorite = _isUrlFavorite(tab.url);
            tab.isDirty = draftSnapshots.has(tab.id) || tab.isDirty;
            _schedulePersist();
        }

        function updateActiveTabTitle(displayName) {
            if (!state.enabled || !displayName) {
                return;
            }
            const tab = getActiveTab();
            if (tab && !tab.isHome) {
                tab.title = displayName;
                _schedulePersist();
            }
        }

        function setActiveTabLoading(loading) {
            const tab = getActiveTab();
            if (tab) {
                tab.isLoading = Boolean(loading);
            }
        }

        function setActiveTabSaveError(hasError) {
            const tab = getActiveTab();
            if (tab) {
                tab.hasSaveError = Boolean(hasError);
                tab.isDirty = Boolean(hasError) || tab.isDirty;
            }
        }

        function setActiveTabDirty(isDirty) {
            const tab = getActiveTab();
            if (tab) {
                tab.isDirty = Boolean(isDirty);
                if (!isDirty) {
                    tab.hasSaveError = false;
                    draftSnapshots.delete(tab.id);
                }
            }
        }

        function toggleCollapsed() {
            state.collapsed = !state.collapsed;
            _syncBodyPositionClasses();
            _schedulePersist();
        }

        /**
         * Pins or unpins a tab (F09, T19).
         * Pinned tabs move to the left, shrink to icon-only, and survive Close All.
         */
        function togglePinTab(tabId) {
            const idx = state.tabs.findIndex((t) => t.id === (tabId || state.activeTabId));
            if (idx === -1) {
                return;
            }
            const tab = state.tabs[idx];
            const nextPinned = !tab.isPinned;
            tab.isPinned = nextPinned;

            // Remove and reinsert at the pinned/unpinned boundary
            state.tabs.splice(idx, 1);
            let insertAt = 0;
            while (insertAt < state.tabs.length && state.tabs[insertAt].isPinned) {
                insertAt++;
            }
            state.tabs.splice(insertAt, 0, tab);
            _schedulePersist();
        }

        /**
         * Reorders tabs by moving sourceId to targetId's position (F08, T17).
         * Keeps pinned tabs grouped on the left and unpinned tabs on the right.
         */
        function reorderTab(sourceId, targetId) {
            if (!sourceId || !targetId || sourceId === targetId) {
                return false;
            }
            const srcIdx = state.tabs.findIndex((t) => t.id === sourceId);
            const tgtIdx = state.tabs.findIndex((t) => t.id === targetId);
            if (srcIdx === -1 || tgtIdx === -1) {
                return false;
            }
            const srcTab = state.tabs[srcIdx];
            const tgtTab = state.tabs[tgtIdx];
            // Keep pinned and unpinned groups separated
            if (Boolean(srcTab.isPinned) !== Boolean(tgtTab.isPinned)) {
                return false;
            }
            const [moved] = state.tabs.splice(srcIdx, 1);
            state.tabs.splice(tgtIdx, 0, moved);
            _schedulePersist();
            return true;
        }

        /**
         * Restores a previous tab order snapshot (used when Esc cancels a drag, T18).
         */
        function restoreTabsOrder(orderedIds) {
            if (!Array.isArray(orderedIds) || !orderedIds.length) {
                return;
            }
            const byId = new Map(state.tabs.map((t) => [t.id, t]));
            const next = [];
            for (const id of orderedIds) {
                if (byId.has(id)) {
                    next.push(byId.get(id));
                    byId.delete(id);
                }
            }
            for (const leftover of byId.values()) {
                next.push(leftover);
            }
            state.tabs.splice(0, state.tabs.length, ...next);
            _schedulePersist();
        }

        function toggleFavorite(tabId) {
            const tab = getTabById(tabId || state.activeTabId);
            if (!tab) {
                return;
            }
            const norm = normalizeTabUrl(tab.url);
            const idx = state.favorites.findIndex((f) => normalizeTabUrl(f.url) === norm);
            if (idx >= 0) {
                state.favorites.splice(idx, 1);
                tab.isFavorite = false;
            } else {
                state.favorites.push({
                    url: norm,
                    title: tab.title || _t("Tab"),
                    appId: tab.appId,
                    appName: tab.appName || "",
                    iconData: tab.iconData || null,
                    isHome: Boolean(tab.isHome),
                });
                tab.isFavorite = true;
            }
            // Keep duplicate favorite flags synced across state
            for (const t of state.tabs) {
                if (normalizeTabUrl(t.url) === norm) {
                    t.isFavorite = tab.isFavorite;
                }
            }
            _schedulePersist();
        }

        function removeFavorite(url) {
            const norm = normalizeTabUrl(url);
            const idx = state.favorites.findIndex((f) => normalizeTabUrl(f.url) === norm);
            if (idx >= 0) {
                state.favorites.splice(idx, 1);
            }
            for (const t of state.tabs) {
                if (normalizeTabUrl(t.url) === norm) {
                    t.isFavorite = false;
                }
            }
            _schedulePersist();
        }

        async function openFavorite(fav) {
            if (!fav) {
                return;
            }
            if (fav.isHome || normalizeTabUrl(fav.url) === "/odoo") {
                return openNewHomeTab();
            }
            return openInNewTab(fav.url, {
                switchTo: true,
                title: fav.title,
                appId: fav.appId,
            });
        }

        function _classifyError(err) {
            const name = err?.cause?.data?.name || err?.data?.name || err?.name || "";
            const message =
                err?.cause?.data?.message ||
                err?.data?.message ||
                err?.message ||
                _t("This screen could not be loaded.");
            if (
                name.includes("AccessError") ||
                name.includes("AccessDenied") ||
                message.toLowerCase().includes("access")
            ) {
                return { type: "access", title: _t("Access Denied"), message };
            }
            if (
                name.includes("MissingError") ||
                name.includes("FetchRecordError") ||
                message.toLowerCase().includes("does not exist") ||
                message.toLowerCase().includes("deleted")
            ) {
                return {
                    type: "missing",
                    title: _t("Record Not Found"),
                    message: _t("This record was deleted or is no longer available."),
                };
            }
            if (!navigator.onLine || name === "ConnectionLostError" || name === "TypeError") {
                return {
                    type: "network",
                    title: _t("Connection Lost"),
                    message: _t("Unable to reach the server. Check your connection and try again."),
                };
            }
            return { type: "error", title: _t("Unable to Open Tab"), message };
        }

        async function _renderErrorView(tab, errorInfo) {
            tab.errorState = errorInfo;
            tab.isLoading = false;
            try {
                await actionService.doAction(
                    {
                        type: "ir.actions.client",
                        tag: "mz_odoo_tab.error_view",
                        params: {
                            tabId: tab.id,
                            errorTitle: errorInfo.title,
                            errorMessage: errorInfo.message,
                            errorType: errorInfo.type,
                        },
                    },
                    { clearBreadcrumbs: true }
                );
            } catch {
                // Silent fallback
            }
        }

        async function _renderTab(tab, seq) {
            tab.isLoading = true;
            tab.errorState = null;
            isRestoring = true;
            try {
                if (tab.isHome) {
                    if (env.services.home_menu?.toggle) {
                        await env.services.home_menu.toggle(true);
                    } else {
                        await actionService.doAction(
                            {
                                type: "ir.actions.client",
                                tag: HOME_ACTION_TAG,
                                name: _t("Home"),
                            },
                            { clearBreadcrumbs: true }
                        );
                    }
                    if (seq !== switchSeq) {
                        return;
                    }
                    browser.history.replaceState({ nextState: {} }, "", "/odoo");
                    tab.url = "/odoo";
                    tab.routerState = {};
                    return;
                }

                const targetUrl = tab.url || "/odoo";
                const parsedState =
                    tab.routerState && Object.keys(tab.routerState).length
                        ? cloneSerializable(tab.routerState)
                        : safeUrlToState(targetUrl);

                if (tab.appId) {
                    menuService.setCurrentMenu(tab.appId);
                }

                browser.history.replaceState(
                    { nextState: parsedState },
                    "",
                    browser.location.origin + targetUrl
                );

                Object.keys(router.current).forEach((k) => {
                    if (k !== "debug" && k !== "lang") {
                        delete router.current[k];
                    }
                });
                Object.assign(router.current, parsedState);

                if (tab.globalState) {
                    router.current.globalState = cloneSerializable(tab.globalState);
                }

                const loaded = await actionService.loadState();
                if (seq !== switchSeq) {
                    return;
                }
                if (!loaded) {
                    if (tab.appId) {
                        await menuService.selectMenu(tab.appId);
                    } else {
                        tab.isHome = true;
                        await actionService.doAction(
                            {
                                type: "ir.actions.client",
                                tag: HOME_ACTION_TAG,
                                name: _t("Home"),
                            },
                            { clearBreadcrumbs: true }
                        );
                    }
                }
                if (seq !== switchSeq) {
                    return;
                }
                if (tab.scrollTop) {
                    setContentScrollTop(tab.scrollTop);
                }
            } catch (err) {
                if (seq !== switchSeq) {
                    return;
                }
                const info = _classifyError(err);
                await _renderErrorView(tab, info);
            } finally {
                if (activeFormController) {
                    activeFormController._wbtSuspendSave = false;
                }
                const liveTab = getTabById(tab.id);
                if (liveTab) {
                    liveTab.isLoading = false;
                }
                tab.isLoading = false;
                if (seq === switchSeq) {
                    isRestoring = false;
                    syncFromCurrentController();
                }
            }
        }

        /**
         * Switches to an existing tab. If the current tab has an unsaved draft form,
         * we snapshot the draft in memory so the user can browse other tabs and return
         * to continue editing seamlessly without losing input or forcing a premature save.
         */
        async function switchTab(tabId) {
            if (!state.enabled) {
                return false;
            }
            const target = getTabById(tabId);
            if (!target) {
                return false;
            }
            if (target.id === state.activeTabId) {
                return true;
            }
            const current = getActiveTab();
            if (current && !current.errorState) {
                if (activeFormController?.model?._askChanges) {
                    try {
                        await activeFormController.model._askChanges();
                    } catch {
                        // Ignore focus-blur errors
                    }
                }
                captureActiveTabState();
            }

            const seq = ++switchSeq;
            state.activeTabId = target.id;
            target.lastAccessedAt = Date.now();
            await _renderTab(target, seq);
            _schedulePersist();
            return true;
        }

        /**
         * Opens a fresh Home / App List tab, reusing an existing Home tab to avoid duplicates.
         */
        async function openNewHomeTab() {
            if (!state.enabled) {
                return null;
            }
            const existingHome = state.tabs.find((t) => t.isHome);
            if (existingHome) {
                await switchTab(existingHome.id);
                return existingHome;
            }
            if (!_canOpenAnotherTab()) {
                return null;
            }
            const current = getActiveTab();
            if (current && !current.errorState) {
                if (activeFormController?.model?._askChanges) {
                    try {
                        await activeFormController.model._askChanges();
                    } catch {
                        // Ignore focus-blur errors
                    }
                }
                captureActiveTabState();
            }
            const tab = makeTabObject({
                url: "/odoo",
                routerState: {},
                title: _t("Home"),
                iconClass: "oi oi-apps",
                isHome: true,
                isFavorite: _isUrlFavorite("/odoo"),
            });
            state.tabs.push(tab);
            const reactiveTab = getTabById(tab.id) || tab;
            const seq = ++switchSeq;
            state.activeTabId = reactiveTab.id;
            await _renderTab(reactiveTab, seq);
            _schedulePersist();
            return reactiveTab;
        }

        /**
         * Opens a URL in a new tab, deduplicating if that exact URL is already open.
         */
        async function openInNewTab(urlStr, options = {}) {
            if (!state.enabled) {
                return null;
            }
            const relUrl = normalizeTabUrl(urlStr);
            const existing = _findExistingTabByUrl(relUrl);
            if (existing) {
                if (options.switchTo) {
                    await switchTab(existing.id);
                }
                return existing;
            }
            if (!_canOpenAnotherTab()) {
                return null;
            }
            const routerState = safeUrlToState(relUrl);
            const appInfo = _getAppInfo(options.appId);
            const tab = makeTabObject({
                url: relUrl,
                routerState,
                title:
                    options.title ||
                    fallbackTitleFromState(routerState) ||
                    appInfo.appName ||
                    _t("Loading..."),
                appId: appInfo.appId,
                appName: appInfo.appName,
                iconData: appInfo.iconData,
                iconClass: appInfo.iconClass,
                isHome: false,
                isFavorite: _isUrlFavorite(relUrl),
            });
            state.tabs.push(tab);
            _schedulePersist();
            if (options.switchTo) {
                await switchTab(tab.id);
            }
            return tab;
        }

        /**
         * Closes a tab by ID. Prompts/saves unsaved changes on close so nothing is lost.
         */
        async function closeTab(tabId) {
            if (!state.enabled) {
                return false;
            }
            const idx = state.tabs.findIndex((t) => t.id === tabId);
            if (idx === -1) {
                return false;
            }
            const closing = state.tabs[idx];
            const isActive = closing.id === state.activeTabId;

            if (isActive && !closing.errorState) {
                if (activeFormController) {
                    activeFormController._wbtSuspendSave = false;
                }
                const canProceed = await clearUncommittedChanges(env);
                if (!canProceed) {
                    setActiveTabSaveError(true);
                    return false;
                }
            }

            draftSnapshots.delete(closing.id);
            state.closedTabs.unshift(serializeTabForCache(closing));
            if (state.closedTabs.length > MAX_CLOSED_TABS) {
                state.closedTabs.length = MAX_CLOSED_TABS;
            }

            state.tabs.splice(idx, 1);

            if (!state.tabs.length) {
                const homeTab = makeTabObject({
                    url: "/odoo",
                    routerState: {},
                    title: _t("Home"),
                    iconClass: "oi oi-apps",
                    isHome: true,
                    isFavorite: _isUrlFavorite("/odoo"),
                });
                state.tabs.push(homeTab);
                const reactiveHome = getTabById(homeTab.id) || homeTab;
                const seq = ++switchSeq;
                state.activeTabId = reactiveHome.id;
                await _renderTab(reactiveHome, seq);
                _schedulePersist();
                return true;
            }

            if (isActive) {
                const nextTab = state.tabs[Math.min(idx, state.tabs.length - 1)];
                const seq = ++switchSeq;
                state.activeTabId = nextTab.id;
                nextTab.lastAccessedAt = Date.now();
                await _renderTab(nextTab, seq);
            }
            _schedulePersist();
            return true;
        }

        /**
         * Closes all non-pinned tabs that have no unsaved work.
         * Keeps the active tab open if the user has unsaved work in progress.
         * Leaves a fresh Home tab (with proper icon, no stuck spinner) if none remain.
         */
        async function closeAllTabs() {
            if (!state.enabled || state.tabs.length <= 1) {
                return false;
            }
            const activeTab = getActiveTab();
            if (activeTab && !activeTab.errorState) {
                if (activeFormController?.model?._askChanges) {
                    try {
                        await activeFormController.model._askChanges();
                    } catch {
                        // ignore
                    }
                }
                if (_hasUnsavedDraft(activeFormController?.model?.root)) {
                    _captureDraftIfDirty(activeTab);
                }
            }

            const toKeep = [];
            for (const tab of state.tabs) {
                const hasWork = Boolean(tab.isDirty || tab.hasSaveError || draftSnapshots.has(tab.id));
                if (tab.isPinned || hasWork) {
                    toKeep.push(tab);
                } else {
                    draftSnapshots.delete(tab.id);
                    state.closedTabs.unshift(serializeTabForCache(tab));
                }
            }
            if (state.closedTabs.length > MAX_CLOSED_TABS) {
                state.closedTabs.length = MAX_CLOSED_TABS;
            }

            state.tabs.splice(0, state.tabs.length, ...toKeep);

            if (!state.tabs.length) {
                const homeTab = makeTabObject({
                    url: "/odoo",
                    routerState: {},
                    title: _t("Home"),
                    iconClass: "oi oi-apps",
                    isHome: true,
                    isLoading: false,
                    isFavorite: _isUrlFavorite("/odoo"),
                });
                state.tabs.push(homeTab);
                const reactiveHome = getTabById(homeTab.id) || homeTab;
                const seq = ++switchSeq;
                state.activeTabId = reactiveHome.id;
                await _renderTab(reactiveHome, seq);
            } else if (!state.tabs.some((t) => t.id === state.activeTabId)) {
                const nextTab = state.tabs[0];
                const seq = ++switchSeq;
                state.activeTabId = nextTab.id;
                nextTab.lastAccessedAt = Date.now();
                await _renderTab(nextTab, seq);
            }
            _schedulePersist();
            return true;
        }

        /**
         * Ensures there is always at least one tab and deduplicates cached tabs on boot.
         */
        function ensureInitialTab() {
            if (!state.enabled) {
                return;
            }
            if (state.tabs.length) {
                return;
            }
            const cached = _loadFromCache();
            if (cached && cached.tabs.length) {
                const seen = new Set();
                const deduped = [];
                for (const raw of cached.tabs) {
                    const norm = raw.isHome ? "__HOME__" : normalizeTabUrl(raw.url);
                    if (seen.has(norm)) {
                        continue;
                    }
                    seen.add(norm);
                    deduped.push(
                        makeTabObject({
                            ...raw,
                            url: raw.isHome ? "/odoo" : normalizeTabUrl(raw.url),
                            iconData: raw.isHome ? null : raw.iconData,
                            title: raw.isHome ? _t("Home") : raw.title,
                            isFavorite: _isUrlFavorite(raw.isHome ? "/odoo" : raw.url),
                        })
                    );
                }
                const currentRelUrl = normalizeTabUrl(browser.location.pathname + browser.location.search);
                state.tabs.push(...deduped.slice(0, state.maxTabs));
                state.closedTabs = Array.isArray(cached.closedTabs)
                    ? cached.closedTabs.slice(0, MAX_CLOSED_TABS)
                    : [];
                const match =
                    state.tabs.find((t) => normalizeTabUrl(t.url) === currentRelUrl) ||
                    state.tabs.find((t) => t.id === cached.activeTabId) ||
                    state.tabs[0];
                state.activeTabId = match.id;
                _syncBodyPositionClasses();
                return;
            }
            const initialUrl = normalizeTabUrl(browser.location.pathname + browser.location.search);
            const initialState = cloneSerializable(router.current) || {};
            const onHome = initialUrl === "/odoo" && !Object.keys(initialState).length;
            const tab = makeTabObject({
                url: onHome ? "/odoo" : initialUrl,
                routerState: onHome ? {} : initialState,
                title: onHome ? _t("Home") : fallbackTitleFromState(initialState) || _t("New Tab"),
                isHome: onHome,
                isFavorite: _isUrlFavorite(onHome ? "/odoo" : initialUrl),
            });
            state.tabs.push(tab);
            state.activeTabId = tab.id;
            _syncBodyPositionClasses();
        }

        return {
            state,
            getActiveTab,
            getTabById,
            ensureInitialTab,
            registerFormController,
            unregisterFormController,
            consumeDraftSnapshot,
            captureActiveTabState,
            syncFromCurrentController,
            updateActiveTabTitle,
            setActiveTabLoading,
            setActiveTabSaveError,
            setActiveTabDirty,
            toggleCollapsed,
            applyUserPreferences,
            togglePinTab,
            reorderTab,
            restoreTabsOrder,
            toggleFavorite,
            removeFavorite,
            openFavorite,
            switchTab,
            openNewHomeTab,
            openInNewTab,
            closeTab,
            closeAllTabs,
        };
    },
};

registry.category("services").add("tab", tabService);
