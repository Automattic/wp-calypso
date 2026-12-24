import { Locator, Page } from 'playwright';

/**
 * Component representing the site launch celebration modal.
 *
 * This modal appears in the Dashboard or in the site's wp-admin after a site is launched. The two
 * have different headings: "Your site is live!" and "Congrats, your site is live!".
 */
export class LaunchCelebrationComponent {
	private page: Page;
	readonly heading: Locator;

	/**
	 * Constructs an instance of the component.
	 *
	 * @param {Page} page The underlying page.
	 */
	constructor( page: Page ) {
		this.page = page;
		this.heading = this.page.getByRole( 'heading', { name: /your site is live!/i } );
	}

	/**
	 * Validates that the launch celebration modal is visible.
	 *
	 * Waits for its heading to appear on the page.
	 */
	async validateVisible(): Promise< void > {
		await this.heading.waitFor( { timeout: 30 * 1000 } );
	}
}
