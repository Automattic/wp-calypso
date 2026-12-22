import { vi } from 'vitest';
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
} from '../agent-activity-events';
import { getPendingReload, installWpAdminStaleScreen } from '../wp-admin-stale-screen';

const SETTLED_MS = 1500;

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

/** The screen as the server renders it now, or `null` when it can't be fetched. */
let freshScreen: string | null;

/** A settings screen with the chat beside it, and the handler installed. */
function setUp() {
	document.body.className = 'wp-admin options-general-php';
	document.body.innerHTML = `
		<div id="agents-manager-chat"><textarea id="chat-input"></textarea></div>
		<div id="wpbody-content">
			<div class="wrap">
				<h1>General Settings</h1>
				<hr class="wp-header-end">
				<form>
					<input id="blogname" name="blogname" value="My site">
					<input id="tagline" name="blogdescription" value="Old tagline">
				</form>
			</div>
		</div>`;

	const reload = vi.fn();
	onTestFinished( installWpAdminStaleScreen( reload, async () => freshScreen ) );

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

describe( 'installWpAdminStaleScreen', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		freshScreen = null;
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'reloads the screen once the turn that changed the site has ended', () => {
		const reload = setUp();

		send( AGENT_TURN_STARTED_EVENT );
		send( SITE_CHANGED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );
		expect( reload ).not.toHaveBeenCalled();

		send( AGENT_TURN_ENDED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'waits for a turn that carries on by itself after the change', () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		send( AGENT_TURN_STARTED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
	} );

	it( 'leaves a screen alone when the agent changed nothing', () => {
		const reload = setUp();

		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload( 'site-changes-1' ) ).toBeNull();
	} );

	it( 'leaves the reload to the user, with the card, when the screen has unsaved edits and can’t be refreshed', async () => {
		const reload = setUp();

		type( '#blogname' );
		await saveChange();

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload( 'site-changes-1' ) ).toEqual( {
			surfaceId: 'site-changes-1',
			hasUnsavedEdits: true,
			fields: 'stale',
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
		expect( getPendingReload( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { fields: 'refreshed', hasUnsavedEdits: true } )
		);
	} );

	it( 'keeps the user’s edit to a field the agent also changed, and says so', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		expect( field( '#blogname' ).value ).toBe( 'My own title' );
		expect( getPendingReload( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { fields: 'conflict' } )
		);
	} );

	it( 'keeps what the card says when a later turn saves nothing', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#tagline', 'My own tagline' );
		await saveChange();

		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( getPendingReload( 'site-changes-1' )?.fields ).toBe( 'refreshed' );
	} );

	it( 'still refreshes the fields when the user edits the screen after the reload was offered', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		send( SITE_CHANGED_EVENT );
		type( '#chat-input' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( getPendingReload( 'site-changes-1' )?.fields ).toBe( 'stale' );

		edit( '#tagline', 'My own tagline' );
		send( AGENT_TURN_STARTED_EVENT );
		send( AGENT_TURN_ENDED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( field( '#blogname' ).value ).toBe( 'New title' );
		expect( getPendingReload( 'site-changes-1' )?.fields ).toBe( 'refreshed' );
	} );

	it( 'keeps a conflict on its own card when a later change has none', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		await saveChange( 'site-changes-2' );

		expect( getPendingReload( 'site-changes-1' )?.fields ).toBe( 'conflict' );
		expect( getPendingReload( 'site-changes-2' )?.fields ).toBe( 'stale' );
	} );

	it( 'drops an earlier conflict once saving the screen would no longer replace the change', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		edit( '#blogname', 'My own title' );
		await saveChange();

		field( '#blogname' ).value = 'New title';
		await saveChange( 'site-changes-2' );

		expect( getPendingReload( 'site-changes-1' ) ).toBeNull();
	} );

	it( 'warns about edits the user makes after the reload was offered', async () => {
		setUp();

		send( SITE_CHANGED_EVENT );
		type( '#chat-input' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );
		expect( getPendingReload( 'site-changes-1' )?.hasUnsavedEdits ).toBe( false );

		type( '#tagline' );

		expect( getPendingReload( 'site-changes-1' )?.hasUnsavedEdits ).toBe( true );
	} );

	it( 'keeps the reload on an earlier card until the fields are refreshed', async () => {
		setUp();

		type( '#blogname' );
		await saveChange();
		await saveChange( 'site-changes-2' );

		expect( getPendingReload( 'site-changes-1' )?.fields ).toBe( 'stale' );
		expect( getPendingReload( 'site-changes-2' )?.fields ).toBe( 'stale' );

		freshScreen = renderScreen( 'My site', 'New tagline' );
		await saveChange( 'site-changes-3' );

		expect( getPendingReload( 'site-changes-1' ) ).toBeNull();
		expect( getPendingReload( 'site-changes-3' )?.fields ).toBe( 'refreshed' );
	} );

	it( 'leaves the reload to the user when they are already typing their next message', async () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		type( '#chat-input' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload( 'site-changes-1' ) ).toEqual(
			expect.objectContaining( { surfaceId: 'site-changes-1', hasUnsavedEdits: false } )
		);
	} );

	it( 'puts nothing on the screen itself', async () => {
		setUp();

		type( '#blogname' );
		await saveChange();

		expect( document.querySelector( '#wpbody-content .notice' ) ).toBeNull();
	} );

	it( 'reloads when the user only typed in the chat before the change', () => {
		const reload = setUp();

		type( '#chat-input' );
		send( SITE_CHANGED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does nothing in an editor, which shows the agent’s changes itself', () => {
		const reload = setUp();
		document.body.className = 'wp-admin post-php post-type-post block-editor-page';

		send( SITE_CHANGED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload( 'site-changes-1' ) ).toBeNull();
	} );
} );
