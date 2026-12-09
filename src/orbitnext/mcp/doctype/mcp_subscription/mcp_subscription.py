# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

from frappe.model.document import Document

PLAN_DEFAULTS = {
    "None": {"monthly_call_limit": 0, "allow_draft_writes": 0},
    "Starter": {"monthly_call_limit": 1000, "allow_draft_writes": 0},
    "Pro": {"monthly_call_limit": 10000, "allow_draft_writes": 1},
    "Enterprise": {"monthly_call_limit": 0, "allow_draft_writes": 1},
}


class MCPSubscription(Document):
    def validate(self):
        defaults = PLAN_DEFAULTS.get(self.plan)
        if not defaults:
            return
        if self.plan == "None":
            self.monthly_call_limit = 0
            self.allow_draft_writes = 0
        elif self.plan == "Starter":
            self.allow_draft_writes = 0
            if not self.monthly_call_limit:
                self.monthly_call_limit = defaults["monthly_call_limit"]
        elif self.plan == "Pro" and not self.monthly_call_limit:
            self.monthly_call_limit = defaults["monthly_call_limit"]
