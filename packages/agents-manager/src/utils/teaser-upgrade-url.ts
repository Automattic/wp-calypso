/**
 * The teaser's upgrade link for the address the user is on.
 *
 * The host builds the link, and the two addresses it returns to, for the address the page loaded
 * at. The Site Editor then changes page without a reload, so there `cancel_to` becomes the current
 * address, and `redirect_to` the current address plus the parameters the host added for a
 * completed upgrade: those its `redirect_to` has and its `cancel_to` does not. Any other screen
 * keeps the host's link, and so does a link that cannot be read.
 * @param upgradeUrl The host's upgrade link, `agentsManagerData.teaser.upgradeUrl`.
 * @param currentUrl The address the user is on.
 */
export function getTeaserUpgradeUrl( upgradeUrl: string, currentUrl: string ): string {
	try {
		const current = new URL( currentUrl );
		if ( ! current.pathname.endsWith( '/site-editor.php' ) ) {
			return upgradeUrl;
		}

		const upgrade = new URL( upgradeUrl );
		const redirectTo = new URL( upgrade.searchParams.get( 'redirect_to' ) ?? '' );
		const cancelTo = new URL( upgrade.searchParams.get( 'cancel_to' ) ?? '' );

		upgrade.searchParams.set( 'cancel_to', current.href );
		redirectTo.searchParams.forEach( ( value, name ) => {
			if ( ! cancelTo.searchParams.has( name ) ) {
				current.searchParams.set( name, value );
			}
		} );
		upgrade.searchParams.set( 'redirect_to', current.href );

		return upgrade.href;
	} catch {
		return upgradeUrl;
	}
}
