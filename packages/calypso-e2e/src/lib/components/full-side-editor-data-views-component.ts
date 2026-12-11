import { Page } from 'playwright';
import { EditorComponent } from './editor-component';

const selectors = {
	dataViews: '.dataviews-wrapper',
	titleField: '.dataviews-title-field',
};

/**
 * Represents an instance of the WordPress.com FSE Editor's DataViews.
 * This is used for data layouts (e.g. tables, grids, and lists).
 */
export class FullSiteEditorDataViewsComponent {
	private page: Page;
	private editor: EditorComponent;

	/**
	 * Constructs an instance of the component.
	 *
	 * @param {Page} page The underlying page.
	 * @param {EditorComponent} editor The EditorComponent instance.
	 */
	constructor( page: Page, editor: EditorComponent ) {
		this.page = page;
		this.editor = editor;
	}

	/**
	 * Searches for the item, then clicks its title field, matching the exact text.
	 *
	 * Searching first keeps the grid from rendering a preview of every other item,
	 * which on slow sites can starve the main thread before the item shows up.
	 */
	async clickPrimaryFieldByExactText( primaryFieldText: string ): Promise< void > {
		const editorParent = await this.editor.parent();
		const dataViews = editorParent.locator( selectors.dataViews );
		const titleFields = dataViews.locator( selectors.titleField );

		await dataViews.getByRole( 'searchbox' ).fill( primaryFieldText );

		// The search is debounced: a click before the filtered grid replaces the
		// unfiltered one lands on a card that is about to unmount.
		await titleFields.first().waitFor( { state: 'attached' } );
		await titleFields
			.filter( { hasNotText: primaryFieldText } )
			.first()
			.waitFor( { state: 'detached' } );

		await dataViews
			.getByRole( 'button', { name: primaryFieldText, exact: true } )
			.and( titleFields )
			.click();
	}
}
