import { dispatch, resolveSelect, select } from '@wordpress/data';
import { type Mock, type MockInstance, vi } from 'vitest';
import { bindToEditorPath } from '../../../utils/canvas-guard';
import { checkpointKeys, getCheckpoint, hasCheckpoint } from '../../../utils/checkpoints';
import { getEditorHistory } from '../../../utils/editor-history';
import { isEditorPage } from '../../../utils/is-editor-page';
import {
	addNavigationItem,
	getMenuIdsToRelabel,
	prefetchMenus,
	readMenuItems,
	removeNavigationItem,
	renameNavigationItem,
} from '../../../utils/navigation-menu';
import {
	getPageTitle,
	getPageUrl,
	getSavedPageTitle,
	setPageTitle,
} from '../../../utils/page-title';
import { logSiteMetadata, logSiteSession } from '../../../utils/session-log';
import { setSiteMetadata } from '../../../utils/site-metadata';
import { getSiteRecord } from '../../../utils/site-record';
import { setSiteTitle } from '../../../utils/site-title';
import { navigateEditorWithoutSaving } from '../../editor-navigate/callback';
import { editEntityRecordCallback, getCheckpointKeys } from '../callback';
import { confirmDeletion } from '../confirm-deletion';
import { buildNavigationItems, checkMenuRecord } from '../navigation-items';

vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
// Reached through the checkpoint engine's tool-call lookup.
vi.mock( '@automattic/agenttic-client', () => ( { getAgentManager: vi.fn() } ) );
vi.mock( '@wordpress/data', () => ( {
	dispatch: vi.fn(),
	resolveSelect: vi.fn(),
	select: vi.fn(),
} ) );
vi.mock( '../../../utils/is-editor-page', () => ( { isEditorPage: vi.fn( () => true ) } ) );
// Reached through the checkpoint engine, and it registers a store on import —
// which the mocked `@wordpress/data` above cannot serve.
vi.mock( '@wordpress/blocks', () => ( { serialize: vi.fn( () => '' ) } ) );
vi.mock( '../../../utils/navigation-menu', () => ( {
	MENU_FIELDS: [ 'blocks', 'content' ],
	addNavigationItem: vi.fn( async () => [] ),
	getMenuIdsToRelabel: vi.fn( async () => [ 10 ] ),
	// The checkpoint recorder snapshots and discards menus through these.
	isSameMenuId: ( a: unknown, b: unknown ) => String( a ) === String( b ),
	prefetchMenus: vi.fn(),
	readMenuItems: vi.fn( async () => [] ),
	removeNavigationItem: vi.fn( async () => [] ),
	renameNavigationItem: vi.fn(),
} ) );
vi.mock( '../../../utils/page-title', () => ( {
	getPageTitle: vi.fn( async () => 'About' ),
	getPageUrl: vi.fn( async () => '/about/' ),
	getSavedPageTitle: vi.fn( async () => 'About' ),
	setPageTitle: vi.fn(),
} ) );
vi.mock( '../../../utils/session-log', () => ( {
	logSiteMetadata: vi.fn(),
	logSiteSession: vi.fn(),
} ) );
// The getters are what the checkpoint engine reads to snapshot these domains.
vi.mock( '../../../utils/site-metadata', () => ( {
	getSiteMetadata: vi.fn( () => ( { existing: true } ) ),
	setSiteMetadata: vi.fn( ( changes ) => ( { existing: true, ...changes } ) ),
} ) );
vi.mock( '../../../utils/site-title', () => ( {
	getSiteTitle: vi.fn( () => 'Old Site' ),
	setSiteTitle: vi.fn(),
} ) );
vi.mock( '../confirm-deletion', () => ( { confirmDeletion: vi.fn( async () => true ) } ) );
vi.mock( '../navigation-items', () => ( {
	buildNavigationItems: vi.fn( async ( _id, record ) => record ),
	checkMenuRecord: vi.fn(),
} ) );
vi.mock( '../../../utils/site-record', () => ( {
	getSiteRecord: vi.fn( () => ( { show_on_front: 'page', page_on_front: 3 } ) ),
} ) );
vi.mock( '../../../utils/editor-history', () => ( {
	getEditorHistory: vi.fn( () => ( {} ) ),
} ) );
vi.mock( '../../../utils/canvas-guard', () => ( {
	bindToEditorPath: vi.fn( () => vi.fn() ),
} ) );
vi.mock( '../../editor-navigate/callback', () => ( {
	PAGES_LIST_PATH: 'all-pages',
	navigateEditorWithoutSaving: vi.fn( async () => ( { result: { success: true } } ) ),
} ) );

const saveEntityRecord = vi.fn( async () => ( { id: 7, title: 'About', link: '/about/' } ) );
const editEntityRecord = vi.fn();
const deleteEntityRecord = vi.fn();

const page = ( recordId?: number ) => ( {
	entityType: 'postType',
	entityName: 'page',
	...( recordId ? { recordId } : {} ),
} );

const post = ( recordId?: number ) => ( {
	entityType: 'postType',
	entityName: 'post',
	...( recordId ? { recordId } : {} ),
} );

const menu = ( recordId?: number ) => ( {
	entityType: 'postType',
	entityName: 'wp_navigation',
	...( recordId ? { recordId } : {} ),
} );

const site = { entityType: 'root', entityName: 'site' };

// Every refusal logs once; the spy keeps the run quiet and pins the prefix.
let consoleError: MockInstance;

beforeEach( () => {
	vi.clearAllMocks();
	consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
	( select as Mock ).mockReturnValue( undefined );
	( dispatch as Mock ).mockReturnValue( {
		saveEntityRecord,
		editEntityRecord,
		deleteEntityRecord,
	} );
	( resolveSelect as Mock ).mockReturnValue( {
		getEditedEntityRecord: vi.fn().mockResolvedValue( {} ),
		getEntityRecord: vi.fn().mockResolvedValue( { title: { raw: 'About' } } ),
	} );
} );

afterEach( () => consoleError.mockRestore() );

describe( 'getCheckpointKeys', () => {
	it.each( [
		{
			case: 'a page rename, which moves the menu with it',
			edits: [ { ...page( 7 ), record: { title: 'About us' } } ],
			expected: [ checkpointKeys.PAGE, checkpointKeys.NAVIGATION ],
		},
		{
			// A post title is not checkpointed, as in Big Sky.
			case: 'a post rename',
			edits: [ { ...post( 7 ), record: { title: 'Hello' } } ],
			expected: [],
		},
		{
			// Only the title is restorable on a page, so an edit that leaves it
			// alone has no domain to put back.
			case: 'a page edit that changes only content',
			edits: [ { ...page( 7 ), record: { content: 'Hello' } } ],
			expected: [],
		},
		{
			case: 'a menu write',
			edits: [ { ...menu( 9 ), record: { navigationItems: [] } } ],
			expected: [ checkpointKeys.NAVIGATION ],
		},
		{
			// The snapshot covers the menu items, so a title-only edit has nothing
			// it could put back and keeps the editor's undo instead.
			case: 'a menu record that changes only its own title',
			edits: [ { ...menu( 9 ), record: { title: 'Header' } } ],
			expected: [],
		},
		{
			case: 'site metadata',
			edits: [ { ...site, recordId: 'big_sky_site_metadata', record: { personality: 'playful' } } ],
			expected: [ checkpointKeys.SITE_METADATA ],
		},
		{
			// Mirrored into the metadata. The agent does not reliably send the
			// `site_title` sentinel, so the record it carries is what decides.
			case: 'the site title, sent without the sentinel recordId',
			edits: [ { ...site, recordId: 1, record: { title: 'Blue Harbor' } } ],
			expected: [ checkpointKeys.SITE_TITLE, checkpointKeys.SITE_METADATA ],
		},
		// Creates and deletes never reach it: no restore can remove a created
		// record or bring back a deleted one.
		{ case: 'no edits, as in a batch that only creates or deletes', edits: [], expected: [] },
	] )( 'claims the domains for $case', ( { edits, expected } ) => {
		expect( getCheckpointKeys( edits as never ).sort() ).toEqual( expected.sort() );
	} );
} );

describe( 'editEntityRecordCallback', () => {
	it( 'refuses when the editor is not open', async () => {
		( isEditorPage as Mock ).mockReturnValueOnce( false );

		const result = await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { content: 'Hello' } } ],
		} );

		expect( result.result.error ).toContain( 'The editor is not open' );
		expect( editEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'writes nothing while a confirmation is outstanding', async () => {
		const result = await editEntityRecordCallback( {
			editEntities: [ { ...menu( 9 ), record: { navigationItems: [] } } ],
			confirmationMessage: 'Empty the menu?',
		} );

		expect( result.result.success ).toBe( false );
		expect( result.result.message ).toBe( 'Empty the menu?' );
		expect( result.result.error ).toContain( 'no confirmationMessage' );
		expect( editEntityRecord ).not.toHaveBeenCalled();
		// Asking is the ability's own step, so nothing is logged as refused.
		expect( consoleError ).not.toHaveBeenCalled();
	} );

	describe( 'asking the user before a deletion', () => {
		it.each( [
			{ case: 'without a confirmationMessage', confirmationMessage: undefined },
			{ case: 'with a confirmationMessage', confirmationMessage: 'Tidy up?' },
		] )( 'asks once, by saved title, $case', async ( { confirmationMessage } ) => {
			( resolveSelect as Mock ).mockReturnValue( {
				getEditedEntityRecord: vi.fn().mockResolvedValue( { title: 'Junk' } ),
				getEntityRecord: vi.fn().mockResolvedValue( { title: { raw: 'Fish &amp; Chips' } } ),
			} );

			const result = await editEntityRecordCallback( {
				deleteEntities: [ page( 7 ) ],
				confirmationMessage,
			} );

			expect( confirmDeletion ).toHaveBeenCalledTimes( 1 );
			expect( confirmDeletion ).toHaveBeenCalledWith( [ 'Fish & Chips' ] );
			expect( result.result.success ).toBe( true );
			expect( deleteEntityRecord ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'asks about the other changes in the chat first', async () => {
			const result = await editEntityRecordCallback( {
				editEntities: [ { ...menu( 9 ), record: { navigationItems: [] } } ],
				deleteEntities: [ page( 7 ) ],
				confirmationMessage: 'Empty the menu?',
			} );

			expect( result.result.message ).toBe( 'Empty the menu?' );
			expect( confirmDeletion ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		it( 'writes nothing in the batch when the user declines', async () => {
			( confirmDeletion as Mock ).mockResolvedValueOnce( false );

			const result = await editEntityRecordCallback( {
				addEntities: [ { ...page(), record: { title: 'New' } } ],
				editEntities: [ { ...page( 8 ), record: { content: 'Hello' } } ],
				deleteEntities: [ page( 7 ) ],
			} );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'The user did not confirm' );
			expect( saveEntityRecord ).not.toHaveBeenCalled();
			expect( editEntityRecord ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
			expect( consoleError ).not.toHaveBeenCalled();
		} );

		it( 'refuses a record it cannot read, without asking', async () => {
			( resolveSelect as Mock ).mockReturnValue( {
				getEditedEntityRecord: vi.fn().mockResolvedValue( undefined ),
			} );

			const result = await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( result.result.error ).toContain( 'Cannot delete page 7' );
			expect( confirmDeletion ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		it( 'does not ask when nothing is deleted', async () => {
			await editEntityRecordCallback( {
				editEntities: [ { ...page( 8 ), record: { content: 'Hello' } } ],
			} );

			expect( confirmDeletion ).not.toHaveBeenCalled();
		} );
	} );

	it( 'creates a page and puts it in the menu', async () => {
		const result = await editEntityRecordCallback( {
			addEntities: [ { ...page(), record: { title: 'About', status: 'publish' } } ],
		} );

		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'page',
			{ title: 'About', status: 'publish' },
			{ throwOnError: true }
		);
		expect( addNavigationItem ).toHaveBeenCalledWith( {
			label: 'About',
			id: 7,
			url: '/about/',
		} );
		expect( result.result.details ).toMatchObject( { created: [ { recordId: 7 } ] } );
	} );

	it( 'renames a page and relabels its menu item', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { title: 'About us' } } ],
		} );

		// The title is checkpointed, so it goes through `setPageTitle` and stays
		// out of the editor's undo stack.
		expect( setPageTitle ).toHaveBeenCalledWith( 7, 'About us' );
		expect( renameNavigationItem ).toHaveBeenCalledWith( 7, 'About us', [ 'About' ], '/about/' );
	} );

	// The item may carry a label the user chose, which only the menu records.
	// Without the snapshot the undo would put the page's old title there.
	it( 'snapshots the menus before a rename overwrites their labels', async () => {
		await editEntityRecordCallback( {
			toolCallId: 'call-rename',
			editEntities: [ { ...page( 7 ), record: { title: 'About us' } } ],
		} );

		expect( getMenuIdsToRelabel ).toHaveBeenCalledWith( 7, [ 'About' ], '/about/' );
		expect( getCheckpoint( 'call-rename' )?.menusBeforeUpdate ).toEqual( [
			{ id: 10, items: [] },
		] );
		// Read before the relabel, or the snapshot would hold the new label.
		expect( ( readMenuItems as Mock ).mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			( renameNavigationItem as Mock ).mock.invocationCallOrder[ 0 ]
		);
	} );

	// A menu that cannot be read stops the rename, and a snapshot of a menu the
	// rename never touched would let an undo overwrite the user's edits there.
	it( 'discards the menu snapshots it took when a later menu cannot be read', async () => {
		( getMenuIdsToRelabel as Mock ).mockResolvedValueOnce( [ 10, 11 ] );
		( readMenuItems as Mock ).mockResolvedValueOnce( [] ).mockResolvedValueOnce( null );

		const result = await editEntityRecordCallback( {
			toolCallId: 'call-rename-unreadable-menu',
			editEntities: [ { ...page( 7 ), record: { title: 'About us' } } ],
		} );

		expect( result.result.success ).toBe( false );
		expect( renameNavigationItem ).not.toHaveBeenCalled();
		expect( getCheckpoint( 'call-rename-unreadable-menu' )?.menusBeforeUpdate ).toEqual( [] );
	} );

	// The rename reads every menu before writing any, so one that fails changed
	// nothing; its snapshots would only let an undo overwrite later user edits.
	it( 'discards the menu snapshots it took when the rename fails', async () => {
		( renameNavigationItem as Mock ).mockRejectedValueOnce( new Error( 'menu is locked' ) );

		const result = await editEntityRecordCallback( {
			toolCallId: 'call-rename-failed',
			editEntities: [ { ...page( 7 ), record: { title: 'About us' } } ],
		} );

		expect( result.result.success ).toBe( false );
		expect( getCheckpoint( 'call-rename-failed' )?.menusBeforeUpdate ).toEqual( [] );
	} );

	it( 'leaves the menu alone when the title is unchanged', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { title: 'About' } } ],
		} );

		expect( renameNavigationItem ).not.toHaveBeenCalled();
	} );

	// A menu label follows the saved title until the page's own edit is saved,
	// so both titles travel with the rename.
	it( 'relabels by the saved title too when the one on screen is an unsaved edit', async () => {
		( getPageTitle as Mock ).mockResolvedValueOnce( 'About (draft)' );

		await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { title: 'About us' } } ],
		} );

		expect( renameNavigationItem ).toHaveBeenCalledWith(
			7,
			'About us',
			[ 'About (draft)', 'About' ],
			'/about/'
		);
	} );

	// The user's unsaved menu edits are theirs to save; the item waits with
	// them, and the reply says so rather than leaving it to the model.
	it( 'tells the user when the menu item waits with their unsaved edits', async () => {
		( addNavigationItem as Mock ).mockResolvedValueOnce( [ 10 ] );

		const result = await editEntityRecordCallback( {
			addEntities: [ { ...page(), record: { title: 'About' } } ],
		} );

		expect( result.result.success ).toBe( true );
		expect( result.result.message ).toContain( 'unsaved changes' );
		expect( result.result.details ).toMatchObject( { unsavedMenus: [ 10 ] } );
	} );

	// The url travels with the removal: an item carrying no page id is matched
	// by it. The menu list loads alongside the delete, but the item goes only
	// after it: the menu write persists, and the delete can still fail.
	it( 'deletes a page and removes its menu item', async () => {
		await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

		expect( removeNavigationItem ).toHaveBeenCalledWith( 7, '/about/' );
		// The options go in the fifth argument: the fourth is the request's query
		// args, where `throwOnError` would be ignored.
		expect( deleteEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 7, undefined, {
			throwOnError: true,
		} );
		expect( ( prefetchMenus as Mock ).mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			deleteEntityRecord.mock.invocationCallOrder[ 0 ]
		);
		expect( deleteEntityRecord.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			( removeNavigationItem as Mock ).mock.invocationCallOrder[ 0 ]
		);
	} );

	// A menu edit then snapshots the menu as the deletion left it, so undoing
	// the edit cannot bring back a link to a page that is gone.
	it( 'deletes before it edits', async () => {
		await editEntityRecordCallback( {
			deleteEntities: [ page( 7 ) ],
			editEntities: [ { ...page( 8 ), record: { content: 'Hello' } } ],
		} );

		expect( deleteEntityRecord.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			editEntityRecord.mock.invocationCallOrder[ 0 ]
		);
	} );

	describe( 'deleting the record on screen', () => {
		const open = ( type: string, id: number ) =>
			( select as Mock ).mockReturnValue( {
				getCurrentPostType: () => type,
				getCurrentPostId: () => id,
			} );

		// The rollback `bindToEditorPath()` handed back for the navigation.
		const rollbackBinding = () => ( bindToEditorPath as Mock ).mock.results[ 0 ].value;

		beforeEach( () => open( 'page', 7 ) );

		// Deleting it under the canvas would leave the editor on a page that no
		// longer exists, so the editor is routed to the front page first.
		it( 'leaves for the front page before deleting', async () => {
			await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( navigateEditorWithoutSaving ).toHaveBeenCalledWith( '/page/3' );
			expect( ( navigateEditorWithoutSaving as Mock ).mock.invocationCallOrder[ 0 ] ).toBeLessThan(
				deleteEntityRecord.mock.invocationCallOrder[ 0 ]
			);
		} );

		it.each( [
			// `page_on_front` lingers after a site switches to showing posts.
			{ case: 'the posts index', siteRecord: { show_on_front: 'posts', page_on_front: 3 } },
			{ case: 'the page being deleted', siteRecord: { show_on_front: 'page', page_on_front: 7 } },
		] )( 'leaves for the pages list when the front page is $case', async ( { siteRecord } ) => {
			( getSiteRecord as Mock ).mockReturnValueOnce( siteRecord );

			await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( navigateEditorWithoutSaving ).toHaveBeenCalledWith( 'all-pages' );
		} );

		it( 'leaves for the pages list when the batch deletes the front page too', async () => {
			await editEntityRecordCallback( { deleteEntities: [ page( 3 ), page( 7 ) ] } );

			expect( navigateEditorWithoutSaving ).toHaveBeenCalledWith( 'all-pages' );
		} );

		// The navigation runs outside the guarded dispatch, so the binding must be
		// handed over here or the chat aborts the request as the user leaving.
		it( 'hands the canvas binding to the navigation first', async () => {
			await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( bindToEditorPath ).toHaveBeenCalledWith( '/page/3' );
			expect( ( bindToEditorPath as Mock ).mock.invocationCallOrder[ 0 ] ).toBeLessThan(
				( navigateEditorWithoutSaving as Mock ).mock.invocationCallOrder[ 0 ]
			);
			expect( rollbackBinding() ).not.toHaveBeenCalled();
		} );

		// Without the site editor's router the only way out is a full page load,
		// which could cut the delete request off mid-flight.
		it( 'refuses without a router to leave by', async () => {
			( getEditorHistory as Mock ).mockReturnValueOnce( undefined );

			const result = await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( result.result.error ).toContain( 'cannot leave it first' );
			expect( navigateEditorWithoutSaving ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
			expect( consoleError ).toHaveBeenCalledWith(
				'[AgentsManager] edit-entity-record refused:',
				expect.stringContaining( 'cannot leave it first' )
			);
		} );

		it( 'refuses without a router before asking to confirm', async () => {
			( getEditorHistory as Mock ).mockReturnValueOnce( undefined );

			const result = await editEntityRecordCallback( {
				deleteEntities: [ page( 7 ) ],
				confirmationMessage: 'Delete the About page?',
			} );

			expect( result.result.error ).toContain( 'cannot leave it first' );
			expect( confirmDeletion ).not.toHaveBeenCalled();
			// A refusal, even one arriving with the confirmation, is logged.
			expect( consoleError ).toHaveBeenCalled();
		} );

		// The post editor opens posts too, and has no router to leave by.
		it( 'refuses to delete the post open in the post editor', async () => {
			open( 'post', 7 );
			( getEditorHistory as Mock ).mockReturnValueOnce( undefined );

			const result = await editEntityRecordCallback( {
				deleteEntities: [ post( 7 ) ],
			} );

			expect( result.result.error ).toContain( 'Cannot delete post 7' );
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		// The route may have changed by the time the navigation reports a
		// failure; rebinding the source page then would read the arrival as the
		// user leaving.
		it( 'keeps the destination binding when the navigation fired but did not settle', async () => {
			( navigateEditorWithoutSaving as Mock ).mockResolvedValueOnce( {
				result: { success: false, error: 'did not finish', details: { navigated: true } },
			} );

			await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( rollbackBinding() ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		it( 'does not delete when it cannot leave', async () => {
			( navigateEditorWithoutSaving as Mock ).mockResolvedValueOnce( {
				result: { success: false, error: 'the editor is busy' },
			} );

			const result = await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

			expect( result.result.error ).toContain( 'the editor is busy' );
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
			expect( rollbackBinding() ).toHaveBeenCalled();
		} );

		it( 'stays put when deleting a different page', async () => {
			await editEntityRecordCallback( { deleteEntities: [ page( 8 ) ] } );

			expect( navigateEditorWithoutSaving ).not.toHaveBeenCalled();
		} );
	} );

	// The menu write persists, so removing the item before the delete would
	// strip it for good on a page that then survived.
	it( 'leaves the menu item alone when the delete fails', async () => {
		deleteEntityRecord.mockRejectedValueOnce( new Error( 'page is locked' ) );

		const result = await editEntityRecordCallback( { deleteEntities: [ page( 7 ) ] } );

		expect( result.result.success ).toBe( false );
		expect( removeNavigationItem ).not.toHaveBeenCalled();
	} );

	it( 'writes site metadata and logs it', async () => {
		await editEntityRecordCallback( {
			editEntities: [
				{ ...site, recordId: 'big_sky_site_metadata', record: { personality: 'bold' } },
			],
		} );

		expect( setSiteMetadata ).toHaveBeenCalledWith( { personality: 'bold' } );
		expect( logSiteMetadata ).toHaveBeenCalledWith( { existing: true, personality: 'bold' } );
		expect( logSiteSession ).not.toHaveBeenCalled();
	} );

	// The site title lives on the record and is mirrored into the metadata,
	// which is also what names the session.
	it( 'writes the site title to both the record and the metadata', async () => {
		await editEntityRecordCallback( {
			editEntities: [
				{ ...site, recordId: 'site_title', record: { title: 'My Site', personality: 'bold' } },
			],
		} );

		expect( setSiteTitle ).toHaveBeenCalledWith( 'My Site' );
		// One call can carry both: the rest of the record travels with the title.
		expect( setSiteMetadata ).toHaveBeenCalledWith( { personality: 'bold', siteTitle: 'My Site' } );
		expect( logSiteSession ).toHaveBeenCalledWith( 'My Site' );
	} );

	// `editEntityRecord()` reads the persisted record to tell a real change from
	// a no-op, and throws on one that was never fetched.
	it( 'refuses a record it cannot read', async () => {
		( resolveSelect as Mock ).mockReturnValue( {
			getEditedEntityRecord: vi.fn().mockResolvedValue( undefined ),
		} );

		const result = await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { content: 'Hello' } } ],
		} );

		expect( result.result.success ).toBe( false );
		expect( result.result.error ).toContain( 'Cannot edit page 7' );
		expect( editEntityRecord ).not.toHaveBeenCalled();
	} );

	// A content-only edit records no checkpoint, so the editor's undo is its
	// only undo — not the request's to switch off.
	it( "keeps the agent's options out of an edit", async () => {
		await editEntityRecordCallback( {
			editEntities: [
				{ ...page( 8 ), record: { content: 'Hello' }, options: { undoIgnore: true } },
			],
		} );

		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 8, { content: 'Hello' } );
	} );

	it( 'writes a post title as a plain edit, with no menu to follow it', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...post( 7 ), record: { title: 'Hello' } } ],
		} );

		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'post', 7, { title: 'Hello' } );
		expect( setPageTitle ).not.toHaveBeenCalled();
		expect( renameNavigationItem ).not.toHaveBeenCalled();
	} );

	it( 'creates a post without a menu item', async () => {
		await editEntityRecordCallback( { addEntities: [ { ...post(), record: { title: 'News' } } ] } );

		expect( saveEntityRecord ).toHaveBeenCalled();
		expect( addNavigationItem ).not.toHaveBeenCalled();
	} );

	// The schema allows `{ raw }` and `{ rendered }`; core-data expects a string.
	it( 'writes an object title as a string', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...post( 7 ), record: { title: { rendered: 'Hello' }, content: 'x' } } ],
		} );

		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'post', 7, {
			title: 'Hello',
			content: 'x',
		} );
	} );

	// The block tree shows a clientId beside the numeric `ref`; the hint names
	// the one that works.
	it( 'names the numeric ref when a menu edit names no menu', async () => {
		( resolveSelect as Mock ).mockReturnValue( {
			getEditedEntityRecord: vi.fn().mockResolvedValue( null ),
		} );

		const result = await editEntityRecordCallback( {
			editEntities: [ { ...menu( 9 ), record: { navigationItems: [] } } ],
		} );

		expect( result.result.error ).toContain( 'numeric `ref`' );
		expect( editEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'clears a page title sent as null, as the schema allows', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...page( 7 ), record: { title: null } } ],
		} );

		expect( setPageTitle ).toHaveBeenCalledWith( 7, '' );
	} );

	// The saved title and the permalink serve the menu relabel, so a read that
	// rejects must not block an edit that renames nothing.
	it( 'reads no menu context for an edit that renames nothing', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...page( 8 ), record: { content: 'Hello' } } ],
		} );

		expect( getSavedPageTitle ).not.toHaveBeenCalled();
		expect( getPageUrl ).not.toHaveBeenCalled();
		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 8, { content: 'Hello' } );
	} );

	describe( 'checking the batch before any write', () => {
		it( 'refuses a batch with nothing in it', async () => {
			const result = await editEntityRecordCallback( {} );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'Nothing to do' );
		} );

		// `root/page` passes the schema, whose two enums are independent.
		it( 'refuses an entity kind and name that do not go together', async () => {
			const result = await editEntityRecordCallback( {
				editEntities: [
					{ entityType: 'root', entityName: 'page', recordId: 7, record: { title: 'About' } },
				],
			} );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'Unsupported entity: root/page' );
		} );

		// Creating and deleting take posts and pages only, and nothing validates the
		// raw arguments: `root/site` would rewrite the real settings, and a menu
		// delete would take every item with it.
		it.each( [
			{
				case: 'a site record created',
				input: { addEntities: [ { ...site, record: { title: 'My Site' } } ] },
				error: 'Cannot create root/site',
			},
			{
				case: 'a site record deleted',
				input: { deleteEntities: [ { ...site, recordId: 1 } ] },
				error: 'Cannot delete root/site',
			},
			{
				case: 'a menu created',
				input: { addEntities: [ { ...menu( 9 ), record: { title: 'Main' } } ] },
				error: 'Cannot create postType/wp_navigation',
			},
			{
				case: 'a menu deleted',
				input: { deleteEntities: [ menu( 9 ) ] },
				error: 'Cannot delete postType/wp_navigation',
			},
		] )( 'refuses $case', async ( { input, error } ) => {
			const result = await editEntityRecordCallback( input );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( error );
			expect( saveEntityRecord ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		// The callback runs on raw arguments, so an entry skipped for missing fields
		// would write nothing and still be reported as applied.
		it.each( [
			{ case: 'create', input: { addEntities: [ {} ] }, error: 'Cannot create:' },
			{ case: 'edit', input: { editEntities: [ page( 7 ) ] }, error: 'Cannot edit:' },
			{ case: 'delete', input: { deleteEntities: [ page() ] }, error: 'Cannot delete:' },
		] )( 'refuses a $case entry missing required fields', async ( { input, error } ) => {
			const result = await editEntityRecordCallback( input );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( error );
		} );

		// Field types too: an array record would spread into numeric metadata keys,
		// and a string one would throw inside the checkpoint-key lookup.
		it.each( [
			{ case: 'a string record', input: { editEntities: [ { ...page( 7 ), record: 'x' } ] } },
			{
				case: 'an array record',
				input: { editEntities: [ { ...site, recordId: 1, record: [ 'x' ] } ] },
			},
			{ case: 'an object recordId', input: { deleteEntities: [ { ...page(), recordId: {} } ] } },
			{ case: 'string options', input: { deleteEntities: [ { ...page( 7 ), options: 'x' } ] } },
			{ case: 'a non-object entry', input: { addEntities: [ 'page' ] } },
			{
				case: 'a title that is not text',
				input: { editEntities: [ { ...page( 7 ), record: { title: {} } } ] },
			},
			{
				case: 'content that is not text',
				input: { editEntities: [ { ...page( 7 ), record: { content: 123 } } ] },
			},
			{
				case: 'a site location with a null name',
				input: {
					editEntities: [
						{
							...site,
							recordId: 'big_sky_site_metadata',
							record: { siteLocation: { name: null } },
						},
					],
				},
			},
			{
				case: 'a featured image that is not an ID',
				input: { editEntities: [ { ...post( 7 ), record: { featured_media: '12' } } ] },
			},
			{
				case: 'categories that are not IDs',
				input: { editEntities: [ { ...post( 7 ), record: { categories: [ 1, 'News' ] } } ] },
			},
			{
				case: 'a negative featured image',
				input: { editEntities: [ { ...post( 7 ), record: { featured_media: -1 } } ] },
			},
			{
				case: 'a category ID of 0',
				input: { editEntities: [ { ...post( 7 ), record: { categories: [ 0 ] } } ] },
			},
			{
				case: 'tags that are not a list',
				input: { editEntities: [ { ...post( 7 ), record: { tags: 5 } } ] },
			},
			{
				case: 'a personality that is not text',
				input: {
					editEntities: [
						{ ...site, recordId: 'big_sky_site_metadata', record: { personality: {} } },
					],
				},
			},
		] )( 'refuses $case', async ( { input } ) => {
			const result = await editEntityRecordCallback( input as never );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toMatch( /^Cannot (create|edit|delete):/ );
			expect( editEntityRecord ).not.toHaveBeenCalled();
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
			expect( setSiteMetadata ).not.toHaveBeenCalled();
		} );

		it( 'refuses a payload that is not an object', async () => {
			const result = await editEntityRecordCallback( null as never );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'Invalid arguments' );
		} );

		it( 'refuses a confirmationMessage that is not a string', async () => {
			const result = await editEntityRecordCallback( {
				deleteEntities: [ page( 7 ) ],
				confirmationMessage: true as never,
			} );

			expect( result.result.error ).toContain( 'confirmationMessage' );
			expect( deleteEntityRecord ).not.toHaveBeenCalled();
		} );

		// A misspelt field would otherwise be dropped and the rest reported as done.
		it.each( [
			{
				level: 'batch',
				input: {
					addEntities: [ { ...page(), record: { title: 'About' } } ],
					deleteEntites: [ page( 7 ) ],
				},
				error: 'Unknown field: deleteEntites',
			},
			{
				level: 'entry',
				input: {
					editEntities: [ { ...page( 8 ), record: { content: 'Hello' }, option: { force: true } } ],
				},
				error: 'unknown field option',
			},
			{
				// The create schema is closed: a misspelt title would create an untitled page.
				level: 'created record',
				input: { addEntities: [ { ...page(), record: { titel: 'About' } } ] },
				error: 'unknown field titel',
			},
		] )(
			'refuses a $level carrying a field the schema does not name',
			async ( { input, error } ) => {
				const result = await editEntityRecordCallback( input as never );

				expect( result.result.success ).toBe( false );
				expect( result.result.error ).toContain( error );
				expect( saveEntityRecord ).not.toHaveBeenCalled();
				expect( editEntityRecord ).not.toHaveBeenCalled();
			}
		);

		it( 'accepts every field the schema declares, and the ones agenttic-client adds', async () => {
			const result = await editEntityRecordCallback( {
				editEntities: [ { ...page( 8 ), record: { content: 'Hello' } } ],
				confirmationMessage: '',
				summary: 'Updated the page.',
				followUpTasks: [],
				messageId: 'm1',
				toolCallId: 'call-envelope',
				toolId: 'big_sky__edit_entity_record',
			} as never );

			expect( result.result.success ).toBe( true );
			expect( result.result.message ).toBe( 'Updated the page.' );
		} );

		// Refused with the batch, before a create in the same batch could land.
		it( 'refuses an empty edit before anything is written', async () => {
			const result = await editEntityRecordCallback( {
				addEntities: [ { ...page(), record: { title: 'About' } } ],
				editEntities: [ { ...page( 8 ), record: {} } ],
			} );

			expect( result.result.error ).toContain( 'the record is empty' );
			expect( saveEntityRecord ).not.toHaveBeenCalled();
		} );

		// Checked with the rest of the batch: found only when its turn came, a
		// malformed menu edit would fail after the creates before it had landed.
		it( 'refuses a malformed menu edit before anything is written', async () => {
			( checkMenuRecord as Mock ).mockImplementationOnce( () => {
				throw new Error( 'Invalid navigation items at the top level' );
			} );

			const result = await editEntityRecordCallback( {
				addEntities: [ { ...page(), record: { title: 'About' } } ],
				editEntities: [ { ...menu( 9 ), record: { navigationItems: [ null ] } } ],
			} as never );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'Invalid navigation items' );
			expect( saveEntityRecord ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'a batch that partly applies', () => {
		// A batch that creates a page then fails must not have the agent create it
		// again, so the failure carries what already landed.
		it( 'reports what applied when a later change fails', async () => {
			( setPageTitle as Mock ).mockRejectedValueOnce( new Error( 'menu is locked' ) );

			const result = await editEntityRecordCallback( {
				addEntities: [ { ...page(), record: { title: 'About' } } ],
				editEntities: [ { ...page( 8 ), record: { title: 'Contact' } } ],
			} );

			expect( result.result.success ).toBe( false );
			expect( result.result.error ).toContain( 'menu is locked' );
			expect( result.result.details ).toMatchObject( { created: [ { recordId: 7 } ] } );
			expect( result.result.error ).toContain( 'do not repeat them' );
		} );

		// The undo has to reach back to before the call, not vanish with the error
		// — the writes that already landed are exactly what the user needs undone.
		it( 'keeps the checkpoint when restorable work landed before the failure', async () => {
			( setPageTitle as Mock ).mockRejectedValueOnce( new Error( 'page is locked' ) );

			await editEntityRecordCallback( {
				toolCallId: 'call-partial',
				editEntities: [
					{ ...site, recordId: 1, record: { title: 'My Site' } },
					{ ...page( 8 ), record: { title: 'Contact' } },
				],
			} );

			expect( hasCheckpoint( 'call-partial' ) ).toBe( true );
		} );

		// The title persisted before the content write failed, so it needs the
		// checkpoint that undoes it — reporting nothing would take that down too.
		it( 'reports a rename that landed before a later write in the same record failed', async () => {
			editEntityRecord.mockRejectedValueOnce( new Error( 'content is locked' ) );

			const result = await editEntityRecordCallback( {
				toolCallId: 'call-rename-partial',
				editEntities: [ { ...page( 8 ), record: { title: 'Contact', content: 'Hello' } } ],
			} );

			expect( setPageTitle ).toHaveBeenCalledWith( 8, 'Contact' );
			// The fields say what landed: told only that the page was updated, a
			// retry would drop the content that was not.
			expect( result.result.details ).toMatchObject( {
				updated: [ { recordId: 8, fields: [ 'title' ] } ],
			} );
			expect( hasCheckpoint( 'call-rename-partial' ) ).toBe( true );
		} );

		// The menu write landed outside the editor's undo stack, so the checkpoint
		// is its only way back — a later failure must not take it down. The fields
		// reported are the ones sent, not the rebuilt record's.
		it.each( [ 'navigationItems', 'blocks' ] )(
			'reports the %s a menu edit wrote before its title write failed',
			async ( sent ) => {
				const toolCallId = `call-menu-partial-${ sent }`;
				( buildNavigationItems as Mock ).mockResolvedValueOnce( {
					blocks: [],
					title: 'Header',
				} );
				editEntityRecord
					.mockResolvedValueOnce( undefined )
					.mockRejectedValueOnce( new Error( 'title is locked' ) );

				const result = await editEntityRecordCallback( {
					toolCallId,
					editEntities: [ { ...menu( 9 ), record: { [ sent ]: [], title: 'Header' } } ],
				} );

				expect( editEntityRecord ).toHaveBeenNthCalledWith(
					1,
					'postType',
					'wp_navigation',
					9,
					{ blocks: [] },
					{ undoIgnore: true }
				);
				expect( result.result.details ).toMatchObject( {
					updated: [ { recordId: 9, fields: [ sent ] } ],
				} );
				expect( hasCheckpoint( toolCallId ) ).toBe( true );
			}
		);

		// The site title keeps the checkpoint alive, and a snapshot of a menu the
		// failed write never changed would let an undo overwrite the user's edits.
		it( 'discards the snapshot of a menu whose write failed', async () => {
			( buildNavigationItems as Mock ).mockResolvedValueOnce( { blocks: [] } );
			editEntityRecord.mockRejectedValueOnce( new Error( 'menu is locked' ) );

			await editEntityRecordCallback( {
				toolCallId: 'call-menu-failed',
				editEntities: [
					{ ...site, recordId: 1, record: { title: 'My Site' } },
					{ ...menu( 9 ), record: { navigationItems: [] } },
				],
			} );

			expect( getCheckpoint( 'call-menu-failed' )?.menusBeforeUpdate ).toEqual( [] );
		} );

		// The creation landed, but nothing can un-create a page, so the checkpoint
		// holds nothing to restore and is dropped rather than offering an empty undo.
		it( 'drops the checkpoint when only unrestorable work landed', async () => {
			( setPageTitle as Mock ).mockRejectedValueOnce( new Error( 'page is locked' ) );

			await editEntityRecordCallback( {
				toolCallId: 'call-created-only',
				addEntities: [ { ...page(), record: { title: 'About' } } ],
				editEntities: [ { ...page( 8 ), record: { title: 'Contact' } } ],
			} );

			expect( hasCheckpoint( 'call-created-only' ) ).toBe( false );
		} );

		it( 'drops the checkpoint when the batch changed nothing', async () => {
			( setPageTitle as Mock ).mockRejectedValueOnce( new Error( 'menu is locked' ) );

			await editEntityRecordCallback( {
				toolCallId: 'call-nothing',
				editEntities: [ { ...page( 8 ), record: { title: 'Contact' } } ],
			} );

			expect( hasCheckpoint( 'call-nothing' ) ).toBe( false );
		} );
	} );
} );

describe( "a post's featured image and terms", () => {
	const editedRecords: Record< string, unknown > = { 'post/7': {}, 'page/8': {} };
	const viewableRecords: Record< string, unknown > = {
		'attachment/12': { media_type: 'image' },
		'attachment/13': { media_type: 'file' },
		'category/3': { id: 3 },
		'post_tag/4': { id: 4 },
	};

	// Images and terms are read in view context: an author may use an editor's image or an
	// existing category without the right to edit them, which the edit context requires.
	beforeEach( () => {
		( resolveSelect as Mock ).mockReturnValue( {
			getEditedEntityRecord: vi.fn(
				async ( _kind: string, name: string, id: number ) => editedRecords[ `${ name }/${ id }` ]
			),
			getEntityRecord: vi.fn(
				async ( _kind: string, name: string, id: number, query?: { context?: string } ) =>
					query?.context === 'view' ? viewableRecords[ `${ name }/${ id }` ] : undefined
			),
		} );
	} );

	it( 'sets them once each exists', async () => {
		const record = { featured_media: 12, categories: [ 3 ], tags: [ 4 ] };

		const result = await editEntityRecordCallback( { editEntities: [ { ...post( 7 ), record } ] } );

		expect( result.result.success ).toBe( true );
		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'post', 7, record );
	} );

	it( 'removes the featured image', async () => {
		await editEntityRecordCallback( {
			editEntities: [ { ...post( 7 ), record: { featured_media: 0 } } ],
		} );

		expect( editEntityRecord ).toHaveBeenCalledWith( 'postType', 'post', 7, { featured_media: 0 } );
	} );

	it.each( [
		[
			'an attachment that is not an image',
			post( 7 ),
			{ featured_media: 13 },
			'No image has attachment ID 13',
		],
		[ 'a missing attachment', post( 7 ), { featured_media: 99 }, 'No image has attachment ID 99' ],
		[
			'a missing category',
			post( 7 ),
			{ categories: [ 3, 98 ] },
			'No term in categories has ID 98',
		],
		[ 'a missing tag', post( 7 ), { tags: [ 97 ] }, 'No term in tags has ID 97' ],
		[ 'categories on a page', page( 8 ), { categories: [ 3 ] }, 'A page has no categories' ],
		[ 'tags on a page', page( 8 ), { tags: [ 4 ] }, 'A page has no tags' ],
	] )( 'refuses %s', async ( _case, entity, record, error ) => {
		const result = await editEntityRecordCallback( { editEntities: [ { ...entity, record } ] } );

		expect( result.result.error ).toContain( error );
		expect( editEntityRecord ).not.toHaveBeenCalled();
	} );
} );
