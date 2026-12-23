# -*- coding: utf-8 -*-
from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestMzOdooTabPhase1Tour(HttpCase):
    def test_phase1_tour(self):
        self.start_tour("/odoo", "mz_odoo_tab_phase1_tour", login="admin")
