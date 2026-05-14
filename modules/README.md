## Modules (modular architecture)

This folder contains **feature modules** that can be enabled/disabled without deleting code.

### Structure

Each module can have:

- `server/routes.js` (Express router)
- `server/controller.js` (optional controller helpers)
- `client/ui.jsx` (React UI entry)
- `client/routes.jsx` (React Router route definitions)
- `client/nav.js` (navigation items)

### Enabling/disabling modules

Backend module list is controlled by:

- `MODULES_ENABLED` env var (comma-separated ids), e.g. `MODULES_ENABLED=sales,purchase,inventory`
- If not set, defaults come from `modules/server/enabledModules.js`

