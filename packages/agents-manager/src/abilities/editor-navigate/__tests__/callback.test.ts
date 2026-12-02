import { dispatch, select, subscribe } from '@wordpress/data';
import { type Mock, type Mocked, vi } from 'vitest';
import { getEditorHistory } from '../../../utils/editor-history';
import { isEditorPage } from '../../../utils/is-editor-page';
import { editorNavigate, editorNavigateCallback, navigateEditorWithoutSaving } from '../callback';
import type { EditorNavigateIO } from '../callback';

vi.mock( '@wordpress/data', () => ( {
	select: vi.fn( () => undefined ),
	dispatch: vi.fn( () => undefined ),
	resolveSelect: vi.fn( () => undefined ),
	subscribe: vi.fn( () => () => {} ),
} ) );
vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
// Pulled in by the shared menu reader; the block registry plays no part here.
vi.mock( '@wordpress/blocks', () => ( {} ) );
vi.mock( '../../../utils/is-editor-page', () => ( { isEditorPage: vi.fn( () => true ) } ) );
vi.mock( '../../../utils/editor-history', () => ( { getEditorHistory: vi.fn() } ) );

const navigate = vi.fn().mockResolvedValue( undefined );

const departing = { clientId: 'departing-block', templateId: 'theme//page' };

function createIO( overrides: Partial< EditorNavigateIO > = {} ) {
	return {
		saveEverything: vi.fn().mockResolvedValue( undefined ),
		getHistory: vi.fn().mockReturnValue( { navigate } ),
		waitForPage: vi.fn().mockResolvedValue( true ),
		closeCommandPalette: vi.fn(),
		getPostContent: vi.fn().mockReturnValue( departing ),
		getLoadedPageId: vi.fn().mockReturnValue( 456 ),
		restorePostContentEditing: vi.fn().mockResolvedValue( undefined ),
		refreshNavigationBlocks: vi.fn().mockResolvedValue( 2 ),
		navigateWholePage: vi.fn(),
		...overrides,
	} as Mocked< EditorNavigateIO >;
}

beforeEach( () => {
	vi.clearAllMocks();
	// The flow reads the URL for `wp_theme_preview`, so tests must not inherit
	// one another's location.
	window.history.replaceState( {}, '', '/wp-admin/site-editor.php' );
} );

describe( 'editorNavigate', () => {
	it( 'saves, navigates, and reports the arrival once the editor has the page', async () => {
		const io = createIO();

		const result = await editorNavigate( io, { path: '/page/123' } );

		expect( io.saveEverything ).toHaveBeenCalled();
		expect( navigate ).toHaveBeenCalledWith( '/page/123?canvas=edit' );
		expect( io.waitForPage ).toHaveBeenCalledWith( 123 );
		// Restored against the block being left, so the wait cannot settle on
		// the departing page's tree.
		expect( io.restorePostContentEditing ).toHaveBeenCalledWith( departing );
		expect( io.closeCommandPalette ).toHaveBeenCalled();
		expect( result.result.error ).toBeUndefined();
		expect( result ).toMatchObject( {
			result: { success: true, details: { path: '/page/123', refreshedNavigationBlocks: 0 } },
			returnToAgent: true,
		} );
	} );

	// Reading the departure state before the save would name a page the editor
	// has since left, skipping the restore on a switch that really happened.
	it( 'reads the page it is leaving after the save settles', async () => {
		const getLoadedPageId = vi.fn().mockReturnValue( 123 );
		const io = createIO( {
			getLoadedPageId,
			saveEverything: vi.fn( async () => {
				getLoadedPageId.mockReturnValue( 789 );
			} ),
		} );

		await editorNavigate( io, { path: '/page/123' } );

		expect( io.restorePostContentEditing ).toHaveBeenCalledWith( departing );
	} );

	it( 'skips the post-content restore when the page is already open', async () => {
		const io = createIO( { getLoadedPageId: vi.fn().mockReturnValue( 123 ) } );

		const result = await editorNavigate( io, { path: '/page/123' } );

		expect( navigate ).toHaveBeenCalledWith( '/page/123?canvas=edit' );
		// Nothing switched, so there is nothing to restore.
		expect( io.restorePostContentEditing ).not.toHaveBeenCalled();
		expect( result.result.success ).toBe( true );
	} );

	it( 'still restores when the editor was holding a non-page of the same id', async () => {
		// Ids repeat across post types, so "already open" means the page, not
		// whatever else happens to carry that number.
		const io = createIO( { getLoadedPageId: vi.fn().mockReturnValue( undefined ) } );

		await editorNavigate( io, { path: '/page/123' } );

		expect( io.restorePostContentEditing ).toHaveBeenCalledWith( departing );
	} );

	it( 'carries wp_theme_preview through, so navigating stays in the preview', async () => {
		window.history.replaceState(
			{},
			'',
			'/wp-admin/site-editor.php?wp_theme_preview=twentytwentyfive'
		);

		await editorNavigate( createIO(), { path: '/page/123' } );

		expect( navigate ).toHaveBeenCalledWith(
			'/page/123?canvas=edit&wp_theme_preview=twentytwentyfive'
		);
	} );

	it( 'carries wp_theme_preview through the full-page fallback too', async () => {
		window.history.replaceState( {}, '', '/wp-admin/post.php?wp_theme_preview=twentytwentyfive' );
		const io = createIO( { getHistory: vi.fn().mockReturnValue( undefined ) } );

		await editorNavigate( io, { path: '/page/123' } );

		expect( io.navigateWholePage ).toHaveBeenCalledWith(
			'/wp-admin/site-editor.php?p=%2Fpage%2F123&canvas=edit&wp_theme_preview=twentytwentyfive'
		);
	} );

	it( 'saves before navigating, so pending edits are not lost', async () => {
		const order: string[] = [];
		const io = createIO( {
			saveEverything: vi.fn( async () => {
				order.push( 'save' );
			} ),
			getHistory: vi
				.fn()
				.mockReturnValue( { navigate: vi.fn( async () => void order.push( 'navigate' ) ) } ),
		} );

		await editorNavigate( io, { path: '/page/123' } );

		expect( order ).toEqual( [ 'save', 'navigate' ] );
	} );

	it( 'opens the pages list for all-pages, with no page to wait for', async () => {
		const io = createIO();

		const result = await editorNavigate( io, { path: 'all-pages' } );

		// A route with no canvas and no post entity behind it.
		expect( navigate ).toHaveBeenCalledWith( '/page' );
		expect( io.waitForPage ).not.toHaveBeenCalled();
		expect( io.restorePostContentEditing ).not.toHaveBeenCalled();
		expect( result.result.success ).toBe( true );
	} );

	it.each( [
		[ 'a slug', '/page/about' ],
		[ 'a full URL', 'https://example.com/page/12' ],
		[ 'an unrelated route', '/visit' ],
		// `Number` would rewrite these, but the canvas guard binds the raw
		// text — so they must not be accepted at all.
		[ 'a leading-zero id', '/page/00123' ],
		[ 'an id past MAX_SAFE_INTEGER', '/page/90071992547409911' ],
		[ 'a missing path', undefined ],
	] )( 'refuses %s without saving or navigating', async ( _case, path ) => {
		const io = createIO();

		const result = await editorNavigate( io, { path } );

		expect( result.result.success ).toBe( false );
		expect( io.saveEverything ).not.toHaveBeenCalled();
		expect( io.navigateWholePage ).not.toHaveBeenCalled();
	} );

	it( 'refuses to report success when the editor never loads the page', async () => {
		const io = createIO( { waitForPage: vi.fn().mockResolvedValue( false ) } );

		const result = await editorNavigate( io, { path: '/page/7' } );

		expect( result.result.success ).toBe( false );
		expect( result.result.error ).toContain( 'did not finish loading' );
		// The backend echoes `message` to the user, so the agent instruction
		// must stay in `error` — the raw-text bug this split fixed.
		expect( result.result.message ).toBe( 'That page did not finish opening.' );
		// The agent must not edit a page the editor may not be showing.
		expect( io.restorePostContentEditing ).not.toHaveBeenCalled();
		expect( io.refreshNavigationBlocks ).not.toHaveBeenCalled();
	} );

	it( 'falls back to a whole-page load when there is no router', async () => {
		const io = createIO( { getHistory: vi.fn().mockReturnValue( undefined ) } );

		const result = await editorNavigate( io, { path: '/page/9' } );

		expect( io.saveEverything ).toHaveBeenCalled();
		expect( io.navigateWholePage ).toHaveBeenCalledWith(
			'/wp-admin/site-editor.php?p=%2Fpage%2F9&canvas=edit'
		);
		expect( result.result.details ).toMatchObject( { path: '/page/9', fullPageLoad: true } );
		// The backend acks this tool from the envelope, so the result must be
		// delivered — the navigation waits for the stream to close.
		expect( result.returnToAgent ).toBe( true );
		expect( io.waitForPage ).not.toHaveBeenCalled();
	} );

	it( 'keeps a whole-page load inside a subdirectory install', async () => {
		window.history.replaceState( {}, '', '/wordpress/wp-admin/post.php?post=9&action=edit' );
		const io = createIO( { getHistory: vi.fn().mockReturnValue( undefined ) } );

		await editorNavigate( io, { path: '/page/9' } );

		expect( io.navigateWholePage ).toHaveBeenCalledWith(
			'/wordpress/wp-admin/site-editor.php?p=%2Fpage%2F9&canvas=edit'
		);
	} );

	it( 'omits the canvas from a whole-page load of the pages list', async () => {
		const io = createIO( { getHistory: vi.fn().mockReturnValue( undefined ) } );

		await editorNavigate( io, { path: 'all-pages' } );

		expect( io.navigateWholePage ).toHaveBeenCalledWith( '/wp-admin/site-editor.php?p=%2Fpage' );
	} );

	it.each( [ 'page/123', '/page/123', '/page/123/' ] )(
		'normalizes %s to the canonical path',
		async ( path ) => {
			const io = createIO();

			const result = await editorNavigate( io, { path } );

			expect( navigate ).toHaveBeenCalledWith( '/page/123?canvas=edit' );
			expect( result.result.details ).toMatchObject( { path: '/page/123' } );
		}
	);

	it( 'refreshes navigation blocks only when asked, and reports how many', async () => {
		const io = createIO();

		const withRefresh = await editorNavigate( io, {
			path: '/page/123',
			refresh_navigation: true,
		} );

		expect( io.refreshNavigationBlocks ).toHaveBeenCalled();
		expect( withRefresh.result.details ).toMatchObject( {
			refreshNavigation: true,
			refreshedNavigationBlocks: 2,
		} );
	} );

	it( 'prefers the agent’s own summary as the message', async () => {
		const io = createIO();

		const result = await editorNavigate( io, {
			path: '/page/5',
			summary: 'Opened the About page.',
		} );

		expect( result.result.message ).toBe( 'Opened the About page.' );
	} );

	// The route has changed by the time a later step throws; put back, the
	// source binding would read the arrival as the user leaving.
	it( 'says it navigated when a step after the route change fails', async () => {
		const io = createIO( {
			restorePostContentEditing: vi.fn().mockRejectedValue( new Error( 'restore failed' ) ),
		} );

		const result = await editorNavigate( io, { path: '/page/3' } );

		expect( result.result.success ).toBe( false );
		expect( result.result.details ).toMatchObject( { navigated: true } );
	} );

	it( 'reports a failed save as an error instead of claiming arrival', async () => {
		const io = createIO( {
			saveEverything: vi.fn().mockRejectedValue( new Error( 'save failed' ) ),
		} );

		const result = await editorNavigate( io, { path: '/page/3' } );

		expect( navigate ).not.toHaveBeenCalled();
		expect( result.result.success ).toBe( false );
		expect( result.result.error ).toContain( 'save failed' );
		// Not "I could not open that page" — the edits are the thing at risk.
		expect( result.result.message ).toContain( 'could not save' );
	} );

	it( 'names the pages list, not “that page”, when the list fails to open', async () => {
		const io = createIO( {
			getHistory: vi
				.fn()
				.mockReturnValue( { navigate: vi.fn().mockRejectedValue( new Error( 'boom' ) ) } ),
		} );

		const result = await editorNavigate( io, { path: 'all-pages' } );

		expect( result.result.message ).toBe( 'I could not open the pages list.' );
	} );
} );

describe( 'editorNavigateCallback', () => {
	it.each( [
		{ sent: 'false', refreshes: false },
		{ sent: 'true', refreshes: false },
		{ sent: true, refreshes: true },
	] )( 'treats refresh_navigation $sent as $refreshes', async ( { sent, refreshes } ) => {
		const io = createIO();

		const result = await editorNavigate( io, {
			path: '/page/123',
			refresh_navigation: sent as boolean,
		} );

		expect( io.refreshNavigationBlocks ).toHaveBeenCalledTimes( refreshes ? 1 : 0 );
		expect( result.result.details ).toMatchObject( { refreshNavigation: refreshes } );
	} );

	it( 'ignores a summary that is not a string, which `message` must be', async () => {
		const result = await editorNavigate( createIO(), {
			path: '/page/123',
			summary: 12 as unknown as string,
		} );

		expect( typeof result.result.message ).toBe( 'string' );
		expect( result.result.message ).toContain( '/page/123' );
	} );

	it( 'refuses to navigate when the editor is not open', async () => {
		( isEditorPage as Mock ).mockReturnValue( false );

		const result = await editorNavigateCallback( { path: '/page/123' } );

		expect( result.result.success ).toBe( false );
		expect( result.result.error ).toContain( 'editor is not open' );
	} );

	// Every other test injects the IO, so these are the only cover for the
	// wiring itself: the stores each step actually reads and writes.
	describe( 'through the stores', () => {
		const saveEditedEntityRecord = vi.fn();
		const editEntityRecord = vi.fn();
		const setBlockEditingMode = vi.fn();
		const closeCommandPalette = vi.fn();

		let editor: {
			pageId: number;
			templateId: string;
			renderingMode: string;
			content: string;
			clientId?: string;
			mode: string;
			blocks: string[];
		};
		let listeners: [ () => void, string ][];

		/** Changes the editor, and notifies the one store the change is in. */
		const update = async ( storeName: string, changes: Partial< typeof editor > ) => {
			Object.assign( editor, changes );
			listeners.forEach( ( [ listener, name ] ) => name === storeName && listener() );

			await vi.advanceTimersByTimeAsync( 0 );
		};

		/** Starts the navigation, up to its wait for the page. */
		const open = async () => {
			const onSettled = vi.fn();
			editorNavigateCallback( { path: '/page/123' } ).then( onSettled );

			await vi.advanceTimersByTimeAsync( 0 );

			return onSettled;
		};

		beforeEach( () => {
			vi.useFakeTimers();
			editor = {
				pageId: 456,
				...departing,
				renderingMode: 'template-locked',
				content: '<!-- wp:paragraph /-->',
				mode: 'contentOnly',
				blocks: [ 'paragraph' ],
			};
			listeners = [];

			( isEditorPage as Mock ).mockReturnValue( true );
			( getEditorHistory as Mock ).mockReturnValue( { navigate } );
			( subscribe as Mock ).mockImplementation( ( listener: () => void, name: string ) => {
				listeners.push( [ listener, name ] );
				return () => {};
			} );
			( select as Mock ).mockImplementation( ( store: string ) => {
				switch ( store ) {
					case 'core':
						return {
							__experimentalGetDirtyEntityRecords: () => [
								{ kind: 'postType', name: 'page', key: 456 },
								{ kind: 'postType', name: 'wp_navigation', key: 7 },
							],
						};
					case 'core/editor':
						return {
							getCurrentPostId: () => editor.pageId,
							getCurrentPostType: () => 'page',
							getCurrentTemplateId: () => editor.templateId,
							getEditedPostContent: () => editor.content,
							getRenderingMode: () => editor.renderingMode,
						};
					case 'core/block-editor':
						return {
							getBlocksByName: ( name: string ) =>
								name === 'core/post-content' && editor.clientId ? [ editor.clientId ] : [],
							getBlockEditingMode: () => editor.mode,
							getBlocks: ( clientId: string ) =>
								clientId === ( editor.clientId ?? '' ) ? editor.blocks : [ 'template-block' ],
						};
				}
			} );
			( dispatch as Mock ).mockImplementation( ( store: string ) => {
				switch ( store ) {
					case 'core':
						return { editEntityRecord, saveEditedEntityRecord };
					case 'core/commands':
						return { close: closeCommandPalette };
					case 'core/block-editor':
						return {
							setBlockEditingMode,
							__unstableMarkNextChangeAsNotPersistent: vi.fn(),
						};
				}
			} );
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		it( 'saves, routes, and re-enables the destination', async () => {
			const onSettled = await open();

			// The editor settles on the destination, which brings its own block.
			await update( 'core/editor', { pageId: 123, clientId: 'arriving-block' } );

			expect( saveEditedEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 456, {
				throwOnError: true,
			} );
			// Menus follow core's save, which publishes them instead of leaving a
			// menu built this turn as a draft.
			expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'wp_navigation', 7, {
				status: 'publish',
			} );
			expect( editEntityRecord ).toHaveBeenCalledTimes( 1 );
			expect( navigate ).toHaveBeenCalledWith( '/page/123?canvas=edit' );
			expect( closeCommandPalette ).toHaveBeenCalled();
			expect( setBlockEditingMode ).toHaveBeenCalledWith( 'arriving-block', 'default' );
			expect( onSettled.mock.calls[ 0 ][ 0 ].result.success ).toBe( true );
		} );

		it.each( [ 'contentOnly', 'default' ] )(
			'does not wait for a new block when the pages share a template, in %s mode',
			async ( mode ) => {
				const onSettled = await open();

				await update( 'core/editor', { pageId: 123, mode } );

				expect( onSettled ).toHaveBeenCalled();
				expect( setBlockEditingMode ).toHaveBeenCalledWith( departing.clientId, 'default' );
			}
		);

		it( 'waits for the new block of another template, and for core to restrict it', async () => {
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123, templateId: 'theme//wide' } );
			await update( 'core/block-editor', {
				clientId: 'arriving-block',
				mode: 'default',
				blocks: [],
			} );
			expect( onSettled ).not.toHaveBeenCalled();

			await update( 'core/block-editor', { mode: 'contentOnly' } );
			expect( onSettled ).toHaveBeenCalled();
			expect( setBlockEditingMode ).toHaveBeenCalledWith( 'arriving-block', 'default' );
		} );

		it( "waits for the page's blocks in a kept block", async () => {
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123, blocks: [] } );
			expect( onSettled ).not.toHaveBeenCalled();

			await update( 'core/block-editor', { blocks: [ 'paragraph' ] } );
			expect( onSettled ).toHaveBeenCalled();
		} );

		it( 'does not wait for the blocks of an empty page', async () => {
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123, blocks: [], content: '\n' } );

			expect( onSettled ).toHaveBeenCalled();
		} );

		it( 'restores nothing, and does not wait, while the template stays hidden', async () => {
			Object.assign( editor, { clientId: undefined, renderingMode: 'post-only' } );
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123 } );

			expect( onSettled ).toHaveBeenCalled();
			expect( setBlockEditingMode ).not.toHaveBeenCalled();
		} );

		it( 'waits for the block of a page opened from another template', async () => {
			Object.assign( editor, { templateId: '', renderingMode: 'post-only', mode: 'disabled' } );
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123, clientId: undefined } );
			await update( 'core/editor', { templateId: departing.templateId } );
			expect( onSettled ).not.toHaveBeenCalled();

			await update( 'core/block-editor', { clientId: 'arriving-block' } );
			expect( setBlockEditingMode ).toHaveBeenCalledWith( 'arriving-block', 'default' );
		} );

		it( 'waits for the block of a blank page when the tree was empty before too', async () => {
			Object.assign( editor, { clientId: undefined, blocks: [], content: '' } );
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123 } );
			expect( onSettled ).not.toHaveBeenCalled();

			await update( 'core/block-editor', { clientId: 'arriving-block' } );
			expect( setBlockEditingMode ).toHaveBeenCalledWith( 'arriving-block', 'default' );
		} );

		it( 'does not take two unknown templates for the same one', async () => {
			editor.templateId = '';
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123 } );

			expect( onSettled ).not.toHaveBeenCalled();
		} );

		it( 'restores the kept block once the template catches up', async () => {
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123, templateId: '' } );
			expect( onSettled ).not.toHaveBeenCalled();

			await update( 'core/editor', { templateId: departing.templateId } );
			expect( setBlockEditingMode ).toHaveBeenCalledWith( departing.clientId, 'default' );
		} );

		it( 'opens a page with no post-content block, and restores nothing', async () => {
			editor.clientId = undefined;
			const onSettled = await open();

			await update( 'core/editor', { pageId: 123 } );
			await vi.runAllTimersAsync();

			expect( onSettled.mock.calls[ 0 ][ 0 ].result.success ).toBe( true );
			expect( setBlockEditingMode ).not.toHaveBeenCalled();
		} );
	} );
} );

describe( 'navigateEditorWithoutSaving', () => {
	it( 'moves without saving the unsaved changes, and answers with the summary', async () => {
		const saveEditedEntityRecord = vi.fn();
		( getEditorHistory as Mock ).mockReturnValue( { navigate } );
		( select as Mock ).mockReturnValue( {
			__experimentalGetDirtyEntityRecords: () => [ { kind: 'postType', name: 'page', key: 456 } ],
		} );
		( dispatch as Mock ).mockReturnValue( { saveEditedEntityRecord } );

		const { result } = await navigateEditorWithoutSaving( 'all-pages', 'Opened the pages list.' );

		expect( navigate ).toHaveBeenCalledWith( '/page' );
		expect( saveEditedEntityRecord ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( { success: true, message: 'Opened the pages list.' } );
	} );
} );
