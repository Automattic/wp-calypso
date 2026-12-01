import apiFetch from '@wordpress/api-fetch';
import { vi } from 'vitest';
import { getEditorHistory } from '../../../utils/editor-history';
import { isEditorPage } from '../../../utils/is-editor-page';
import { loadWholePage } from '../../../utils/load-whole-page';
import { getLoadedPageId, navigateEditorWithoutSaving } from '../../editor-navigate/callback';
import { openPageCallback } from '../callback';

const { getDirtyRecords } = vi.hoisted( () => ( { getDirtyRecords: vi.fn() } ) );

vi.mock( '@wordpress/api-fetch' );
vi.mock( '@wordpress/data', () => ( {
	select: () => ( { __experimentalGetDirtyEntityRecords: getDirtyRecords } ),
} ) );
vi.mock( '../../../utils/editor-history', () => ( { getEditorHistory: vi.fn() } ) );
vi.mock( '../../../utils/is-editor-page', () => ( { isEditorPage: vi.fn() } ) );
vi.mock( '../../../utils/load-whole-page', () => ( { loadWholePage: vi.fn() } ) );
vi.mock( '../../editor-navigate/callback', () => ( {
	adminUrl: ( file: string ) => `/wp-admin/${ file }`,
	getLoadedPageId: vi.fn(),
	navigateEditorWithoutSaving: vi.fn(),
} ) );

const unsavedRecords = [
	{ name: 'page', title: 'About' },
	{ name: 'site', title: '' },
];

describe( 'openPageCallback', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( apiFetch ).mockResolvedValue( { status: 'publish' } );
		vi.mocked( isEditorPage ).mockReturnValue( true );
		vi.mocked( getEditorHistory ).mockReturnValue( undefined );
		vi.mocked( getLoadedPageId ).mockReturnValue( 456 );
		getDirtyRecords.mockReturnValue( unsavedRecords );
	} );

	it( 'does nothing outside the editor', async () => {
		vi.mocked( isEditorPage ).mockReturnValue( false );

		const { result } = await openPageCallback( { pageId: 123 } );

		expect( result.success ).toBe( false );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it.each( [ undefined, '123' ] )( 'refuses %j as a page ID', async ( pageId ) => {
		const { result } = await openPageCallback( { pageId } );

		expect( result.success ).toBe( false );
		expect( apiFetch ).not.toHaveBeenCalled();
	} );

	it( 'refuses a page the user cannot edit, and says why', async () => {
		vi.mocked( apiFetch ).mockRejectedValue( new Error( 'Invalid post ID.' ) );

		const { result } = await openPageCallback( { pageId: 123 } );

		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/pages/123?context=edit&_fields=status',
		} );
		expect( result.error ).toContain( 'Invalid post ID.' );
	} );

	it( 'refuses a page in the trash', async () => {
		vi.mocked( apiFetch ).mockResolvedValue( { status: 'trash' } );

		const { result } = await openPageCallback( { pageId: 123 } );

		expect( result.error ).toContain( 'in the trash' );
	} );

	it( 'moves through the router, with unsaved changes too', async () => {
		vi.mocked( getEditorHistory ).mockReturnValue( { navigate: vi.fn() } );

		await openPageCallback( { pageId: 123 } );

		expect( navigateEditorWithoutSaving ).toHaveBeenCalledWith( 'page/123', 'Opened the page.' );
		expect( loadWholePage ).not.toHaveBeenCalled();
	} );

	describe( 'with no router', () => {
		it( 'refuses while there are unsaved changes, and names them', async () => {
			const { result } = await openPageCallback( { pageId: 123 } );

			expect( result.error ).toContain( 'changes to About, site.' );
			expect( loadWholePage ).not.toHaveBeenCalled();
		} );

		it( 'stays put when the page is already open', async () => {
			vi.mocked( getLoadedPageId ).mockReturnValue( 123 );

			const { result } = await openPageCallback( { pageId: 123 } );

			expect( result.success ).toBe( true );
			expect( loadWholePage ).not.toHaveBeenCalled();
		} );

		it( 'loads the page in the post editor, unless a change is made first', async () => {
			getDirtyRecords.mockReturnValue( [] );

			const { result } = await openPageCallback( { pageId: 123 } );
			const [ url, canLeave ] = vi.mocked( loadWholePage ).mock.calls[ 0 ];

			expect( result.success ).toBe( true );
			expect( url ).toBe( '/wp-admin/post.php?post=123&action=edit' );
			expect( canLeave?.() ).toBe( true );

			getDirtyRecords.mockReturnValue( unsavedRecords );

			expect( canLeave?.() ).toBe( false );
		} );
	} );
} );
