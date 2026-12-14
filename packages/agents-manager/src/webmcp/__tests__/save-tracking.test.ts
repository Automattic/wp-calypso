import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import { createReduxStore, dispatch, register } from '@wordpress/data';
import { vi } from 'vitest';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { runWithSaveTracking } from '../save-tracking';

vi.mock( '@wordpress/api-fetch' );
vi.mock( '../../utils/tracks', () => ( { recordAgentsManagerTracksEvent: vi.fn() } ) );

type RecordRef = [ kind: string, name: string, id: number ];

type CoreActions = {
	addEntities: ( entities: object[] ) => void;
	receiveEntityRecords: ( kind: string, name: string, record: object ) => void;
	editEntityRecord: ( ...args: [ ...RecordRef, object ] ) => void;
	saveEditedEntityRecord: ( ...args: [ ...RecordRef, object? ] ) => Promise< unknown >;
	__experimentalSaveSpecifiedEntityEdits: (
		...args: [ ...RecordRef, string[] ]
	) => Promise< unknown >;
	undo: () => void;
};

const EVENT_NAME = 'calypso_agents_manager_webmcp_edits_saved';

const core = dispatch( coreStore ) as unknown as CoreActions;
const isPreviewingPost = vi.fn( () => false );

// The kind is made up, so core-data doesn't load its configs, and each test gets its own records.
const KIND = 'test';
let id = 0;

const edit = ( edits: object, name = 'page' ) => core.editEntityRecord( KIND, name, id, edits );
const editBlocks = () => edit( { blocks: [ {} ], content: () => 'New' } );
const save = ( name = 'page' ) => core.saveEditedEntityRecord( KIND, name, id );
const autosave = () => core.saveEditedEntityRecord( KIND, 'page', id, { isAutosave: true } );

const failSave = () => {
	vi.mocked( apiFetch ).mockRejectedValueOnce( new Error( 'Offline' ) );

	return save();
};

const runTool = (
	write: () => void,
	{ name = 'big-sky/apply-block-edits', readonly = false, success = true } = {}
) =>
	runWithSaveTracking(
		{ name, label: name, description: name, category: 'test', meta: { annotations: { readonly } } },
		async () => {
			write();

			return { result: { success } };
		}
	);

describe( 'runWithSaveTracking', () => {
	beforeAll( () => {
		register(
			createReduxStore( 'core/editor', {
				reducer: ( state = {} ) => state,
				selectors: { isPreviewingPost: () => isPreviewingPost() },
			} )
		);
		core.addEntities(
			[ 'page', 'site' ].map( ( name ) => ( {
				kind: KIND,
				name,
				baseURL: `/test/${ name }`,
				key: 'id',
				transientEdits: { blocks: true },
			} ) )
		);
		vi.mocked( apiFetch ).mockImplementation( async ( { data }: { data?: object } ) => ( {
			id,
			...data,
		} ) );
	} );

	beforeEach( () => {
		id++;
		core.receiveEntityRecords( KIND, 'page', { id, title: 'Old', content: 'Old' } );
		core.receiveEntityRecords( KIND, 'site', { id, logo: 1 } );
		vi.mocked( recordAgentsManagerTracksEvent ).mockClear();
	} );

	it( 'returns what the ability returned', async () => {
		expect( await runTool( () => {} ) ).toEqual( { result: { success: true } } );
	} );

	it( 'records one event for each saved record, with the tools that changed it', async () => {
		await runTool( editBlocks );
		await runTool( () => edit( { title: 'New' } ), { name: 'big-sky/edit-entity-record' } );
		await runTool( () => edit( { logo: 2 }, 'site' ), { name: 'big-sky/set-site-logo' } );

		await Promise.all( [ save(), save( 'site' ) ] );

		expect( vi.mocked( recordAgentsManagerTracksEvent ).mock.calls ).toEqual( [
			[
				EVENT_NAME,
				{
					ability_names: 'big-sky/apply-block-edits,big-sky/edit-entity-record',
					record_type: 'page',
				},
			],
			[ EVENT_NAME, { ability_names: 'big-sky/set-site-logo', record_type: 'site' } ],
		] );
	} );

	it( 'counts an edit to blocks the user had already changed', async () => {
		editBlocks();
		await runTool( editBlocks );

		await save();

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
	} );

	it( 'counts a tool that changes a list the user set', async () => {
		edit( { categories: [ 1 ] } );
		await runTool( () => edit( { categories: [ 3 ] } ), { name: 'big-sky/edit-entity-record' } );

		await save();

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
	} );

	it( 'leaves out a tool that sends a list the user already set', async () => {
		edit( { categories: [ 3 ] } );
		await runTool( () => edit( { categories: [ 3 ] } ), { name: 'big-sky/edit-entity-record' } );

		await save();

		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'leaves out a tool whose list the user put back by hand', async () => {
		edit( { categories: [ 1 ] } );
		await runTool( () => edit( { categories: [ 3 ] } ), { name: 'big-sky/edit-entity-record' } );
		edit( { categories: [ 1 ] } );

		await save();

		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'leaves out a tool whose edit to the record was undone', async () => {
		await runTool( editBlocks );
		await runTool( () => edit( { title: 'New' } ), { name: 'big-sky/edit-entity-record' } );
		core.undo();

		await save();

		expect( vi.mocked( recordAgentsManagerTracksEvent ).mock.calls ).toEqual( [
			[ EVENT_NAME, { ability_names: 'big-sky/apply-block-edits', record_type: 'page' } ],
		] );
	} );

	it( 'leaves out a tool whose title the user replaced', async () => {
		await runTool( editBlocks );
		await runTool( () => edit( { title: 'From the tool' } ), {
			name: 'big-sky/edit-entity-record',
		} );
		edit( { title: 'From the user' } );

		await save();

		expect( vi.mocked( recordAgentsManagerTracksEvent ).mock.calls ).toEqual( [
			[ EVENT_NAME, { ability_names: 'big-sky/apply-block-edits', record_type: 'page' } ],
		] );
	} );

	it.each< [ string, object, object[] ] >( [
		[
			'puts a replaced title back',
			{ title: 'From the tool' },
			[ { title: 'From the user' }, { title: 'From the tool' } ],
		],
		[ 'picks the same logo again', { site_logo: '2' }, [ { site_logo: 2 } ] ],
		[ "adds to the tool's list", { tags: [ 3 ] }, [ { tags: [ 3, 5 ] } ] ],
	] )( 'still counts the save when the user %s', async ( _case, toolEdits, userEdits ) => {
		await runTool( () => edit( toolEdits ) );
		userEdits.forEach( ( userEdit ) => edit( userEdit ) );

		await save();

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
	} );

	it.each< [ string, () => void, () => void ] >( [
		[ 'block', editBlocks, editBlocks ],
		[ 'title', () => edit( { title: 'First' } ), () => edit( { title: 'Second' } ) ],
	] )(
		"counts a tool's first %s edit when only its second was undone",
		async ( _case, makeFirstEdit, makeSecondEdit ) => {
			await runTool( makeFirstEdit );
			await runTool( makeSecondEdit );
			core.undo();

			await save();

			expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
		}
	);

	it( 'counts the saved field when the rest of the edit is discarded', async () => {
		await runTool( () => edit( { title: 'New', excerpt: 'New' } ) );

		await core.__experimentalSaveSpecifiedEntityEdits( KIND, 'page', id, [ 'title' ] );
		edit( { excerpt: undefined } );

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
	} );

	it( 'counts a later save only if a tool edits again', async () => {
		await runTool( () => edit( { title: 'From the tool' } ) );
		await save();

		edit( { title: 'From the user' } );
		await save();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();

		await runTool( () => edit( { title: 'From the tool again' } ) );
		await save();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledTimes( 2 );
	} );

	it.each< [ string, () => unknown ] >( [
		[ 'an edit no WebMCP tool made', editBlocks ],
		[ 'an edit made while a read-only tool ran', () => runTool( editBlocks, { readonly: true } ) ],
		[
			'an edit made while the editor moved to another page',
			() => runTool( editBlocks, { name: 'agents-manager/open-page' } ),
		],
		[ 'an edit made while a tool failed', () => runTool( editBlocks, { success: false } ) ],
		[
			'a record the tool did not change',
			async () => {
				editBlocks();
				await runTool( () => edit( { logo: 2 }, 'site' ) );
			},
		],
		[
			'a record whose WebMCP edit was undone',
			async () => {
				await runTool( editBlocks );
				core.undo();
			},
		],
		[
			'a draft whose autosaved WebMCP edit was put back',
			async () => {
				await runTool( () => edit( { title: 'New' } ) );
				await autosave();
				edit( { title: 'Old' } );
			},
		],
		[
			'a draft whose WebMCP title was replaced before an autosave',
			async () => {
				await runTool( () => edit( { title: 'New' } ) );
				edit( { title: 'From the user' } );
				await autosave();
			},
		],
		[
			'a site whose WebMCP title was replaced, but not its copy',
			async () => {
				await runTool( () => edit( { title: 'New', big_sky_site_metadata: 'New' } ) );
				edit( { title: 'From the user' } );
			},
		],
		[
			"a record whose WebMCP edit was undone back to the user's own",
			async () => {
				editBlocks();
				await runTool( editBlocks );
				core.undo();
			},
		],
	] )( "doesn't count a save of %s", async ( _case, change ) => {
		await change();

		edit( { excerpt: 'From the user' } );
		await save();

		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalled();
	} );

	it.each< [ string, () => Promise< unknown > ] >( [
		[ 'a failed save', failSave ],
		[
			'a save of other fields',
			() => core.__experimentalSaveSpecifiedEntityEdits( KIND, 'page', id, [ 'excerpt' ] ),
		],
		[ "a draft's autosave", autosave ],
		[
			"a published page's autosave",
			() => {
				// WordPress saves it as another post, so the edits stay.
				vi.mocked( apiFetch ).mockResolvedValueOnce( { id: 'autosave' } );

				return autosave();
			},
		],
		[
			"a draft's autosave and a failed save",
			async () => {
				await autosave();
				edit( { status: 'pending' } );
				await failSave();
			},
		],
		[
			"a draft's preview",
			async () => {
				isPreviewingPost.mockReturnValue( true );
				await save();
				isPreviewingPost.mockReturnValue( false );
			},
		],
	] )( 'waits for the save after %s', async ( _case, earlierSave ) => {
		edit( { excerpt: 'From the user' } );
		await runTool( () => edit( { title: 'New' } ) );

		await earlierSave();
		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalled();

		edit( { status: 'publish' } );
		await save();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledOnce();
	} );
} );
