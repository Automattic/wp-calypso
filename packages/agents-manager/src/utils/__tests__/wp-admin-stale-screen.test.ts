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

/** A settings screen with the chat beside it, and the handler installed. */
function setUp() {
	document.body.className = 'wp-admin options-general-php';
	document.body.innerHTML = `
		<div id="agents-manager-chat"><textarea id="chat-input"></textarea></div>
		<div id="wpbody-content">
			<div class="wrap">
				<h1>General Settings</h1>
				<hr class="wp-header-end">
				<form><input id="blogname" value="My site"></form>
			</div>
		</div>`;

	const reload = vi.fn();
	onTestFinished( installWpAdminStaleScreen( reload ) );

	return reload;
}

describe( 'installWpAdminStaleScreen', () => {
	beforeEach( () => {
		vi.useFakeTimers();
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

	it( 'leaves the reload to the user, with the card, when the screen has unsaved edits', () => {
		const reload = setUp();

		type( '#blogname' );
		send( SITE_CHANGED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload() ).toEqual( {
			surfaceId: 'site-changes-1',
			hasUnsavedEdits: true,
			reload,
		} );
	} );

	it( 'leaves the reload to the user when they are already typing their next message', () => {
		const reload = setUp();

		send( SITE_CHANGED_EVENT );
		type( '#chat-input' );
		vi.advanceTimersByTime( SETTLED_MS );

		expect( reload ).not.toHaveBeenCalled();
		expect( getPendingReload() ).toEqual(
			expect.objectContaining( { surfaceId: 'site-changes-1', hasUnsavedEdits: false } )
		);
	} );

	it( 'puts nothing on the screen itself', () => {
		setUp();

		type( '#blogname' );
		send( SITE_CHANGED_EVENT );
		vi.advanceTimersByTime( SETTLED_MS );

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
