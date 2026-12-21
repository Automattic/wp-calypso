import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SITE_CHANGED_EVENT } from '../../utils/agent-activity-events';
import { installWpAdminStaleScreen } from '../../utils/wp-admin-stale-screen';
import { StaleScreenReload } from '../stale-screen-reload';

/** A settings screen the agent just changed something behind, after the user typed in `selector`. */
function changeSiteAfterTypingIn( selector: string ) {
	document.body.className = 'wp-admin options-general-php';
	const screenElement = document.createElement( 'div' );
	screenElement.id = 'wpbody-content';
	screenElement.innerHTML = '<input id="blogname">';
	const chatInput = document.createElement( 'textarea' );
	chatInput.id = 'chat-input';
	document.body.append( screenElement, chatInput );

	const reload = vi.fn();
	const uninstall = installWpAdminStaleScreen( reload );
	onTestFinished( () => {
		uninstall();
		screenElement.remove();
		chatInput.remove();
	} );

	const send = () =>
		window.dispatchEvent(
			new CustomEvent( SITE_CHANGED_EVENT, { detail: { surfaceId: 'site-changes-1' } } )
		);
	const typeIn = () =>
		document.querySelector( selector )!.dispatchEvent( new Event( 'input', { bubbles: true } ) );

	act( () => {
		// Screen edits count from page load; chat typing only once the screen is stale.
		if ( selector === '#blogname' ) {
			typeIn();
			send();
		} else {
			send();
			typeIn();
		}
		vi.runAllTimers();
	} );

	return reload;
}

describe( 'StaleScreenReload', () => {
	beforeEach( () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'warns that reloading discards the screen’s unsaved changes, and reloads on request', async () => {
		render( <StaleScreenReload surfaceId="site-changes-1" /> );
		const reload = changeSiteAfterTypingIn( '#blogname' );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Reloading discards them.' );

		await userEvent
			.setup( { advanceTimers: vi.advanceTimersByTime } )
			.click( screen.getByRole( 'button', { name: 'Reload' } ) );
		expect( reload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers the reload without the warning when the user only typed in the chat', () => {
		render( <StaleScreenReload surfaceId="site-changes-1" /> );
		changeSiteAfterTypingIn( '#chat-input' );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'This screen doesn’t show this yet.'
		);
		expect( screen.getByRole( 'status' ) ).not.toHaveTextContent( 'discards' );
	} );

	it( 'shows nothing under another card', () => {
		render( <StaleScreenReload surfaceId="site-changes-earlier" /> );
		changeSiteAfterTypingIn( '#blogname' );

		expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
	} );
} );
