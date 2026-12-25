# API Core

The API core definition for the Automattic ecosystem.

This package is the bridge between consumers and the REST APIs used throughout Automattic products, providing its data fetching functions, as well as their arguments and return types. It exists as a way to centralize data fetching logic and type definitions, and to avoid duplicating code across clients.

Each feature is mapped to a folder, and each folder follows the following structure:

```
src/
  - <area>-<feature>/
    - fetchers.ts
    - mutators.ts
    - types.ts
    - index.ts
```

Each feature folder contains:

- `fetchers.ts`: Functions that fetch data from the WordPress.com REST API.
- `mutators.ts`: Functions that modify data via the WordPress.com REST API.
- `types.ts`: Type definitions for the feature.
- `index.ts`: A barrel file to better control what entities get exported. This is to avoid having to import from multiple files.

## Consuming

Simply import the desired resource function or type from the package. Example:

```ts
import { fetchDomainSuggestions, type DomainSuggestion } from '@automattic/api-core';
```

Then call it with the appropriate arguments. Example:

```ts
const domainSuggestions = await fetchDomainSuggestions( 'example search' );
```

Alternatively, you can use the `useQuery` hook from `@tanstack/react-query` to fetch the data. Example:

```tsx
function MyComponent() {
	const { data: domainSuggestions } = useQuery( {
		queryKey: [ 'domain-suggestions', query ],
		queryFn: () => fetchDomainSuggestions( query ),
	} );

	return null;
}
```

## Contributing

These guidelines should be followed to ensure consistency across the package.

### File structure

- To add a new feature, create a new directory in the `src` directory and follow the structure described above. Don't forget to add the feature's barrel file to the `src/index.ts` file.
- Name the directory `<area>-<feature>`, after what the data is about rather than the endpoint's path or the one screen that uses it.
  - For example, `/read/sites/${ siteId }` is used by the Reader, so it goes in a directory called `reader-sites`.
- `<area>` is one of:
  - The Dashboard's areas, in the singular: `site`, `domain`, `email`, `account`, `billing`, `plugin`, `agency`.
  - `reader`, and `checkout` for what mostly checkout uses.
- `<feature>` is a single concept. Use the name of the Dashboard's feature folder when the data is about that feature. See `client/dashboard/docs/directory-structure.md`.
  - A feature folder can use several directories, such as `site-sftp` and `site-ssh` for `sites/sftp-ssh/`, but don't mix several concepts in one directory.
- An area's main resource uses the area's name alone, such as `site` or `domain`.
- Leave out the area only for what the app shell uses and no area owns, such as `notifications` or `geo`.
- Group the endpoints of a concept in the same directory, even when their paths differ.
  - For example, `reader-comments` calls endpoints under both `/sites/${ siteId }/comments` and `/sites/${ siteId }/posts/${ postId }/replies`.
- Use the same name for the same feature in `@automattic/api-queries`.
- Some older directories don't follow these rules yet. Don't use them as a model for new ones.

### Adding new fetchers or mutators

- Add GET endpoints as fetchers to `fetchers.ts`.
- Add non-GET endpoints as mutators to `mutators.ts`.
- Functions must be asynchronous and return a `Promise`.
- Use verbs in function names.
  - For consistency, use `fetch` prefix for fetcher function names.
  - Use verbs like `create`, `update`, `delete`, `add`, `remove`, etc. for mutator function name prefixes.
- Functions should return the endpoint response in the rawest form possible.
- Minimal transformations are allowed if they improve developer experience. Examples (return values must still be wrapped in a `Promise`):
  - If the response is always `{ success: true }` (when the endpoint succeeds), the function can simply return `void`.
  - If the response is wrapped in an envelope like `{ "data": <actual data> }`, we can return just the inner object.
- If more complex transformations are needed, consider making those transformations directly on the backend side.

### Adding type definitions

- Add type definitions for request parameters and response data to `types.ts`.
- For consistency, prefer `T[]` over `Array< T >`.
