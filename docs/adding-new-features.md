# Adding New Features to OrbitNext

OrbitNext uses a single Frappe app (`src/orbitnext/`) organized by feature folders so every new capability stays modular without duplicating packaging or Compose config.

## Standard 4-Step Pattern

Suppose you are adding a new feature called `<feature>` (for example, `ocr` or `whatsapp`):

1. **Create the feature folder** inside `src/orbitnext/<feature>/`:
   ```text
   src/orbitnext/<feature>/
   ├── api/          # @frappe.whitelist() endpoints
   ├── services/     # Core business logic
   ├── tasks/        # Async background jobs
   ├── doctype/      # Frappe DocTypes for this module
   └── tests/        # Unit & integration tests
   ```
   *(No `__init__.py` files are needed in subpackages.)*

2. **Add static UI assets (if any)** under `src/orbitnext/public/<feature>/` (served at `/assets/orbitnext/<feature>/...`).

3. **Register the module & hooks:**
   - Add the module name (e.g., `OCR`) to `src/orbitnext/modules.txt`.
   - Register any `doc_events`, `doctype_js`, or `scheduler_events` in `src/orbitnext/hooks.py`.

4. **Run header & lint checks before committing:**
   ```bash
   make headers-fix
   make lint
   ```

When the Docker image is rebuilt and `bench --site <site> migrate` runs, Frappe automatically syncs the new module, DocTypes, and assets.
