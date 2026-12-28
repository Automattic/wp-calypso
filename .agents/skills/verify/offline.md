# Offline check

`--offline` checks the local WordPress.com Dashboard without any network access, e.g. in a sandbox that can reach only `localhost`. It signs in as a made-up user, answers API reads from `scripts/offline-fixtures.mts`, and aborts every other request that isn't to the dev server. Use it only when nothing can reach WordPress.com: everything it shows comes from fixtures and stubs, so it says nothing about how the backend responds.

```bash
yarn start-dashboard:vite
node .agents/skills/verify/scripts/browse.cjs /sites/offlinesimple.wordpress.com --offline
```

- **Only the WordPress.com Dashboard** (`my.localhost`) works offline. If the check needs Classic, A4A or a hosted build, skip it and report it as not done, with the reason.
- **Start the dev server with `yarn start-dashboard:vite`**: it needs no network, and uses less memory than `yarn start`.
- **The made-up account** has a Simple site on the Free plan, `offlinesimple.wordpress.com`, and an Atomic one on Business, `offlineatomic.wpcomstaging.com`. Their capabilities and plan features are the ones the API reports for those plans. `{site}` and `--as` don't work offline.
- **The fixtures cover what every screen reads**, the Sites list and each site's overview. Reads a site type isn't allowed fail as they do on WordPress.com, e.g. a 403 for a Simple site's staging sync state. Every experiment is in control.
- **Stub the rest of what your screen reads** with `--stub`, as in [Stubbing responses](browser.md#stubbing-responses). Offline, `edit` gets the fixture's data, or `undefined` when no fixture matches, so return the whole response. Answer writes with `stub.write()`; the others are blocked.
- **The report adds `unstubbed reads`**, which got a 404, and **`blocked hosts`**. Stub the reads the screen needs. The Help Center's `/wp-admin/rest-proxy/` read can't be answered offline: ignore it.
- **A stub in the wrong shape fails silently**: a part of the screen that stays loading, with no unstubbed read, usually means a query threw on the data. Take the shape from `packages/api-core/src`, as for any stub.
- **Add a fixture** only for a read that most screens make, and keep the rest in your `--stub`. Type it as the response its `@automattic/api-core` fetcher reads, take its values from the same read on a test account (`--log-requests`, read-only), and type-check it with `yarn tsc --build .agents/skills/verify/scripts`. Some `api-core` types require fields the API doesn't send, such as `feed_ID` on a site: keep them, or leave a field out with `Omit<>` when sending it would change what the screen shows.
- **Report the check as offline**, and what that leaves unverified.
