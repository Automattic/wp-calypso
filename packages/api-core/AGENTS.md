# API Core

See `README.md` for the package overview and the general guidelines on adding fetchers and mutators.

## Commands

```bash
# Run tests
yarn test-packages packages/api-core

# Type check (also emits dist/types)
yarn typecheck-packages

# Lint
yarn eslint packages/api-core/src/<file>
```

## Tests

Don't add tests for fetchers or mutators that only check the request, response or endpoint path. Test behavior through the screens that use it, in the consumer's own tests.

The exceptions are:

- package infrastructure
- security checks, such as dropping unsafe URLs
- logic that a screen test can't reasonably reach, such as matching a restore point to the backup that contains it
