import { Page } from 'playwright';
import { completeJetpackSso } from './jetpack-sso';

/**
 * Represents the Jetpack Settings page in WP-Admin.
 */
export class JetpackDashboardPage {
	private page: Page;

	/**
	 * Constructs an instance of the page.
	 *
	 * @param {Page} page Instance of the Page object.
	 */
	constructor( page: Page ) {
		this.page = page;
	}

	/**
	 * Navigates to the Jetpack Settings page for a site.
	 *
	 * Note that this method will not work for non-AT sites.
	 *
	 * @param {string} siteSlug Site slug.
	 */
	async visit( siteSlug: string ) {
		await this.page.goto(
			`https://${ siteSlug }/wp-admin/admin.php?page=jetpack-settings#/settings`,
			{ timeout: 15 * 1000 }
		);
		await completeJetpackSso( this.page );
	}

	/**
	 * Waits for My Jetpack › Features, where Settings sends a site that has no tab left on it.
	 */
	async waitForFeaturesInMyJetpack() {
		await this.page.waitForURL( /[?&]page=my-jetpack\b/ );
		await this.page.getByRole( 'tab', { name: 'Features', selected: true } ).waitFor();
	}
}
