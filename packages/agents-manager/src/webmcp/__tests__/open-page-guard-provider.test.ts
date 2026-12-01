import { vi } from 'vitest';
import { resolveCanvasKey } from '../../utils/canvas-binding';
import { isLoadingWholePage } from '../../utils/load-whole-page';
import type { ToolProvider } from '../../extension-types';

vi.mock( '../../utils/canvas-binding', () => ( { resolveCanvasKey: vi.fn() } ) );
vi.mock( '../../utils/load-whole-page', () => ( { isLoadingWholePage: vi.fn() } ) );

const EDIT = 'big-sky/apply-block-edits';
const RENAME = 'big-sky/edit-entity-record';
const READ_TREE = 'agents-manager/get-block-tree';
const READ_STATE = 'agents-manager/get-editor-state';
const OPEN_PAGE = 'agents-manager/open-page';

const executeAbility = vi.fn();
const toolProvider: ToolProvider = { getAbilities: vi.fn(), executeAbility };
const success = { result: { success: true } };
const refusal = {
	result: expect.objectContaining( {
		success: false,
		error: expect.stringContaining( 'not the one you last read' ),
	} ),
	returnToAgent: true,
};

const openPage = ( key: string | null ) => vi.mocked( resolveCanvasKey ).mockReturnValue( key );

describe( 'withOpenPageGuard', () => {
	let withOpenPageGuard: typeof import( '../open-page-guard-provider' ).withOpenPageGuard;

	// A new guard for each call, as a replaced adapter makes one.
	const call = ( name: string ) => withOpenPageGuard( toolProvider ).executeAbility( name, {} );

	beforeEach( async () => {
		vi.resetModules();
		( { withOpenPageGuard } = await import( '../open-page-guard-provider' ) );
		executeAbility.mockReset().mockResolvedValue( success );
		vi.mocked( isLoadingWholePage ).mockReturnValue( false );
		openPage( 'page:1' );
	} );

	it.each( [
		[ EDIT, READ_TREE ],
		[ RENAME, READ_STATE ],
	] )( 'refuses %s on another page after %s, until that page is read', async ( edit, read ) => {
		await call( read );
		openPage( 'page:2' );

		expect( await call( edit ) ).toEqual( refusal );
		expect( executeAbility ).not.toHaveBeenCalledWith( edit, {} );

		await call( read );

		expect( await call( edit ) ).toBe( success );
	} );

	it( 'runs an edit once the page last read is open again', async () => {
		await call( READ_TREE );
		openPage( 'page:2' );
		await call( EDIT );
		openPage( 'page:1' );

		expect( await call( EDIT ) ).toBe( success );
	} );

	it.each( [ EDIT, READ_TREE, 'big-sky/set-site-logo' ] )(
		'refuses %s while another page loads',
		async ( name ) => {
			await call( READ_TREE );
			vi.mocked( isLoadingWholePage ).mockReturnValue( true );

			expect( ( await call( name ) ).result.error ).toContain( 'reloading to open another page' );
		}
	);

	it( 'can open a page while another one loads', async () => {
		vi.mocked( isLoadingWholePage ).mockReturnValue( true );

		expect( await call( OPEN_PAGE ) ).toBe( success );
	} );

	it.each( [ 'page:1', null ] )( 'refuses an edit before any read, with %s open', async ( key ) => {
		openPage( key );

		expect( await call( EDIT ) ).toEqual( refusal );
	} );

	it( 'runs a tool that does not edit the open page after a page change', async () => {
		await call( READ_TREE );
		openPage( 'page:2' );

		expect( await call( 'big-sky/apply-update-theme' ) ).toBe( success );
	} );

	it.each( [
		[ 'a read that failed', READ_TREE, { result: { success: false } } ],
		[ 'a tool that reads no page', 'core/get-site-info', success ],
	] )( 'keeps refusing after %s on the new page', async ( _, name, result ) => {
		await call( READ_TREE );
		openPage( 'page:2' );
		executeAbility.mockResolvedValueOnce( result );

		await call( name );

		expect( await call( EDIT ) ).toEqual( refusal );
	} );

	it.each( [ 'page:1', 'page:2' ] )(
		'refuses an edit of %s when the page changed during the read',
		async ( key ) => {
			await call( READ_TREE );
			executeAbility.mockImplementationOnce( async () => {
				openPage( 'page:2' );

				return success;
			} );
			await call( READ_TREE );
			openPage( key );

			expect( await call( EDIT ) ).toEqual( refusal );
		}
	);
} );
