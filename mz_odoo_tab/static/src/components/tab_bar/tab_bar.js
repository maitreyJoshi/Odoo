/** @odoo-module **/

import { Component, onMounted, onPatched, onWillUnmount, useRef, useState } from "@odoo/owl";
import { useService } from "@web/core/utils/hooks";
import { user } from "@web/core/user";
import { assignTabShortcuts, getStorageKey } from "../../core/tab_utils";
import { TabItem } from "../tab_item/tab_item";

export class TabBar extends Component {
    static template = "mz_odoo_tab.TabBar";
    static components = { TabItem };
    static props = {};

    setup() {
        this.tabService = useService("tab");
        this.tabState = useState(this.tabService.state);
        this.stripRef = useRef("strip");
        this.favBtnRef = useRef("favBtn");
        this.uiState = useState({
            hasOverflow: false,
            canScrollStart: false,
            canScrollEnd: false,
            showFavorites: false,
            altPressed: false,
            draggedTabId: null,
            dragOverTabId: null,
            moreMenuTabId: null,
            moreMenuLeft: 0,
            pillOffset: this._loadPillOffsets(),
            isPillDragging: false,
        });
        this._preDragOrder = null;
        this._pillDragMoved = false;
        this._pillDragStart = null;

        this._resizeObserver = null;
        this._updateNavbarOffset = () => {
            const navbar = document.querySelector(".o_navbar, .o_main_navbar");
            const bottom = navbar ? Math.max(0, Math.round(navbar.getBoundingClientRect().bottom)) : 46;
            document.documentElement.style.setProperty("--o-wbt-navbar-bottom", `${bottom}px`);
        };
        this._onScroll = () => {
            this._updateOverflowState();
            if (this.uiState.moreMenuTabId) {
                this.uiState.moreMenuTabId = null;
            }
        };
        this._onDocClick = (ev) => {
            if (this.uiState.showFavorites && !ev.target.closest(".o_wbt_fav_wrap")) {
                this.uiState.showFavorites = false;
            }
            if (
                this.uiState.moreMenuTabId &&
                !ev.target.closest(".o_wbt_more_popover") &&
                !ev.target.closest(".o_wbt_tab_more")
            ) {
                this.uiState.moreMenuTabId = null;
            }
        };
        this._onWindowKeyDown = (ev) => {
            if (ev.key === "Escape" && this.uiState.moreMenuTabId) {
                this.uiState.moreMenuTabId = null;
                return;
            }
            if (ev.key === "Escape" && this.uiState.draggedTabId) {
                ev.preventDefault();
                ev.stopPropagation();
                if (this._preDragOrder) {
                    this.tabService.restoreTabsOrder(this._preDragOrder);
                }
                this.onDragEnd();
                return;
            }
            if (ev.key === "Alt") {
                this.uiState.altPressed = true;
                return;
            }
            if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) {
                return;
            }
            if (this.tabState.tabs.length <= 1) {
                return;
            }
            // Don't hijack shortcuts while a modal dialog is open
            if (document.querySelector(".modal.show")) {
                return;
            }
            const key = (ev.key || "").toLowerCase();
            if (!/^[a-z0-9]$/.test(key)) {
                return;
            }
            const map = assignTabShortcuts(this.tabState.tabs);
            const targetId = Object.keys(map).find((id) => map[id] === key);
            if (targetId) {
                ev.preventDefault();
                ev.stopPropagation();
                this.uiState.altPressed = false;
                this.onSelectTab(targetId);
            }
        };
        this._onWindowKeyUp = (ev) => {
            if (ev.key === "Alt") {
                this.uiState.altPressed = false;
            }
        };
        this._onWindowBlur = () => {
            this.uiState.altPressed = false;
        };

        onMounted(() => {
            const el = this.stripRef.el;
            if (el) {
                el.addEventListener("scroll", this._onScroll, { passive: true });
                if (typeof ResizeObserver !== "undefined") {
                    this._resizeObserver = new ResizeObserver(() => this._updateOverflowState());
                    this._resizeObserver.observe(el);
                }
            }
            document.addEventListener("click", this._onDocClick);
            window.addEventListener("keydown", this._onWindowKeyDown, { capture: true });
            window.addEventListener("keyup", this._onWindowKeyUp, { capture: true });
            window.addEventListener("blur", this._onWindowBlur);
            window.addEventListener("resize", this._updateNavbarOffset);
            this._updateNavbarOffset();
            this._updateOverflowState();
        });

        onPatched(() => {
            this._updateNavbarOffset();
            this._updateOverflowState();
        });

        onWillUnmount(() => {
            const el = this.stripRef.el;
            if (el) {
                el.removeEventListener("scroll", this._onScroll);
            }
            if (this._resizeObserver) {
                this._resizeObserver.disconnect();
                this._resizeObserver = null;
            }
            document.removeEventListener("click", this._onDocClick);
            window.removeEventListener("keydown", this._onWindowKeyDown, { capture: true });
            window.removeEventListener("keyup", this._onWindowKeyUp, { capture: true });
            window.removeEventListener("blur", this._onWindowBlur);
            window.removeEventListener("resize", this._updateNavbarOffset);
        });
    }

    get tabs() {
        return this.tabState.tabs;
    }

    get favorites() {
        return this.tabState.favorites;
    }

    get activeTabId() {
        return this.tabState.activeTabId;
    }

    get isCollapsed() {
        return Boolean(this.tabState.collapsed);
    }

    get position() {
        return this.tabState.position || "bottom";
    }

    get isVertical() {
        return this.position === "left" || this.position === "right";
    }

    get barClass() {
        return {
            [`o_wbt_bar_${this.position}`]: true,
            o_wbt_bar_vertical: this.isVertical,
        };
    }

    get shortcutMap() {
        return assignTabShortcuts(this.tabState.tabs);
    }

    get compactActions() {
        return this.tabState.tabs.length >= 4;
    }

    get moreMenuTab() {
        if (!this.uiState.moreMenuTabId) {
            return null;
        }
        return this.tabState.tabs.find((t) => t.id === this.uiState.moreMenuTabId) || null;
    }

    get moreMenuShortcutLabel() {
        const tab = this.moreMenuTab;
        if (!tab) {
            return "";
        }
        return (this.shortcutMap[tab.id] || "").toUpperCase();
    }

    get moreMenuStyle() {
        const maxLeft = Math.max(8, window.innerWidth - 210);
        const left = Math.max(8, Math.min(this.uiState.moreMenuLeft - 90, maxLeft));
        return `left: ${left}px;`;
    }

    onOpenMoreMenu(tabId, rect) {
        if (this.uiState.moreMenuTabId === tabId) {
            this.uiState.moreMenuTabId = null;
            return;
        }
        this.uiState.showFavorites = false;
        this.uiState.moreMenuTabId = tabId;
        this.uiState.moreMenuLeft = rect ? rect.left : 16;
    }

    closeMoreMenu() {
        this.uiState.moreMenuTabId = null;
    }

    onMorePinClick() {
        if (this.uiState.moreMenuTabId) {
            this.tabService.togglePinTab(this.uiState.moreMenuTabId);
        }
        this.closeMoreMenu();
    }

    onMoreFavClick() {
        if (this.uiState.moreMenuTabId) {
            this.tabService.toggleFavorite(this.uiState.moreMenuTabId);
        }
        this.closeMoreMenu();
    }

    async onMoreSwitchClick() {
        const id = this.uiState.moreMenuTabId;
        this.closeMoreMenu();
        if (id) {
            await this.onSelectTab(id);
        }
    }

    _updateOverflowState() {
        const el = this.stripRef.el;
        if (!el) {
            return;
        }
        const overflow = el.scrollWidth > el.clientWidth + 1;
        this.uiState.hasOverflow = overflow;
        if (!overflow) {
            this.uiState.canScrollStart = false;
            this.uiState.canScrollEnd = false;
            return;
        }
        const isRtl = getComputedStyle(el).direction === "rtl";
        const scrollPos = Math.abs(el.scrollLeft);
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (isRtl) {
            this.uiState.canScrollStart = scrollPos > 1;
            this.uiState.canScrollEnd = scrollPos < maxScroll - 1;
        } else {
            this.uiState.canScrollStart = el.scrollLeft > 1;
            this.uiState.canScrollEnd = el.scrollLeft < maxScroll - 1;
        }
    }

    scrollStrip(direction) {
        const el = this.stripRef.el;
        if (!el) {
            return;
        }
        const isRtl = getComputedStyle(el).direction === "rtl";
        const delta = (isRtl ? -direction : direction) * 180;
        el.scrollBy({ left: delta, behavior: "smooth" });
    }

    async onSelectTab(tabId) {
        await this.tabService.switchTab(tabId);
        const el = this.stripRef.el?.querySelector(`[data-tab-id="${tabId}"]`);
        el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    async onCloseTab(tabId) {
        await this.tabService.closeTab(tabId);
    }

    async onCloseAllTabs() {
        await this.tabService.closeAllTabs();
    }

    onToggleFavorite(tabId) {
        this.tabService.toggleFavorite(tabId);
    }

    onTogglePin(tabId) {
        this.tabService.togglePinTab(tabId);
    }

    onDragStart(tabId, ev) {
        this.uiState.draggedTabId = tabId;
        this.uiState.dragOverTabId = null;
        this._preDragOrder = this.tabState.tabs.map((t) => t.id);
        if (ev?.dataTransfer) {
            ev.dataTransfer.effectAllowed = "move";
            ev.dataTransfer.setData("text/plain", tabId);
        }
    }

    onDragOver(tabId, ev) {
        if (!this.uiState.draggedTabId || this.uiState.draggedTabId === tabId) {
            return;
        }
        ev.preventDefault();
        if (ev.dataTransfer) {
            ev.dataTransfer.dropEffect = "move";
        }
        this.uiState.dragOverTabId = tabId;
    }

    onDrop(tabId, ev) {
        ev.preventDefault();
        const sourceId = this.uiState.draggedTabId || ev?.dataTransfer?.getData("text/plain");
        if (sourceId && sourceId !== tabId) {
            this.tabService.reorderTab(sourceId, tabId);
        }
        this.onDragEnd();
    }

    onDragEnd() {
        this.uiState.draggedTabId = null;
        this.uiState.dragOverTabId = null;
        this._preDragOrder = null;
    }

    toggleFavoritesMenu() {
        this.uiState.showFavorites = !this.uiState.showFavorites;
    }

    async onOpenFavorite(fav) {
        this.uiState.showFavorites = false;
        await this.tabService.openFavorite(fav);
    }

    onRemoveFavorite(fav, ev) {
        ev.stopPropagation();
        this.tabService.removeFavorite(fav.url);
    }

    _pillStorageKey() {
        return `${getStorageKey(user.userId)}_pill_offsets`;
    }

    _loadPillOffsets() {
        try {
            const raw = localStorage.getItem(this._pillStorageKey());
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    }

    _savePillOffsets() {
        try {
            localStorage.setItem(this._pillStorageKey(), JSON.stringify(this.uiState.pillOffset));
        } catch {
            // ignore
        }
    }

    get pillStyle() {
        const pos = this.position;
        const val = this.uiState.pillOffset?.[pos];
        if (typeof val !== "number") {
            return "";
        }
        if (this.isVertical) {
            const clamped = Math.max(52, Math.min(window.innerHeight - 60, val));
            return `top: ${clamped}px; transform: none;`;
        }
        const clamped = Math.max(12, Math.min(window.innerWidth - 64, val));
        return `left: ${clamped}px; right: auto; transform: none;`;
    }

    onPillPointerDown(ev) {
        if (ev.button !== undefined && ev.button !== 0) {
            return;
        }
        const pillEl = ev.currentTarget;
        const rect = pillEl.getBoundingClientRect();
        this._pillDragMoved = false;
        this._pillDragStart = {
            x: ev.clientX,
            y: ev.clientY,
            origTop: rect.top,
            origLeft: rect.left,
        };
        this.uiState.isPillDragging = true;

        const onMove = (moveEv) => {
            if (!this._pillDragStart) {
                return;
            }
            const dx = moveEv.clientX - this._pillDragStart.x;
            const dy = moveEv.clientY - this._pillDragStart.y;
            if (!this._pillDragMoved && Math.hypot(dx, dy) < 5) {
                return;
            }
            this._pillDragMoved = true;
            if (this.isVertical) {
                const nextTop = Math.max(
                    52,
                    Math.min(window.innerHeight - 60, this._pillDragStart.origTop + dy)
                );
                this.uiState.pillOffset = { ...this.uiState.pillOffset, [this.position]: nextTop };
            } else {
                const nextLeft = Math.max(
                    12,
                    Math.min(window.innerWidth - 64, this._pillDragStart.origLeft + dx)
                );
                this.uiState.pillOffset = { ...this.uiState.pillOffset, [this.position]: nextLeft };
            }
        };

        const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            this.uiState.isPillDragging = false;
            if (this._pillDragMoved) {
                this._savePillOffsets();
            }
            this._pillDragStart = null;
        };

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
    }

    onPillClick(ev) {
        if (this._pillDragMoved) {
            ev.preventDefault();
            ev.stopPropagation();
            this._pillDragMoved = false;
            return;
        }
        this.toggleCollapse();
    }

    toggleCollapse() {
        this.uiState.showFavorites = false;
        this.tabService.toggleCollapsed();
    }

    async onNewTab() {
        await this.tabService.openNewHomeTab();
        const el = this.stripRef.el;
        if (el) {
            const isRtl = getComputedStyle(el).direction === "rtl";
            el.scrollTo({ left: isRtl ? -el.scrollWidth : el.scrollWidth, behavior: "smooth" });
        }
    }
}
