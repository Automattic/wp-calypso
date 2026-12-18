## Unreleased

- Added `apple_pay_flow` to `WPCOMTransactionEndpointPaymentDetails`, which says how the buyer paid with Apple Pay: `'native'` or `'qr_code'`.
- Added `getStaticSiteImportHost()`, which reads the host from an address given with or without its scheme.
- Added helpers that read a static site import session's progress: `getStaticSiteImportStep()`, `getStaticSiteImportOverallProgress()`, `getStaticSiteImportStepProgress()`, the `getStaticSiteImport*Activity()` labels, `getStaticSiteImportCopyCount()`, `formatStaticSiteImportCount()`, `formatStaticSiteImportDuration()` and `decodeStaticSiteImportPath()`.
- When `fetchIpsTagList()` fails, the error it throws now has the original error as its `cause`.
- `logToLogstash()` no longer rejects when the log can't be delivered (a network error, a 429, or a 5xx answer such as 503); the log is dropped. It still rejects on any other 4xx answer or params that can't be serialized.
- Breaking: Require `@wordpress/dataviews` ^22.2.0, `@wordpress/html-entities` ^5.3.0, `@wordpress/i18n` ^7.3.0 and `@wordpress/url` ^5.3.0.
- Breaking: Removed `'commerce-garden'` from `FetchSiteType`.
- Breaking: Removed the `garden` option from `fetchDomains()` and the `FetchDomainsOptions` type.
- Breaking: Removed `is_garden`, `garden_name`, `garden_partner` and `garden_is_provisioned` from `Site` and `SITE_FIELDS`.
- Breaking: Removed `garden_site_count` from `User`.
- Breaking: Removed the Reader Shelves fetchers, mutators and types (`fetchReadShelves()`, `createReadShelf()`, `ReadShelf` and the rest of `read-shelves`), along with `fetchReadShelfPosts()` and `fetchReadShelfDiscover()`.
- Breaking: Removed `fetchReadConversations()`.

## 1.0.0

- Initial version of `@automattic/api-core`.
