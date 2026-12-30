import type { FrameLocator, Locator, Page } from 'playwright';

export type AddPluginsTab =
	'Discover' | 'Premium' | 'Featured' | 'Popular' | 'Recommended' | 'Favorites';

const selectors = {
	tabs: '.wp-filter .filter-links',
	pluginCard: ( slug: string ) => `.plugin-card-${ slug }`,
	pluginCards: '.plugin-card',
	// Not the More Details links of the plugins a card depends on.
	pluginActionButtons: '.plugin-action-buttons',
	detailsFrame: '#TB_iframeContent',
	closeDetailsButton: '#TB_closeWindowButton',
	upgradeBanner: '.wpcom-plugins-upsell',
	uploadForm: '.upload-plugin-wrap',
	// Live search marks the page while it waits for results.
	searchLoading: 'body.loading-content',
};

/**
 * Represents WP Admin's Add Plugins screen (Plugins › Add Plugins).
 *
 * On WordPress.com it has the Discover and Premium tabs, an upgrade banner on sites whose
 * plan can't install plugins, and WordPress.com's buttons on the plugin cards.
 */
export class AddPluginsPage {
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
	 * Opens Add Plugins on a site, on its default tab.
	 *
	 * Simple sites redirect `plugin-install.php` to their own copy of the screen, which drops
	 * the query string, so this opens the screen and leaves choosing a tab to `clickTab`.
	 *
	 * @param {string} siteURL URL of the site, with its protocol.
	 */
	async visit( siteURL: string ): Promise< void > {
		await this.page.goto( new URL( '/wp-admin/plugin-install.php', siteURL ).href, {
			timeout: 30 * 1000,
		} );
		await this.page.getByRole( 'heading', { name: 'Add Plugins', level: 1 } ).waitFor();
	}

	/**
	 * Returns the link of a tab of the screen.
	 *
	 * @param {AddPluginsTab} tab Name of the tab.
	 */
	getTab( tab: AddPluginsTab ): Locator {
		return this.page.locator( selectors.tabs ).getByRole( 'link', { name: tab, exact: true } );
	}

	/**
	 * Opens a tab of the screen.
	 *
	 * @param {AddPluginsTab} tab Name of the tab.
	 */
	async clickTab( tab: AddPluginsTab ): Promise< void > {
		await this.getTab( tab ).click();
		await this.page
			.locator( selectors.tabs )
			.locator( 'a[aria-current="page"]', { hasText: tab } )
			.waitFor();
	}

	/**
	 * Returns a section of the Discover tab.
	 *
	 * @param {string} title Heading of the section.
	 */
	getSection( title: string ): Locator {
		return this.page.getByRole( 'region', { name: title, exact: true } );
	}

	/**
	 * Follows a section's Browse all link to the tab that lists all its plugins.
	 *
	 * @param {string} label The link's accessible name, such as "Browse all premium plugins".
	 */
	async clickBrowseAll( label: string ): Promise< void > {
		await this.page.getByRole( 'link', { name: label, exact: true } ).click();
		await this.page.waitForLoadState( 'load' );
	}

	/**
	 * Returns the card of a plugin, in the whole screen or in a part of it.
	 *
	 * @param {string} slug Plugin slug, such as "woocommerce".
	 * @param {Locator} [within] Part of the screen to look in, such as a section.
	 */
	getPluginCard( slug: string, within?: Locator ): Locator {
		return ( within ?? this.page ).locator( selectors.pluginCard( slug ) );
	}

	/**
	 * Returns every plugin card shown, in the whole screen or in a part of it.
	 *
	 * @param {Locator} [within] Part of the screen to look in, such as a section.
	 */
	getPluginCards( within?: Locator ): Locator {
		return ( within ?? this.page ).locator( selectors.pluginCards );
	}

	/**
	 * Searches the Plugin Directory from the search box, and waits for the results.
	 *
	 * Enter searches at once, whether the screen's live search has started listening yet or
	 * the form is submitted instead.
	 *
	 * @param {string} keyword What to search for: one word, as live search encodes the URL twice.
	 * @param {Object} [param1] Keyed parameters.
	 * @param {'Keyword' | 'Author' | 'Tag'} [param1.by] What to search by. Defaults to Keyword.
	 */
	async search(
		keyword: string,
		{ by = 'Keyword' }: { by?: 'Keyword' | 'Author' | 'Tag' } = {}
	): Promise< void > {
		await this.page.getByRole( 'combobox', { name: 'Search plugins by:' } ).selectOption( by );
		const searchbox = this.page.getByRole( 'searchbox', { name: 'Search Plugins' } );
		await searchbox.fill( keyword );
		await searchbox.press( 'Enter' );
		await this.page.waitForURL( new RegExp( `[?&]s=${ encodeURIComponent( keyword ) }(&|$)` ) );
		await this.page.locator( selectors.searchLoading ).waitFor( { state: 'detached' } );
	}

	/**
	 * Opens a plugin's details modal from its card's More Details link.
	 *
	 * @param {string} slug Plugin slug, such as "woocommerce".
	 * @param {Locator} [within] Part of the screen the card is in, such as a section.
	 * @returns {FrameLocator} The modal's content.
	 */
	async openPluginDetails( slug: string, within?: Locator ): Promise< FrameLocator > {
		await this.getPluginCard( slug, within )
			.locator( selectors.pluginActionButtons )
			.getByRole( 'link', { name: /^More information about / } )
			.click();

		const details = this.page.frameLocator( selectors.detailsFrame );
		await details.getByRole( 'heading', { level: 2 } ).first().waitFor();
		return details;
	}

	/**
	 * Closes the plugin details modal.
	 */
	async closePluginDetails(): Promise< void > {
		await this.page.locator( selectors.closeDetailsButton ).click();
		await this.page.locator( selectors.detailsFrame ).waitFor( { state: 'hidden' } );
	}

	/**
	 * Returns the banner that asks a site to upgrade its plan before installing plugins.
	 */
	getUpgradeBanner(): Locator {
		return this.page.locator( selectors.upgradeBanner );
	}

	/**
	 * Returns the "One more step" dialog, which explains moving the site to WP Cloud when the
	 * move has something to warn about, such as a new site address.
	 */
	getMoveToCloudDialog(): Locator {
		return this.page.getByRole( 'dialog', { name: 'One more step' } );
	}

	/**
	 * Accepts the move to WP Cloud in the "One more step" dialog.
	 */
	async continueMoveToCloud(): Promise< void > {
		await this.getMoveToCloudDialog().getByRole( 'button', { name: 'Continue' } ).click();
	}

	/**
	 * Opens the form to upload a plugin's zip file.
	 *
	 * @returns {Locator} The form, with any upgrade notice above it.
	 */
	async clickUploadPlugin(): Promise< Locator > {
		await this.page.getByRole( 'button', { name: 'Upload Plugin' } ).click();
		const form = this.page.locator( selectors.uploadForm );
		await form.waitFor();
		return form;
	}
}
