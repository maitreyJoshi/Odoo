# -*- coding: utf-8 -*-
from odoo import fields, models


class ResUsers(models.Model):
    _inherit = "res.users"

    wbt_show_tabs = fields.Boolean(
        string="Show Browser Tabs",
        default=True,
        help="Show or hide the browser-style tab bar in the backend.",
    )
    wbt_position = fields.Selection(
        selection=[
            ("bottom", "Bottom"),
            ("top", "Top"),
            ("left", "Left Side"),
            ("right", "Right Side"),
        ],
        string="Tab Bar Position",
        default="bottom",
        required=True,
        help="Choose where to dock the browser tabs bar.",
    )

    @property
    def SELF_READABLE_FIELDS(self):
        return super().SELF_READABLE_FIELDS + ["wbt_show_tabs", "wbt_position"]

    @property
    def SELF_WRITEABLE_FIELDS(self):
        return super().SELF_WRITEABLE_FIELDS + ["wbt_show_tabs", "wbt_position"]
