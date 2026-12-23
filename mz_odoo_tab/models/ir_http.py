# -*- coding: utf-8 -*-
from odoo import models
from odoo.http import request


class IrHttp(models.AbstractModel):
    _inherit = "ir.http"

    def session_info(self):
        info = super().session_info()
        user = request.env.user if request and request.env else None
        if user and user._is_internal():
            info["wbt_show_tabs"] = bool(user.wbt_show_tabs)
            info["wbt_position"] = user.wbt_position or "bottom"
        else:
            info["wbt_show_tabs"] = False
            info["wbt_position"] = "bottom"
        return info
