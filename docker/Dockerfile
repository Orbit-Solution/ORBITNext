# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

ARG ERPNEXT_VERSION=v16.55.0
FROM frappe/erpnext:${ERPNEXT_VERSION}

USER frappe

WORKDIR /home/frappe/frappe-bench

COPY --chown=frappe:frappe pyproject.toml README.md apps/orbitnext/
COPY --chown=frappe:frappe src apps/orbitnext/src

RUN ./env/bin/pip install --no-cache-dir -e apps/orbitnext

RUN mkdir -p sites/assets && \
    ln -sfnT \
      /home/frappe/frappe-bench/apps/orbitnext/src/orbitnext/public \
      sites/assets/orbitnext && \
    if [ -d /home/frappe/frappe-bench/assets ]; then \
      ln -sfnT \
        /home/frappe/frappe-bench/apps/orbitnext/src/orbitnext/public \
        /home/frappe/frappe-bench/assets/orbitnext; \
    fi
