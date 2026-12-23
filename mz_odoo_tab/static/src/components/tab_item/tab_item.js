/** @odoo-module **/

import { Component } from "@odoo/owl";

export class TabItem extends Component {
    static template = "mz_odoo_tab.TabItem";
    static props = {
        tab: Object,
        isActive: Boolean,
        shortcut: { type: String, optional: true },
        altPressed: { type: Boolean, optional: true },
        compactActions: { type: Boolean, optional: true },
        isDragging: { type: Boolean, optional: true },
        isDragOver: { type: Boolean, optional: true },
        onSelect: Function,
        onClose: Function,
        onToggleFavorite: Function,
        onTogglePin: Function,
        onOpenMoreMenu: { type: Function, optional: true },
        onDragStart: { type: Function, optional: true },
        onDragOver: { type: Function, optional: true },
        onDrop: { type: Function, optional: true },
        onDragEnd: { type: Function, optional: true },
    };

    get shortcutLabel() {
        return (this.props.shortcut || "").toUpperCase();
    }

    get tabTooltip() {
        const prefix = this.props.tab.isPinned ? "Pinned: " : "";
        if (this.shortcutLabel) {
            return `${prefix}${this.props.tab.title} (Alt+${this.shortcutLabel})`;
        }
        return `${prefix}${this.props.tab.title}`;
    }

    onClick(ev) {
        if (
            ev.target.closest(".o_wbt_tab_close") ||
            ev.target.closest(".o_wbt_tab_fav") ||
            ev.target.closest(".o_wbt_tab_pin") ||
            ev.target.closest(".o_wbt_tab_more")
        ) {
            return;
        }
        this.props.onSelect(this.props.tab.id, ev);
    }

    onMoreClick(ev) {
        ev.stopPropagation();
        if (this.props.onOpenMoreMenu) {
            const rect = ev.currentTarget.getBoundingClientRect();
            this.props.onOpenMoreMenu(this.props.tab.id, rect);
        }
    }

    onMouseDown(ev) {
        if (ev.button === 1 && !this.props.tab.isPinned) {
            ev.preventDefault();
            this.props.onClose(this.props.tab.id);
        }
    }

    onCloseClick(ev) {
        ev.stopPropagation();
        this.props.onClose(this.props.tab.id);
    }

    onFavClick(ev) {
        ev.stopPropagation();
        this.props.onToggleFavorite(this.props.tab.id);
    }

    onPinClick(ev) {
        ev.stopPropagation();
        this.props.onTogglePin(this.props.tab.id);
    }

    handleDragStart(ev) {
        if (this.props.onDragStart) {
            this.props.onDragStart(this.props.tab.id, ev);
        }
    }

    handleDragOver(ev) {
        if (this.props.onDragOver) {
            this.props.onDragOver(this.props.tab.id, ev);
        }
    }

    handleDrop(ev) {
        if (this.props.onDrop) {
            this.props.onDrop(this.props.tab.id, ev);
        }
    }

    handleDragEnd() {
        if (this.props.onDragEnd) {
            this.props.onDragEnd();
        }
    }

    onKeyDown(ev) {
        if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            this.props.onSelect(this.props.tab.id, ev);
        } else if (ev.key === "Delete" && !this.props.tab.isPinned) {
            ev.preventDefault();
            this.props.onClose(this.props.tab.id);
        }
    }
}
