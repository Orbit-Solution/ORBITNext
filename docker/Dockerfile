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

# Generate minimal Frappe package markers inside the container only
# so the Git repository stays completely free of __init__.py files.
RUN printf '__version__ = "0.1.0"\n' > apps/orbitnext/src/orbitnext/__init__.py && \
    while IFS= read -r mod || [ -n "$mod" ]; do \
      mod_dir="$(echo "$mod" | tr '[:upper:] ' '[:lower:]_' | tr -d '\r')"; \
      if [ -n "$mod_dir" ] && [ -d "apps/orbitnext/src/orbitnext/$mod_dir" ]; then \
        touch "apps/orbitnext/src/orbitnext/$mod_dir/__init__.py"; \
      fi; \
    done < apps/orbitnext/src/orbitnext/modules.txt && \
    find apps/orbitnext/src/orbitnext -type d -path "*/doctype*" -exec touch "{}/__init__.py" \; && \
    ./env/bin/pip install --no-cache-dir -e apps/orbitnext

RUN mkdir -p sites/assets && \
    ln -sfnT \
      /home/frappe/frappe-bench/apps/orbitnext/src/orbitnext/public \
      sites/assets/orbitnext && \
    if [ -d /home/frappe/frappe-bench/assets ]; then \
      ln -sfnT \
        /home/frappe/frappe-bench/apps/orbitnext/src/orbitnext/public \
        /home/frappe/frappe-bench/assets/orbitnext; \
    fi
