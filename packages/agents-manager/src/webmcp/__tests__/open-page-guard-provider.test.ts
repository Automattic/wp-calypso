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
const PAGE_TITLE = { entityType: 'postType', entityName: 'page', recordId: 1, record: {} };
const SITE_TITLE = { entityType: 'root', entityName: 'site', recordId: 'site_title', record: {} };
const MENU = { entityType: 'postType', entityName: 'wp_navigation', recordId: 7, record: {} };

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
	let getErrorType: typeof import( '../error-type' ).getErrorType;

	// A new guard for each call, as a replaced adapter makes one.
	const call = ( name: string, input = {} ) =>
		withOpenPageGuard( toolProvider ).executeAbility( name, input );

	beforeEach( async () => {
		vi.resetModules();
		( { withOpenPageGuard } = await import( '../open-page-guard-provider' ) );
		( { getErrorType } = await import( '../error-type' ) );
		executeAbility.mockReset().mockResolvedValue( success );
		vi.mocked( isLoadingWholePage ).mockReturnValue( false );
		openPage( 'page:1' );
	} );

	it.each( [
		[ EDIT, '', READ_TREE, {} ],
		[ RENAME, ' of the page title', READ_STATE, { editEntities: [ PAGE_TITLE ] } ],
		[
			RENAME,
			' of the page and site titles',
			READ_STATE,
			{ editEntities: [ SITE_TITLE, PAGE_TITLE ] },
		],
		[ RENAME, ' of the page title and a menu', READ_STATE, { editEntities: [ MENU, PAGE_TITLE ] } ],
	] )(
		'refuses %s%s on another page after %s, until that page is read',
		async ( edit, _case, read, input ) => {
			await call( read );
			openPage( 'page:2' );

			expect( await call( edit, input ) ).toEqual( refusal );
			expect( executeAbility ).not.toHaveBeenCalledWith( edit, input );

			await call( read );

			expect( await call( edit, input ) ).toBe( success );
		}
	);

	it.each( [
		[ 'a site title', [ SITE_TITLE ] ],
		[ 'a menu', [ MENU ] ],
		[ 'a site title and a menu', [ SITE_TITLE, MENU ] ],
	] )( 'runs an edit of %s before any read', async ( _case, editEntities ) => {
		expect( await call( RENAME, { editEntities } ) ).toBe( success );
	} );

	it( 'runs an edit once the page last read is open again', async () => {
		await call( READ_TREE );
		openPage( 'page:2' );
		await call( EDIT );
		openPage( 'page:1' );

		expect( await call( EDIT ) ).toBe( success );
	} );

	describe.each( [ EDIT, READ_TREE, OPEN_PAGE ] )( '%s', ( name ) => {
		it( 'is refused while another page loads', async () => {
			vi.mocked( isLoadingWholePage ).mockReturnValue( true );

			const refused = await call( name );

			expect( refused.result.error ).toContain( 'opening another page' );
			expect( getErrorType( refused ) ).toBe( 'page_opening' );
		} );

		it( 'is refused while open-page runs', async () => {
			executeAbility.mockReturnValueOnce( new Promise( () => {} ) );
			call( OPEN_PAGE );

			const { result } = await call( name );

			expect( result.error ).toContain( 'opening another page' );
		} );
	} );

	it( 'refuses open-page until a running call ends, even by throwing', async () => {
		const { promise, reject } = Promise.withResolvers();
		executeAbility.mockReturnValueOnce( promise );
		const running = call( READ_TREE );

		const refused = await call( OPEN_PAGE );

		expect( refused.result.error ).toContain( 'still running' );
		expect( getErrorType( refused ) ).toBe( 'call_running' );

		reject( new Error( 'Failed' ) );
		await expect( running ).rejects.toThrow( 'Failed' );

		expect( await call( OPEN_PAGE ) ).toBe( success );
	} );

	it( 'lets other calls overlap', async () => {
		executeAbility.mockReturnValueOnce( new Promise( () => {} ) );
		call( READ_TREE );

		expect( await call( READ_STATE ) ).toBe( success );
	} );

	it( 'runs other calls once open-page ends', async () => {
		await call( OPEN_PAGE );

		expect( await call( READ_TREE ) ).toBe( success );
	} );

	it.each( [ 'page:1', null ] )( 'refuses an edit before any read, with %s open', async ( key ) => {
		openPage( key );

		const refused = await call( EDIT );

		expect( refused ).toEqual( refusal );
		expect( getErrorType( refused ) ).toBe( 'page_not_read' );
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
