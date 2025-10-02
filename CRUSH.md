# Instagram Scraper - Development Guide

## Build/Test Commands
- `pnpm run dev` - Development server with auto-reload
- `pnpm run dev:http` - HTTP-only development (no SSL)
- `pnpm start` - Production server
- `pnpm run test:new` - Run single test: `tests/test-apify-new.js`
- `pnpm run test:apify`, `pnpm run test:full`, `pnpm run test:debug` - Service tests
- `cd frontend && pnpm run dev` - Frontend server (port 3001)
- Use `pnpm` as package manager

## Mandatory Rules (Pre-Commit Checklist)
- Always respond in Czech language to users
- Code tested and functional, no emojis, errors corrected
- Style consistent with existing codebase, no unauthorized dependencies
- Direct editing of existing files only (NEVER create new files without authorization)
- Security verified, performance acceptable, meaningful tests added
- Use existing APIs/libraries only, verify method existence before use
- No hardcoded secrets, validate/sanitize inputs, parameterized queries
- Delete test code after validation, use fixed test data

## Code Style Guidelines
**Imports:** CommonJS `require()` for backend, ES6 `import/export` for frontend
**Naming:** PascalCase (classes), camelCase (functions/variables), UPPER_SNAKE_CASE (constants)
**Files:** kebab-case (utilities), PascalCase (classes)
**Error Handling:** Custom errors (`ValidationError`, `ConfigurationError`, `ExternalServiceError`)
**Error Format:** `"Error: [clear problem description]"` - never mask with default data
**Comments:** English only, explain "why" not "what", concise and useful, no emojis
**Architecture:** Backend (services→routes→utils→middleware→models), Frontend (modules→templates→utils→locales)

## Validation Rules
- Analyze entire codebase before modifications, respect patterns/conventions
- Validate boolean conditions, test business logic, cover edge cases
- For fallbacks: ONLY clear error message, no complex recovery logic
- Fallback format: `error("Service unavailable - Try again later")`