import { vi } from 'vitest';
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
} from '../agent-activity-events';
import { recordAgentsManagerTracksEvent } from '../tracks';
import { getScreenState, installWpAdminScreenSync, toggleConflict } from '../wp-admin-screen-sync';
import type { FetchedScreen } from '../wp-admin-screen-fields';

const { getDirtyRecords } = vi.hoisted( () => ( {
	getDirtyRecords: vi.fn( (): object[] => [] ),
} ) );

vi.mock( '../tracks', () => ( { recordAgentsManagerTracksEvent: vi.fn() } ) );
vi.mock( '@wordpress/data', () => ( {
	select: () => ( { __experimentalGetDirtyEntityRecords: getDirtyRecords } ),
} ) );

const SETTLED_MS = 1500;
const LEAVING_TIMEOUT_MS = 10_000;

function send( eventName: string, surfaceId = 'site-changes-1' ): void {
	window.dispatchEvent( new CustomEvent( eventName, { detail: { surfaceId } } ) );
}

function type( selector: string ): void {
	document.querySelector( selector )!.dispatchEvent( new Event( 'input', { bubbles: true } ) );
}

/** Type `value` in a field of the screen, without saving it. */
function edit( selector: string, value: string ): void {
	field( selector ).value = value;
	type( selector );
}

/** The agent saves a change, and the screen settles. */
async function saveChange( surfaceId?: string ): Promise< void > {
	send( SITE_CHANGED_EVENT, surfaceId );
	await vi.advanceTimersByTimeAsync( SETTLED_MS );
}

/** The screen as the server renders it now, unset when it isn't fetched. */
let freshScreen: string | undefined;

/** Whether the screen can be loaded again. */
let screenStatus: FetchedScreen[ 'status' ];

/** A settings screen with the chat beside it, and the handler installed. */
function setUp(
	fetchScreen = async (): Promise< FetchedScreen > => ( {
		status: screenStatus,
		html: freshScreen,
	} )
) {
	document.body.className = 'wp-admin options-general-php';
	document.body.innerHTML = `
		<div class="agenttic">
			<div data-slot="chat-input"><textarea id="chat-input" data-slot="textarea"></textarea></div>
		</div>
		<div id="wpbody-content">
			<div id="screen-meta"><input id="author-hide" name="author-hide" type="checkbox"></div>
			<div class="wrap">
				<form>
					<input id="blogname" name="blogname" value="My site">
					<input id="tagline" name="blogdescription" value="Old tagline">
				</form>
			</div>
		</div>`;

	const reload = vi.fn();
	onTestFinished( installWpAdminScreenSync( reload, fetchScreen ) );

	return reload;
}

function renderScreen( title: string, tagline: string ): string {
	return `<div id="wpbody-content"><form>
		<input name="blogname" value="${ title }">
		<input name="blogdescription" value="${ tagline }">
	</form></div>`;
}

function field( selector: string ): HTMLInputElement {
	return document.querySelector< HTMLInputElement >( selector )!;
}

describe( 'installWpAdminScreenSync', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.mocked( recordAgentsManagerTracksEvent ).mockClear();
		freshScreen = undefined;
		screenStatus = 'available';
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'reloads the screen once the turn that changed the site has ended', async () => {
		const reload = setUp();

		send( AGENT_TURN_STARTED_EVENT );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( reload ).not.toHaveBeenCalled();

		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	describe( 'before the reload', () => {
		it( 'says that it is reloading as soon as the change is announced', () => {
			setUp();
			send( AGENT_TURN_STARTED_EVENT );

			send( SITE_CHANGED_EVENT );

			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'reloading' );
		} );

		it( 'stops saying so as soon as the user starts a message', () => {
			setUp();
			send( SITE_CHANGED_EVENT );

			edit( '#chat-input', 'And' );

			expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		} );

		it( 'stops saying so as soon as the user edits the screen', () => {
			setUp();
			send( SITE_CHANGED_EVENT );

			edit( '#tagline', 'My own tagline' );

			expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		} );

		it( 'does not say so on a screen that never reloads by itself', () => {
			window.history.replaceState( {}, '', '/wp-admin/post-new.php' );
			onTestFinished( () => window.history.replaceState( {}, '', '/' ) );
			setUp();

			send( SITE_CHANGED_EVENT );

			expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		} );

		it( 'does not say so again after a later turn when the screen is gone', async () => {
			setUp();
			screenStatus = 'gone';
			await saveChange();

			send( AGENT_TURN_STARTED_EVENT );
			send( AGENT_TURN_ENDED_EVENT );

			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'gone' );
		} );
	} );

	describe( 'while the screen is fetched before a reload', () => {
		/** The agent saves a change, and the fetch waits for `finishFetch`. */
		async function startReload() {
			let finishFetch: ( screen: FetchedScreen ) => void;
			const reload = setUp(
				() =>
					new Promise( ( resolve ) => {
						finishFetch = resolve;
					} )
			);
			await saveChange();

			return {
				reload,
				finishFetch: async ( status: FetchedScreen[ 'status' ] ) => {
					finishFetch( { status } );
					await vi.advanceTimersByTimeAsync( 0 );
				},
			};
		}

		it( 'says that it is reloading, until the reload replaces the screen', async () => {
			const { reload, finishFetch } = await startReload();
			expect( reload ).not.toHaveBeenCalled();
			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'reloading' );

			await finishFetch( 'available' );
			expect( reload ).toHaveBeenCalledTimes( 1 );
			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'reloading' );
		} );

		it( 'says where the screen stands instead when it can’t be reloaded', async () => {
			const { reload, finishFetch } = await startReload();

			await finishFetch( 'gone' );

			expect( reload ).not.toHaveBeenCalled();
			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'gone' );
		} );

		it( 'stops saying so when another turn starts', async () => {
			const { reload, finishFetch } = await startReload();

			send( AGENT_TURN_STARTED_EVENT );
			await finishFetch( 'available' );

			expect( reload ).not.toHaveBeenCalled();
			expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		} );

		it( 'offers the reload when the user starts a message meanwhile', async () => {
			const { reload, finishFetch } = await startReload();

			edit( '#chat-input', 'And' );
			await finishFetch( 'available' );

			expect( reload ).not.toHaveBeenCalled();
			expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'stale' );
		} );
	} );

	it( 'never says that a screen with unsaved edits is reloading', async () => {
		const statuses: ( string | undefined )[] = [];
		setUp( async () => {
			statuses.push( getScreenState( 'site-changes-1' )?.status );
			return { status: 'available' };
		} );

		edit( '#tagline', 'My own tagline' );
		await saveChange();

		expect( statuses ).toEqual( [ undefined ] );
	} );

	it( 'records an automatic reload before it happens', async () => {
		const reload = setUp();

		await saveChange();

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_agents_manager_wp_admin_screen_synced',
			{ surface_id: 'site-changes-1', outcome: 'reloaded', has_unsaved_edits: false }
		);
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledBefore( reload );
	} );

	it( 'records what became of a screen it could not reload once, however many turns follow', async () => {
		setUp();
		freshScreen = renderScreen( 'My site', 'Old tagline' );

		edit( '#tagline', 'My own tagline' );
		await saveChange();
		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_agents_manager_wp_admin_screen_synced',
			{
				surface_id: 'site-changes-1',
				outcome: 'stale',
				has_unsaved_edits: true,
				refreshed_count: 0,
				has_stale_field: false,
			}
		);
	} );

	it( 'waits for a turn that carries on by itself after the change', async () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		send( AGENT_TURN_STARTED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'leaves a screen alone when the agent changed nothing', async () => {
		const reload = setUp();

		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
	} );

	it( 'leaves the reload to the user, with the card, when the screen has unsaved edits and can’t be refreshed', async () => {
		const reload = setUp();

		type( '#blogname' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' ) ).toEqual( {
			surfaceId: 'site-changes-1',
			hasUnsavedEdits: true,
			status: 'stale',
			reload,
		} );
	} );

	it( 'gives the untouched fields of a screen with unsaved edits the agent’s change, and keeps the edits', async () => {
		const reload = setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#tagline', 'My own tagline' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( field( '#blogname' ).value ).toBe( 'New title' );
		expect( field( '#tagline' ).value ).toBe( 'My own tagline' );
		expect( getScreenState( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { status: 'refreshed', hasUnsavedEdits: true } )
		);
	} );

	it( 'keeps the user’s edit to a field the agent also changed, and says so', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		expect( field( '#blogname' ).value ).toBe( 'My own title' );
		expect( getScreenState( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { status: 'conflict' } )
		);
	} );

	it( 'offers the reload over a conflict when a hidden setting is out of date too', async () => {
		setUp();
		const hiddenIcon = ( id: string ) => `<input type="hidden" name="site_icon" value="${ id }">`;
		document
			.querySelector( '#wpbody-content form' )!
			.insertAdjacentHTML( 'beforeend', hiddenIcon( '1' ) );
		freshScreen = renderScreen( 'New title', 'Old tagline' ).replace(
			'</form>',
			`${ hiddenIcon( '2' ) }</form>`
		);

		edit( '#blogname', 'My own title' );
		await saveChange();

		expect( getScreenState( 'site-changes-1' ) ).toMatchObject( {
			status: 'stale',
			hasUnsavedEdits: true,
		} );
	} );

	it( 'keeps what the card says when a later turn saves nothing', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#tagline', 'My own tagline' );
		await saveChange();

		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'refreshed' );
	} );

	it( 'refreshes the fields when the user edits the screen after the reload was offered', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		send( SITE_CHANGED_EVENT );
		edit( '#chat-input', 'And' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'stale' );

		edit( '#tagline', 'My own tagline' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( field( '#blogname' ).value ).toBe( 'New title' );
		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'refreshed' );
	} );

	it( 'keeps a conflict on its own card when a later change has none', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		await saveChange( 'site-changes-2' );

		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'conflict' );
		expect( getScreenState( 'site-changes-2' )?.status ).toBe( 'stale' );
	} );

	it( 'keeps an earlier conflict when the page fetched is not this screen', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );
		edit( '#blogname', 'My own title' );
		await saveChange();

		freshScreen = '<p>Maintenance</p>';
		await saveChange( 'site-changes-2' );

		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'conflict' );
	} );

	it( 'drops an earlier conflict once saving the screen would no longer replace the change', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		field( '#blogname' ).value = 'New title';
		await saveChange( 'site-changes-2' );

		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
	} );

	it( 'moves an earlier conflict to the card of a later one, which covers both', async () => {
		setUp();
		edit( '#blogname', 'My own title' );
		edit( '#tagline', 'My own tagline' );

		freshScreen = renderScreen( 'New title', 'Old tagline' );
		await saveChange();
		freshScreen = renderScreen( 'New title', 'New tagline' );
		await saveChange( 'site-changes-2' );
		toggleConflict( getScreenState( 'site-changes-2' )! );

		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		expect( field( '#blogname' ).value ).toBe( 'New title' );
		expect( field( '#tagline' ).value ).toBe( 'New tagline' );
	} );

	it( 'lets the user go back to their edit after a later change, until they edit the field again', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );
		edit( '#blogname', 'My own title' );
		await saveChange();

		toggleConflict( getScreenState( 'site-changes-1' )! );
		edit( '#tagline', 'My own tagline' );
		freshScreen = renderScreen( 'Newer title', 'Old tagline' );
		await saveChange( 'site-changes-2' );
		toggleConflict( getScreenState( 'site-changes-1' )! );
		expect( field( '#blogname' ).value ).toBe( 'My own title' );
		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'conflict' );

		toggleConflict( getScreenState( 'site-changes-1' )! );
		edit( '#blogname', 'Another title' );
		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
	} );

	it( 'goes back to the other edits after the user edited one of the fields again', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'New tagline' );
		edit( '#blogname', 'My own title' );
		edit( '#tagline', 'My own tagline' );
		await saveChange();

		toggleConflict( getScreenState( 'site-changes-1' )! );
		edit( '#tagline', 'Another tagline' );
		toggleConflict( getScreenState( 'site-changes-1' )! );

		expect( field( '#blogname' ).value ).toBe( 'My own title' );
		expect( field( '#tagline' ).value ).toBe( 'Another tagline' );
	} );

	it( 'warns about edits the user makes after the reload was offered', async () => {
		setUp();

		send( SITE_CHANGED_EVENT );
		edit( '#chat-input', 'And' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( getScreenState( 'site-changes-1' )?.hasUnsavedEdits ).toBe( false );

		type( '#tagline' );

		expect( getScreenState( 'site-changes-1' )?.hasUnsavedEdits ).toBe( true );
	} );

	it( 'keeps the reload on an earlier card until the fields are refreshed', async () => {
		setUp();

		type( '#blogname' );
		await saveChange();
		await saveChange( 'site-changes-2' );

		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'stale' );
		expect( getScreenState( 'site-changes-2' )?.status ).toBe( 'stale' );

		freshScreen = renderScreen( 'My site', 'New tagline' );
		await saveChange( 'site-changes-3' );

		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
		expect( getScreenState( 'site-changes-3' )?.status ).toBe( 'refreshed' );
	} );

	it( 'leaves the reload to the user while they write a message, and reloads after they sent it', async () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		edit( '#chat-input', 'And' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { status: 'stale', hasUnsavedEdits: false } )
		);

		field( '#chat-input' ).value = '';
		await saveChange( 'site-changes-2' );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reload over a field a script set without an event', async () => {
		const reload = setUp();

		field( '#tagline' ).dispatchEvent( new Event( 'pointerdown', { bubbles: true } ) );
		field( '#tagline' ).value = 'Picked';
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' )?.hasUnsavedEdits ).toBe( true );
	} );

	it( 'reloads a screen whose own script filled its fields before the user touched it', async () => {
		const reload = setUp();

		field( '#tagline' ).value = 'Filled by the script';
		field( '#tagline' ).dispatchEvent( new Event( 'pointerdown', { bubbles: true } ) );
		await saveChange();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reload over text in a visual editor, whose frame keeps its events', async () => {
		vi.stubGlobal( 'tinymce', { editors: [ { isDirty: () => true } ] } );
		onTestFinished( () => {
			vi.unstubAllGlobals();
		} );
		const reload = setUp();

		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' )?.hasUnsavedEdits ).toBe( true );
	} );

	it( 'does not reload over edits a screen keeps in a store, such as moved widgets', async () => {
		getDirtyRecords.mockReturnValue( [ { kind: 'root', name: 'postType' } ] );
		onTestFinished( () => {
			getDirtyRecords.mockReturnValue( [] );
		} );
		const reload = setUp();

		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' )?.hasUnsavedEdits ).toBe( true );
	} );

	it.each( [
		[ 'gone', 'gone' ],
		[ 'unknown', 'stale' ],
	] as const )(
		'keeps the screen and its chat when a reload would find it %s',
		async ( fetchedStatus, status ) => {
			screenStatus = fetchedStatus;
			const reload = setUp();

			await saveChange();

			expect( reload ).not.toHaveBeenCalled();
			expect( getScreenState( 'site-changes-1' )?.status ).toBe( status );
		}
	);

	it( 'does not reload over files still uploading', async () => {
		vi.stubGlobal( 'wp', { Uploader: { queue: { length: 1 } } } );
		onTestFinished( () => {
			vi.unstubAllGlobals();
		} );
		const reload = setUp();

		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'reloads once the field with the user’s text is gone, as when the chat closes', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML( 'beforeend', '<input id="closed-input">' );

		edit( '#closed-input', 'Half a message' );
		field( '#closed-input' ).remove();
		await saveChange();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reload over text in a dialog, which sits outside the screen', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML( 'beforeend', '<input id="dialog-input">' );

		edit( '#dialog-input', 'New category' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'does not reload over a message that a clicked suggestion filled in', async () => {
		const reload = setUp();

		field( '#chat-input' ).value = 'Write a post about';
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'does not reload over a message when the user filled something else after it', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML( 'beforeend', '<input id="search">' );

		edit( '#chat-input', 'And' );
		type( '#search' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'does not reload over a message in a chat the user minimized', async () => {
		const reload = setUp();

		edit( '#chat-input', 'And' );
		document.body.dispatchEvent( new Event( 'pointerdown', { bubbles: true } ) );
		document.querySelector( '[data-slot="chat-input"]' )!.remove();
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'reloads once the user closed the chat, which drops the message', async () => {
		const reload = setUp();

		edit( '#chat-input', 'And' );
		document.querySelector( '.agenttic' )!.remove();
		await saveChange();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reload while the user is leaving for another page, unless they stay', async () => {
		const reload = setUp();
		send( SITE_CHANGED_EVENT );

		window.dispatchEvent( new Event( 'beforeunload' ) );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' ) ).toBeNull();

		await vi.advanceTimersByTimeAsync( LEAVING_TIMEOUT_MS );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reload over a page the user was leaving when the change came', async () => {
		const reload = setUp();

		window.dispatchEvent( new Event( 'beforeunload' ) );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'offers the reload when the user chose to stay on the screen', async () => {
		const reload = setUp();
		reload.mockImplementation( () => window.dispatchEvent( new Event( 'beforeunload' ) ) );
		await saveChange();
		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'reloading' );

		await vi.advanceTimersByTimeAsync( LEAVING_TIMEOUT_MS );

		expect( getScreenState( 'site-changes-1' )?.status ).toBe( 'stale' );
		expect( reload ).toHaveBeenCalledTimes( 1 );

		// A later turn that saves nothing doesn't ask again.
		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'still refreshes the fields right away when the user edits after staying', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );
		window.dispatchEvent( new Event( 'beforeunload' ) );

		edit( '#tagline', 'My own tagline' );
		await saveChange();

		expect( field( '#blogname' ).value ).toBe( 'New title' );
	} );

	it( 'does not reload over an image waiting to be sent', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML(
			'beforeend',
			'<div data-slot="image-uploader"><img alt=""></div>'
		);

		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'does not reload over a dialog’s field the user cleared', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML( 'beforeend', '<input id="dialog-input" value="Old">' );

		edit( '#dialog-input', '' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'reloads once a screen that was gone is back', async () => {
		screenStatus = 'gone';
		const reload = setUp();
		await saveChange();

		screenStatus = 'available';
		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reloads after the user ticked something outside the screen', async () => {
		const reload = setUp();
		document.body.insertAdjacentHTML( 'beforeend', '<input id="tick" type="checkbox" checked>' );

		type( '#tick' );
		await saveChange();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reloads after the user changed Screen Options, which save themselves', async () => {
		const reload = setUp();

		field( '#author-hide' ).checked = true;
		type( '#author-hide' );
		await saveChange();

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reloads when the user only typed in the chat before the change', async () => {
		const reload = setUp();

		// The message was sent, so its input is empty again.
		type( '#chat-input' );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does nothing in an editor, which shows the agent’s changes itself', async () => {
		const reload = setUp();
		document.body.className = 'wp-admin post-php post-type-post block-editor-page';

		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getScreenState( 'site-changes-1' ) ).toBeNull();
	} );
} );
