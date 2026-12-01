import apiFetch from '@wordpress/api-fetch';
import { dispatch, select } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import { getEditorHistory } from '../../../utils/editor-history';
import { isEditorPage } from '../../../utils/is-editor-page';
import { openPageCallback } from '../callback';

vi.mock( '@wordpress/api-fetch' );
vi.mock( '@wordpress/data', () => ( {
	select: vi.fn(),
	dispatch: vi.fn(),
	subscribe: vi.fn( () => () => {} ),
} ) );
vi.mock( '@wordpress/core-data', () => ( { store: 'core' } ) );
// Pulled in by the shared menu reader; the block registry plays no part here.
vi.mock( '@wordpress/blocks', () => ( {} ) );
vi.mock( '../../../utils/is-editor-page', () => ( { isEditorPage: vi.fn() } ) );
vi.mock( '../../../utils/editor-history', () => ( { getEditorHistory: vi.fn() } ) );

const navigate = vi.fn();
const saveEditedEntityRecord = vi.fn();
let openPageId: number;
let unsavedRecords: { name: string; title: string }[];

const about = { name: 'page', title: 'About' };
const site = { name: 'site', title: '' };

describe( 'openPageCallback', () => {
	beforeEach( () => {
		openPageId = 456;
		unsavedRecords = [ about, site ];
		saveEditedEntityRecord.mockReset();
		vi.mocked( apiFetch ).mockReset().mockResolvedValue( { status: 'publish' } );
		navigate.mockReset().mockImplementation( async () => {
			openPageId = 123;
		} );
		vi.mocked( isEditorPage ).mockReturnValue( true );
		vi.mocked( getEditorHistory ).mockReturnValue( { navigate } );
		( dispatch as Mock ).mockReturnValue( { saveEditedEntityRecord } );
		( select as Mock ).mockReturnValue( {
			__experimentalGetDirtyEntityRecords: () => unsavedRecords,
			getCurrentPostId: () => openPageId,
			getCurrentPostType: () => 'page',
			getBlocksByName: () => ( openPageId === 123 ? [ 'content' ] : [] ),
			getBlockEditingMode: () => 'disabled',
		} );
	} );

	it( 'moves through the router and keeps the unsaved changes', async () => {
		const { result } = await openPageCallback( { pageId: 123 } );

		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/pages/123?context=edit&_fields=status',
		} );
		expect( navigate ).toHaveBeenCalledWith( '/page/123?canvas=edit' );
		expect( saveEditedEntityRecord ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( { success: true, message: 'Opened the page.' } );
	} );

	it.each( [
		[
			'the server refuses it',
			'Invalid post ID.',
			() => Promise.reject( new Error( 'Invalid post ID.' ) ),
		],
		[ 'it is in the trash', 'in the trash', () => Promise.resolve( { status: 'trash' } ) ],
	] )( 'stays put when %s, and says why', async ( _, reason, respond ) => {
		vi.mocked( apiFetch ).mockImplementation( respond );

		const { result } = await openPageCallback( { pageId: 123 } );

		expect( result.error ).toContain( reason );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it.each( [ undefined, '123', 1.5 ] )( 'refuses %s as a page ID', async ( pageId ) => {
		const { result } = await openPageCallback( { pageId } );

		expect( result.success ).toBe( false );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'does nothing outside the editor', async () => {
		vi.mocked( isEditorPage ).mockReturnValue( false );

		const { result } = await openPageCallback( { pageId: 123 } );

		expect( result.success ).toBe( false );
		expect( navigate ).not.toHaveBeenCalled();
	} );

	describe( 'with no router', () => {
		const location = { href: '/wp-admin/post.php', pathname: '/wp-admin/post.php', search: '' };

		beforeEach( () => {
			vi.useFakeTimers();
			vi.stubGlobal( 'location', { ...location } );
			vi.mocked( getEditorHistory ).mockReturnValue( undefined );
		} );

		afterEach( () => {
			vi.useRealTimers();
			vi.unstubAllGlobals();
		} );

		it( 'refuses a page load while there are unsaved changes, and names them', async () => {
			const { result } = await openPageCallback( { pageId: 123 } );
			await vi.runAllTimersAsync();

			expect( result.error ).toContain( 'changes to About, site.' );
			expect( window.location.href ).toBe( location.href );
		} );

		it( 'loads the page in the post editor when nothing is unsaved', async () => {
			unsavedRecords = [];

			const { result } = await openPageCallback( { pageId: 123 } );
			await vi.runAllTimersAsync();

			expect( result ).toMatchObject( { success: true, details: { fullPageLoad: true } } );
			expect( window.location.href ).toBe( '/wp-admin/post.php?post=123&action=edit' );
		} );

		it( 'stays put when the page is already open', async () => {
			openPageId = 123;

			const { result } = await openPageCallback( { pageId: 123 } );
			await vi.runAllTimersAsync();

			expect( result ).toMatchObject( { success: true, message: 'The page is already open.' } );
			expect( window.location.href ).toBe( location.href );
		} );

		it( 'does not load the page when a change was made before it could', async () => {
			unsavedRecords = [];

			await openPageCallback( { pageId: 123 } );
			unsavedRecords = [ about ];
			await vi.runAllTimersAsync();

			expect( window.location.href ).toBe( location.href );
		} );
	} );
} );
