import { select } from '@wordpress/data';
import { type Mock, type MockedFunction, vi } from 'vitest';
import {
	bindToOpenCanvas,
	blockCurrentRequest,
	getBlockingMove,
	getCanvasMove,
	startNewUserRequest,
	watchOpenCanvas,
} from '../canvas-binding';
import {
	assertCanvasUnmoved,
	bindToEditorPath,
	withCanvasBinding,
	withCanvasGuard,
} from '../canvas-guard';
import type { ClientContextType, ToolProvider } from '../../types';

vi.mock( '@wordpress/data', () => ( { select: vi.fn() } ) );

const mockSelect = select as MockedFunction< typeof select >;

/**
 * Point the mocked `core/editor` store at a given post.
 * @param post The post the editor is treated as having open, or null for no store.
 */
function setOpenPost( post: { id?: number | string; type?: string; title?: string } | null ) {
	mockSelect.mockImplementation( ( storeName ) => {
		if ( storeName !== 'core/editor' || ! post ) {
			return undefined as never;
		}
		return {
			getCurrentPostId: () => post.id,
			getCurrentPostType: () => post.type,
			getEditedPostAttribute: ( attribute: string ) =>
				attribute === 'title' ? post.title : undefined,
		} as never;
	} );
}

function createToolProvider( executeAbility = vi.fn() ): ToolProvider {
	return {
		getAbilities: vi.fn( () => Promise.resolve( [] ) ),
		executeAbility,
	} as unknown as ToolProvider;
}

function createClientContext( overrides: Partial< ClientContextType > = {} ): ClientContextType {
	return {
		url: 'https://example.com/wp-admin/site-editor.php',
		pathname: '/wp-admin/site-editor.php',
		search: '',
		environment: 'wp-admin',
		...overrides,
	};
}

const ABOUT_PAGE = { id: 12, type: 'page', title: 'About' };
const CONTACT_PAGE = { id: 34, type: 'page', title: 'Contact' };

describe( 'withCanvasGuard', () => {
	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
	} );

	it( 'refuses a canvas write once the canvas has moved', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		const result = await guarded!.executeAbility( 'big_sky__apply_block_edits', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( {
			returnToAgent: true,
			result: { success: false, error: 'editor_canvas_moved' },
		} );
		// Both pages named, so the model can tell the user what happened without
		// another round trip.
		expect( result.result.message ).toContain( 'About' );
		expect( result.result.message ).toContain( 'Contact' );
	} );

	it( 'runs a canvas write no chat made wherever the chat was, and leaves the chat unblocked', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big-sky/apply-block-edits', { toolCallId: null } );

		expect( executeAbility ).toHaveBeenCalledTimes( 1 );

		setOpenPost( ABOUT_PAGE );

		expect( getBlockingMove() ).toBeNull();
	} );

	it( 'runs a canvas write no chat made while the chat is blocked', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );
		blockCurrentRequest();

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big-sky/apply-block-edits', { toolCallId: null } );

		expect( executeAbility ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'matches the registered ability name as well as the agent-normalized one', async () => {
		// The agent invokes `big-sky/stream-page-design` as
		// `big_sky__stream_page_design`; matching only one form leaves the guard
		// inert for the other.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big-sky/stream-page-design', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'refuses a canvas write when the editor has no page open at all', async () => {
		// The looping case: page-design polls for a canvas to appear, so letting this
		// through leaves the agent retrying against a page that is never coming back.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( null );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		const result = await guarded!.executeAbility( 'big_sky__stream_page_design', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
		expect( result.result.error ).toBe( 'editor_canvas_closed' );
		expect( result.result.message ).toContain( 'About' );
		// The model is told not to route around the refusal, which is what keeps a
		// doomed request from being kept alive by a different tool.
		expect( result.result.message ).toContain( 'another way' );
	} );

	it( 'still allows a write while the canvas mounts after the agent navigates', async () => {
		// `editor-navigate` clears the binding, so the mount that follows is
		// unguarded and the ability's own readiness retry does its job.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', {} );
		setOpenPost( null );
		await guarded!.executeAbility( 'big_sky__stream_page_design', {} );

		expect( executeAbility ).toHaveBeenCalledWith( 'big_sky__stream_page_design', {} );
	} );

	it( 'guards restore-checkpoint too', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__restore_checkpoint', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
	} );

	it( 'keeps refusing for the rest of the request once blocked', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn();
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__apply_block_edits', {} );
		// The refused call's continuation rebinds to the page now open, so the live
		// reading agrees again — but the request stays refused.
		bindToOpenCanvas();
		const result = await guarded!.executeAbility( 'big_sky__apply_block_edits', {} );

		expect( executeAbility ).not.toHaveBeenCalled();
		expect( result.result.message ).toContain( 'About' );
	} );

	it( 'lets a canvas write through while the canvas has not moved', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await expect(
			guarded!.executeAbility( 'big_sky__apply_block_edits', { edits: [] } )
		).resolves.toEqual( { ok: true } );
		expect( executeAbility ).toHaveBeenCalledWith( 'big_sky__apply_block_edits', { edits: [] } );
	} );

	it( 'lets an unguarded ability through even when the canvas has moved', async () => {
		// `edit-entity-record` names its own target (`entityType`/`recordId`, often
		// site-level like `root`/`site` or `wp_navigation`), so moving the canvas
		// cannot redirect its write. Guarding it would refuse legitimate site-level
		// edits.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__edit_entity_record', {} );

		expect( executeAbility ).toHaveBeenCalled();
	} );

	it( 'drops the binding before an ability whose job is to move the canvas', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockImplementation( async () => {
			setOpenPost( CONTACT_PAGE );
			return { ok: true };
		} );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', {} );

		// The agent's own navigation must not read as a move on the next write.
		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'holds the destination while the navigation is still in flight', async () => {
		// The gap a bare `clearCanvasBinding()` leaves. agenttic-client re-requests
		// client context with every tool result, so the navigate result rebinds
		// before the editor has opened the page — and a just-created page is not in
		// the store yet, so the editor still reports the old one. Binding to the
		// destination up front stops that rebind latching the page being left.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		// `add-page` created page 34 server-side and asked the client to open it.
		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );

		// The tool result goes out while the editor is still showing About.
		bindToOpenCanvas();

		// The editor arrives at the new page.
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'catches the user leaving once the navigation has landed', async () => {
		// The binding must not stay pinned to the destination forever: once the
		// editor arrives, an ordinary user navigation is a move again.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );
		setOpenPost( CONTACT_PAGE );
		bindToOpenCanvas();

		setOpenPost( ABOUT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'Contact', to: 'About' } );
	} );

	it( 'puts the binding back when a navigation reports failure', async () => {
		// `editor-navigate` can answer `{ success: false }` without ever moving — a
		// save conflict, a stale page id, a network error. A destination left bound
		// for a trip that never started suppresses every move reading until the
		// editor reaches a page it is not going to reach.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi
			.fn()
			.mockResolvedValue( { result: { success: false, message: 'Could not open that page.' } } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );

		// The editor never left About, and then the user does.
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );

	it( 'keeps the destination bound when a navigation failed after moving', async () => {
		// The load timeout fires after the route has changed. Put back, the old
		// binding would read the late arrival as the user leaving.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( {
			result: { success: false, details: { path: '/page/34', navigated: true } },
		} );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'puts the binding back when a navigation throws', async () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockRejectedValue( new Error( 'Network error' ) );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		// The failure still reaches the caller: the guard restores the binding, it
		// does not swallow the error.
		await expect(
			guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } )
		).rejects.toThrow( 'Network error' );

		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );

	it( 'keeps guarding later writes in a turn whose navigation failed', async () => {
		// What the stuck destination cost: the write that follows a failed
		// navigation is the one that lands on the page the user moved to.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { result: { success: false } } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );
		setOpenPost( CONTACT_PAGE );
		const result = await guarded!.executeAbility( 'big_sky__apply_block_edits', {} );

		expect( executeAbility ).toHaveBeenCalledTimes( 1 );
		expect( result.result.error ).toBe( 'editor_canvas_moved' );
	} );

	it( 'keeps the destination when a navigation reports failure after landing', async () => {
		// The editor got there. A failure reported on the way out does not make the
		// page now on screen the wrong one to write to.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockImplementation( async () => {
			setOpenPost( CONTACT_PAGE );
			return { result: { success: false } };
		} );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'big_sky__editor_navigate', { path: '/page/34' } );

		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'puts the binding back when a navigation with no readable destination fails', async () => {
		// The other branch: `wp-admin/navigate` names no canvas, so the binding is
		// dropped rather than moved — but a navigation that never happened has to
		// leave the guard exactly where it found it either way.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { result: { success: false } } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'wp_admin__navigate', { path: '/wp-admin/plugins.php' } );
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );

	it( 'falls back to dropping the binding when the destination cannot be read', async () => {
		// `wp-admin/navigate` takes a wp-admin path, not a canvas, and a malformed
		// editor path names no page either. Unbound is the safe answer: it cannot
		// pin the request to a page it guessed wrong.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const executeAbility = vi.fn().mockResolvedValue( { ok: true } );
		const guarded = withCanvasGuard( createToolProvider( executeAbility ) );

		await guarded!.executeAbility( 'wp_admin__navigate', { path: '/wp-admin/plugins.php' } );
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'is a no-op without a tool provider', () => {
		expect( withCanvasGuard( undefined ) ).toBeUndefined();
	} );
} );

describe.each( [ 'executeAbility', 'callback' ] as const )( 'save guard through %s', ( path ) => {
	const save = vi.fn().mockResolvedValue( { result: { success: true }, returnToAgent: true } );
	const provider = {
		getAbilities: async () => [ { name: 'big-sky/save-changes', callback: save } ],
		executeAbility: save,
	} as unknown as ToolProvider;

	async function invokeSave() {
		const guarded = withCanvasGuard( provider )!;
		if ( path === 'executeAbility' ) {
			return guarded.executeAbility( 'big_sky__save_changes', {} );
		}
		const [ ability ] = await guarded.getAbilities();
		return ability.callback!( {} as never );
	}

	beforeEach( () => {
		mockSelect.mockReset();
		save.mockClear();
		startNewUserRequest();
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
	} );

	it( 'allows saves after a canvas move that has not stopped the request', async () => {
		setOpenPost( CONTACT_PAGE );

		const result = await invokeSave();

		expect( save ).toHaveBeenCalledTimes( 1 );
		expect( result.result.success ).toBe( true );
	} );

	it( 'refuses saves after an edit was refused, even after the continuation rebinds', async () => {
		setOpenPost( CONTACT_PAGE );
		const edit = vi.fn();
		await withCanvasGuard( createToolProvider( edit ) )!.executeAbility(
			'big-sky/apply-block-edits',
			{}
		);
		bindToOpenCanvas();

		const result = await invokeSave();

		expect( edit ).not.toHaveBeenCalled();
		expect( save ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( {
			result: { success: false, error: 'editor_request_blocked' },
			returnToAgent: true,
		} );
		expect( result.result.message ).toContain( 'No changes were saved' );
		expect( result.result.message ).toContain( 'Do not retry' );
	} );

	it( 'allows a new explicit save request after the previous request was stopped', async () => {
		setOpenPost( CONTACT_PAGE );
		blockCurrentRequest();

		expect( ( await invokeSave() ).result.success ).toBe( false );
		expect( save ).not.toHaveBeenCalled();

		startNewUserRequest();
		bindToOpenCanvas();

		expect( ( await invokeSave() ).result.success ).toBe( true );
		expect( save ).toHaveBeenCalledTimes( 1 );
	} );
} );

// The path production actually takes: agenttic-client calls `ability.callback`
// when it has one, and every Big Sky ability has one. A guard on
// `executeAbility` alone never runs against them, which a test calling
// `executeAbility` itself cannot see.
describe( 'withCanvasGuard, dispatched through ability callbacks', () => {
	/**
	 * Fetch a guarded ability the way agenttic-client does, then invoke it.
	 * @param provider The guarded provider.
	 * @param name     The registered ability name.
	 * @param input    The arguments, as agenttic-client passes them inline.
	 * @returns Whatever the callback answers.
	 */
	async function callAbility( provider: ToolProvider, name: string, input: unknown ) {
		const abilities = await provider.getAbilities();
		const ability = abilities.find( ( candidate ) => candidate.name === name );

		return ability!.callback!( input as never );
	}

	function createCallbackProvider( callback: Mock ): ToolProvider {
		return {
			getAbilities: vi.fn( () =>
				Promise.resolve( [
					{ name: 'big-sky/editor-navigate', callback },
					{ name: 'big-sky/stream-page-design', callback },
				] )
			),
			executeAbility: vi.fn(),
		} as unknown as ToolProvider;
	}

	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
	} );

	it( 'follows the agent to the page it navigates to', async () => {
		// The reported failure. `add-page` creates the page server-side and hands
		// the client an `editor-navigate` call, which arrives as a callback — so
		// this is the dispatch that has to move the binding.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const callback = vi.fn().mockResolvedValue( { result: { success: true }, ok: true } );
		const guarded = withCanvasGuard( createCallbackProvider( callback ) );

		await callAbility( guarded!, 'big-sky/editor-navigate', { path: '/page/34' } );

		// The navigate result rebinds before the editor has opened the new page.
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		expect( callback ).toHaveBeenCalled();
		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'refuses a canvas write whose page has moved', async () => {
		// The other half the callback path was skipping: with the guard only on
		// `executeAbility`, a stale write was never actually refused.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const callback = vi.fn();
		const guarded = withCanvasGuard( createCallbackProvider( callback ) );

		const result = await callAbility( guarded!, 'big-sky/stream-page-design', {} );

		expect( callback ).not.toHaveBeenCalled();
		// The same envelope the guarded abilities return from their own callbacks,
		// so agenttic-client reads `returnToAgent` off it unchanged.
		expect( result ).toMatchObject( {
			returnToAgent: true,
			result: { success: false, error: 'editor_canvas_moved' },
		} );
	} );

	it( 'keeps guarding after a navigation callback reports failure', async () => {
		// The same stuck destination on the dispatch that production uses. Big Sky
		// registers `editor-navigate` with a callback, so this is the path a failed
		// navigation actually takes.
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		const failure = {
			result: { success: false, message: 'Could not open that page.' },
			returnToAgent: true,
		};
		const callback = vi.fn().mockResolvedValue( failure );
		const guarded = withCanvasGuard( createCallbackProvider( callback ) );

		const navigation = await callAbility( guarded!, 'big-sky/editor-navigate', {
			path: '/page/34',
		} );

		// The tool result goes out while the editor is still on the page it never
		// left, and the user moves off it.
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );

		const design = await callAbility( guarded!, 'big-sky/stream-page-design', {} );

		// The ability's own answer is handed back untouched.
		expect( navigation ).toBe( failure );
		expect( callback ).toHaveBeenCalledTimes( 1 );
		expect( design ).toMatchObject( { result: { success: false, error: 'editor_canvas_moved' } } );
	} );

	it( 'leaves an ability without a callback untouched', async () => {
		// Nothing to wrap, and wrapping it would invent a callback that makes
		// agenttic-client stop falling back to `executeAbility` for it.
		const provider = {
			getAbilities: vi.fn( () => Promise.resolve( [ { name: 'big-sky/editor-navigate' } ] ) ),
			executeAbility: vi.fn(),
		} as unknown as ToolProvider;

		const abilities = await withCanvasGuard( provider )!.getAbilities();

		expect( abilities[ 0 ].callback ).toBeUndefined();
	} );
} );

describe( 'assertCanvasUnmoved', () => {
	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
	} );

	it( 'passes while the canvas has not moved', () => {
		expect( () => assertCanvasUnmoved() ).not.toThrow();
		expect( getBlockingMove() ).toBeNull();
	} );

	it( 'throws once it has, and blocks the rest of the request', () => {
		setOpenPost( CONTACT_PAGE );

		expect( () => assertCanvasUnmoved() ).toThrow( 'the editor left About' );

		setOpenPost( ABOUT_PAGE );

		expect( getBlockingMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );
} );

describe( 'assertCanvasUnmoved for a call no chat made', () => {
	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();
		setOpenPost( CONTACT_PAGE );
	} );

	it( 'passes on the page the call started on, even while the chat is blocked', () => {
		blockCurrentRequest();

		expect( () => assertCanvasUnmoved( watchOpenCanvas() ) ).not.toThrow();
	} );

	it( 'throws once that page is left, and leaves the chat unblocked', () => {
		const getOwnMove = watchOpenCanvas();
		setOpenPost( { id: 56, type: 'page', title: 'Shop' } );

		expect( () => assertCanvasUnmoved( getOwnMove ) ).toThrow( 'the editor left Contact' );

		// Back on the chat's page, a blocked request would still read as moved.
		setOpenPost( ABOUT_PAGE );

		expect( getBlockingMove() ).toBeNull();
	} );
} );

describe( 'bindToEditorPath', () => {
	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
	} );

	it.each( [
		{ path: '/page/34', to: 'a page', lands: CONTACT_PAGE },
		{ path: 'all-pages', to: 'the pages list', lands: null },
	] )( 'lets a navigation to $to run without reading as a move', ( { path, lands } ) => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		bindToEditorPath( path );
		setOpenPost( lands );

		expect( getCanvasMove() ).toBeNull();
	} );

	it( 'puts the binding back when the navigation never happens', () => {
		setOpenPost( ABOUT_PAGE );
		bindToOpenCanvas();

		bindToEditorPath( '/page/34' )();
		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );
} );

describe( 'withCanvasBinding', () => {
	beforeEach( () => {
		mockSelect.mockReset();
		startNewUserRequest();
	} );

	it( 'binds to the open canvas on every outgoing message', () => {
		setOpenPost( ABOUT_PAGE );
		const getClientContext = vi.fn().mockReturnValue( createClientContext() );

		const wrapped = withCanvasBinding( { getClientContext } );
		wrapped!.getClientContext();

		expect( getCanvasMove() ).toBeNull();

		setOpenPost( CONTACT_PAGE );

		expect( getCanvasMove() ).toEqual( { from: 'About', to: 'Contact' } );
	} );

	it( 'passes the context through untouched', () => {
		// Nothing is added to the wire: the binding is read from the editor store
		// here, not carried in the client context.
		setOpenPost( ABOUT_PAGE );
		const context = createClientContext( { currentPageContent: [] } );
		const wrapped = withCanvasBinding( { getClientContext: () => context } );

		expect( wrapped!.getClientContext() ).toBe( context );
	} );

	it( 'rebinds on each call, so a later message follows the user', () => {
		setOpenPost( ABOUT_PAGE );
		const wrapped = withCanvasBinding( { getClientContext: () => createClientContext() } );
		wrapped!.getClientContext();

		setOpenPost( CONTACT_PAGE );
		wrapped!.getClientContext();

		expect( getCanvasMove() ).toBeNull();
		expect( getBlockingMove() ).toBeNull();
	} );

	it( 'is a no-op without a context provider', () => {
		expect( withCanvasBinding( undefined ) ).toBeUndefined();
	} );
} );
