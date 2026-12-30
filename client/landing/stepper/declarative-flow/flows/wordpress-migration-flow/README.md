# WordPress Migration Flow

Follows a WordPress migration to WordPress.com, from connecting the source to the copy finishing. It holds no state of its own: its one step (`wordpress-migration`) reads the migration's status and configuration and shows the view they call for, checking again as the migration moves on.

### How people get here

- `site-migration`'s prepare step, once it has configured the migration.
- The `wpcom-migration` plugin, after connecting the source to WordPress.com: wpcom's `/migration-plugin/destination` answers with this flow's URL.

### Query Parameters

- `siteId` - **Required** - The destination site. Everything else comes from the site and its migration.
- `ref` - Where the migration started, carried on to the dashboard.

### Views

- **Connect your site**: install our plugin on the source and connect it, or add a migration key by hand. A run that failed on connecting comes back here, on the key.
- **Plugin connected**: start copying.
- **Before we copy your site** / **Your migration stopped**: the findings from a paused or failed run, to accept, fix (change the address, upgrade the plan) or try again. **Back** returns to connecting.
- **Something went wrong**: a failed run the server handed to our team. They give our team access, or take the migration back and see it as it failed.
- **Copying your site**, then **Your site is copied**, which goes on to the site's dashboard.
- **We couldn't load your migration**: the migration, or a status or connection the step doesn't know, can't be read yet. It keeps checking.

### Where it leaves for

- A migration our team has taken on: the site's migration page in the dashboard (share access, after handing off).
- A completed or cancelled migration: the site's dashboard.
- Changing the source: `site-migration`'s identify, with the site.
- A link with no site, or a migration they can't read and a site that isn't theirs: `site-migration`'s identify, to start their own.
- Upgrading the plan: `plan-upgrade`, which returns here.

## Testing Instructions

1. Go to `/setup/site-migration`, enter a WordPress site you can install plugins on, and pick or buy a destination.
2. After prepare, verify you land on `/setup/wordpress-migration/wordpress-migration?siteId=<id>` on **Connect your site**.
3. Install and connect the Migrate to WordPress.com plugin on the source. Verify the plugin sends you back to this flow, and that the step moves to **Plugin connected** (also in the original tab, without reloading).
4. Start copying. Verify the progress, then **Your site is copied**, then the site's dashboard.
5. Open the flow's URL for a site you don't administer, and with no `siteId`. Verify both go to `site-migration`'s identify.

## Owned by

@Automattic/jetpack-avalon
