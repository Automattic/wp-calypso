import { getTeaserUpgradeUrl } from '../teaser-upgrade-url';

const SITE = 'https://example.wordpress.com/wp-admin';

/**
 * The upgrade link as the host builds it for an address: `cancel_to` is the address, and
 * `redirect_to` the address with the two flags a completed upgrade returns with.
 * @param address The address the page loaded at.
 */
function hostUpgradeUrl( address: string ): string {
	const redirectTo = new URL( address );
	redirectTo.searchParams.set( 'ai-open', 'true' );
	redirectTo.searchParams.set( 'agent-ready', 'true' );

	const upgradeUrl = new URL( 'https://wordpress.com/setup/plan-upgrade?feature=big-sky' );
	upgradeUrl.searchParams.set( 'redirect_to', redirectTo.href );
	upgradeUrl.searchParams.set( 'cancel_to', address );

	return upgradeUrl.href;
}

describe( 'getTeaserUpgradeUrl', () => {
	it( 'returns to the Site Editor page the user moved to, keeping the completed upgrade’s flags', () => {
		const pageA = `${ SITE }/site-editor.php?p=%2Fpage%2F10&canvas=edit`;
		const pageB = `${ SITE }/site-editor.php?p=%2Fpage%2F20&canvas=edit`;

		const upgradeUrl = new URL( getTeaserUpgradeUrl( hostUpgradeUrl( pageA ), pageB ) );

		expect( upgradeUrl.searchParams.get( 'cancel_to' ) ).toBe( pageB );
		expect( upgradeUrl.searchParams.get( 'redirect_to' ) ).toBe(
			`${ pageB }&ai-open=true&agent-ready=true`
		);
		expect( upgradeUrl.searchParams.get( 'feature' ) ).toBe( 'big-sky' );
	} );

	it( 'keeps the host’s link in the post editor, where each page is its own page load', () => {
		const hostUrl = hostUpgradeUrl( `${ SITE }/post.php?post=10&action=edit` );

		expect( getTeaserUpgradeUrl( hostUrl, `${ SITE }/post-new.php` ) ).toBe( hostUrl );
	} );

	it.each( [
		[ 'is not a URL', 'not a url' ],
		[ 'has no return addresses', 'https://wordpress.com/setup/plan-upgrade?feature=big-sky' ],
	] )( 'keeps a link that %s', ( _, hostUrl ) => {
		expect( getTeaserUpgradeUrl( hostUrl, `${ SITE }/site-editor.php?canvas=edit` ) ).toBe(
			hostUrl
		);
	} );
} );
