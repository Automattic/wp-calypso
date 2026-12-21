import { vi } from 'vitest';
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
} from '../agent-activity-events';
import { getPendingReload, installWpAdminStaleScreen } from '../wp-admin-stale-screen';

const SETTLED_MS = 1500;

function send( eventName: string ): void {
	window.dispatchEvent( new CustomEvent( eventName, { detail: { surfaceId: 'site-changes-1' } } ) );
}

function type( selector: string ): void {
	document.querySelector( selector )!.dispatchEvent( new Event( 'input', { bubbles: true } ) );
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
		expect( getPendingReload() ).toBeNull();
	} );

	it( 'leaves the reload to the user, with the card, when the screen has unsaved edits and can’t be refreshed', async () => {
		const reload = setUp();

		type( '#blogname' );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload() ).toEqual( {
			surfaceId: 'site-changes-1',
			hasUnsavedEdits: true,
			fields: 'stale',
			reload,
		} );
	} );

	it( 'gives the untouched fields of a screen with unsaved edits the agent’s change, and keeps the edits', async () => {
		const reload = setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		field( '#tagline' ).value = 'My own tagline';
		type( '#tagline' );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( field( '#blogname' ).value ).toBe( 'New title' );
		expect( field( '#tagline' ).value ).toBe( 'My own tagline' );
		expect( getPendingReload() ).toEqual(
			expect.objectContaining( { fields: 'refreshed', hasUnsavedEdits: true } )
		);
	} );

	it( 'keeps the user’s edit to a field the agent also changed, and says so', async () => {
		setUp();
		freshScreen = renderScreen( 'New title', 'Old tagline' );

		field( '#blogname' ).value = 'My own title';
		type( '#blogname' );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( field( '#blogname' ).value ).toBe( 'My own title' );
		expect( getPendingReload() ).toEqual( expect.objectContaining( { fields: 'conflict' } ) );
	} );

	it( 'leaves the reload to the user when they are already typing their next message', async () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		type( '#chat-input' );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload() ).toEqual(
			expect.objectContaining( { surfaceId: 'site-changes-1', hasUnsavedEdits: false } )
		);
	} );

	it( 'puts nothing on the screen itself', async () => {
		setUp();

		type( '#blogname' );
		send( SITE_CHANGED_EVENT );
		await vi.advanceTimersByTimeAsync( SETTLED_MS );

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
		expect( getPendingReload() ).toBeNull();
	} );
} );
