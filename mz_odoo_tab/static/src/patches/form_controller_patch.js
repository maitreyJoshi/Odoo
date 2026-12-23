/** @odoo-module **/

import { onMounted, onWillUnmount } from "@odoo/owl";
import { user } from "@web/core/user";
import { patch } from "@web/core/utils/patch";
import { FormController } from "@web/views/form/form_controller";

function restoreDraftSnapshotOnRoot(root, snap) {
    if (!root || !snap) {
        return;
    }
    const clientChanges = {};
    const serverChanges = {};

    // Restore scalar/non-relational server-formatted values on the NEW live root
    for (const [fieldName, val] of Object.entries(snap.serverChanges || {})) {
        if (fieldName in root.fields && val !== undefined) {
            serverChanges[fieldName] = val;
        }
    }
    // Restore many2one display tuples ([id, name] or false)
    for (const [fieldName, val] of Object.entries(snap.m2oChanges || {})) {
        if (fieldName in root.fields) {
            clientChanges[fieldName] = val;
        }
    }
    if (Object.keys(clientChanges).length || Object.keys(serverChanges).length) {
        root._applyChanges(clientChanges, serverChanges);
    }

    // Restore one2many / many2many lines using the NEW live StaticList's _applyCommands
    // so every line Record is owned by the NEW model and NEW orm service.
    for (const [fieldName, commands] of Object.entries(snap.x2mCommands || {})) {
        const list = root.data?.[fieldName];
        if (!list || typeof list._applyCommands !== "function" || !Array.isArray(commands)) {
            continue;
        }
        const displays = snap.x2mM2oDisplays?.[fieldName] || {};
        const prevCount = list.records?.length || 0;
        // Pass pure server commands to the NEW StaticList
        try {
            list._applyCommands(commands);
            // Register the updated list on the NEW root's _changes so parent onchange/save keeps it
            if (root._changes) {
                root._changes[fieldName] = list;
            }
            // Apply many2one display names and mark restored CREATE lines dirty
            if (list.records && list.records.length > prevCount) {
                const createdCmds = commands.filter((c) => c[0] === 0);
                for (let i = 0; i < createdCmds.length; i++) {
                    const rec = list.records[prevCount + i];
                    const origId = createdCmds[i]?.[1];
                    const rawVals = createdCmds[i]?.[2] || {};
                    const m2o = origId ? displays[origId] : null;
                    if (rec) {
                        const parsed = rec._parseServerValues
                            ? rec._parseServerValues(rawVals, rec.data)
                            : rawVals;
                        rec._applyChanges({ ...parsed, ...(m2o || {}) }, {});
                        rec.dirty = true;
                    }
                }
            }
            // Also restore display names for any UPDATE commands on existing records
            for (const cmd of commands) {
                if (cmd[0] === 1 && list._cache?.[cmd[1]]) {
                    const rec = list._cache[cmd[1]];
                    const m2o = displays[cmd[1]];
                    if (m2o && Object.keys(m2o).length) {
                        rec._applyChanges(m2o, {});
                    }
                    rec.dirty = true;
                }
            }
        } catch (err) {
            console.warn(`[mz_odoo_tab] Failed to restore draft field "${fieldName}":`, err);
        }
    }

    root.dirty = true;
}

patch(FormController.prototype, {
    setup() {
        super.setup();
        this._wbtSuspendSave = false;

        onMounted(() => {
            if (!this.env.inDialog && this.env.services.tab) {
                this.env.services.tab.registerFormController(this);
                const root = this.model?.root;
                if (root) {
                    const snap = this.env.services.tab.consumeDraftSnapshot(
                        null,
                        root.resModel,
                        root.resId
                    );
                    if (snap) {
                        try {
                            restoreDraftSnapshotOnRoot(root, snap);
                            this.model.notify?.();
                            this.env.services.tab.setActiveTabDirty(true);
                        } catch (err) {
                            console.warn("[mz_odoo_tab] Draft restore failed:", err);
                        }
                    }
                }
            }
        });

        onWillUnmount(() => {
            if (!this.env.inDialog && this.env.services.tab) {
                this.env.services.tab.unregisterFormController(this);
            }
        });
    },

    async beforeLeave() {
        if (this._wbtSuspendSave) {
            this._wbtSuspendSave = false;
            return true;
        }
        return super.beforeLeave();
    },

    async save(params) {
        const result = await super.save(params);
        if (result && this.model?.root?.resModel === "res.users" && this.env.services.tab) {
            const root = this.model.root;
            if (root.resId === user.userId) {
                const prefs = {};
                if ("wbt_show_tabs" in root.data) {
                    prefs.showTabs = root.data.wbt_show_tabs;
                }
                if ("wbt_position" in root.data) {
                    prefs.position = root.data.wbt_position;
                }
                if (Object.keys(prefs).length) {
                    this.env.services.tab.applyUserPreferences(prefs);
                }
            }
        }
        if (!this.env.inDialog && this.env.services.tab) {
            if (result) {
                this.env.services.tab.setActiveTabSaveError(false);
                this.env.services.tab.setActiveTabDirty(false);
            } else {
                this.env.services.tab.setActiveTabSaveError(true);
            }
        }
        return result;
    },

    async onSaveError(error, options) {
        if (!this.env.inDialog && this.env.services.tab) {
            this.env.services.tab.setActiveTabSaveError(true);
        }
        const proceed = await super.onSaveError(error, options);
        if (proceed && !this.env.inDialog && this.env.services.tab) {
            this.env.services.tab.setActiveTabSaveError(false);
            this.env.services.tab.setActiveTabDirty(false);
        }
        return proceed;
    },

    async discard() {
        await super.discard();
        if (!this.env.inDialog && this.env.services.tab) {
            this.env.services.tab.setActiveTabSaveError(false);
            this.env.services.tab.setActiveTabDirty(false);
        }
    },
});
