import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SITE_CHANGED_EVENT } from '../../utils/agent-activity-events';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { installWpAdminScreenSync } from '../../utils/wp-admin-screen-sync';
import SavedChanges from '../saved-changes';
import type { FetchedScreen } from '../../utils/wp-admin-screen-fields';

vi.mock( '../../utils/tracks', () => ( { recordAgentsManagerTracksEvent: vi.fn() } ) );

/** A settings screen the agent just changed something behind, after the user typed in `selector`. */
async function changeSiteAfterTypingIn(
	selector: string,
	freshScreen: FetchedScreen = { status: 'unknown' }
) {
	document.body.className = 'wp-admin options-general-php';
	const screenElement = document.createElement( 'div' );
	screenElement.id = 'wpbody-content';
	screenElement.innerHTML =
		'<label for="blogname">Site Title</label><input id="blogname" name="blogname" value="Old"><input name="tagline" value="Old">';
	const chatInput = document.createElement( 'textarea' );
	chatInput.id = 'chat-input';
	document.body.append( screenElement, chatInput );

	const reload = vi.fn();
	const uninstall = installWpAdminScreenSync( reload, async () => freshScreen );
	onTestFinished( () => {
		uninstall();
		screenElement.remove();
		chatInput.remove();
	} );

	const send = () =>
		window.dispatchEvent(
			new CustomEvent( SITE_CHANGED_EVENT, { detail: { surfaceId: 'site-changes-1' } } )
		);
	const typeIn = () => {
		document.querySelectorAll< HTMLInputElement >( selector ).forEach( ( input ) => {
			input.value = 'Mine';
			input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		} );
	};

	await act( async () => {
		typeIn();
		send();
		await vi.advanceTimersByTimeAsync( 1500 );
	} );

	return reload;
}

const TWO_CHANGES = [
	{ summary: 'Updated the post “Foo”', links: [ { label: 'Edit', url: '/wp-admin/post.php' } ] },
	{ summary: 'Updated your site settings' },
];

describe( 'SavedChanges', () => {
	it( 'lists each change with its links', () => {
		render(
			<SavedChanges
				changes={ [
					{
						summary: 'Updated the post “Foo”',
						links: [
							{ label: 'Edit', url: '/wp-admin/post.php?post=5&action=edit' },
							{ label: 'Preview', url: `${ window.location.origin }/?p=5&preview=true` },
						],
					},
					{ summary: 'Updated your site settings' },
				] }
			/>
		);

		expect( screen.getByRole( 'list', { name: 'Saved to your site' } ) ).toBeVisible();
		expect( screen.getByText( 'Updated the post “Foo”', { exact: false } ) ).toBeVisible();
		expect( screen.getByText( 'Updated your site settings' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Edit' } ) ).toHaveAttribute(
			'href',
			`${ window.location.origin }/wp-admin/post.php?post=5&action=edit`
		);
		expect( screen.getByRole( 'link', { name: 'Preview' } ) ).toHaveAttribute(
			'href',
			`${ window.location.origin }/?p=5&preview=true`
		);
	} );

	it( 'links to a post on the site’s own domain, which its wp-admin may not use', () => {
		const url = 'https://example.com/hello/';
		render(
			<SavedChanges
				changes={ [ { summary: 'Updated the post “Foo”', links: [ { label: 'View', url } ] } ] }
			/>
		);

		expect( screen.getByRole( 'link', { name: 'View' } ) ).toHaveAttribute( 'href', url );
	} );

	it( 'does not make an unsafe URL a link', () => {
		render(
			<SavedChanges
				changes={ [
					{ summary: 'Changed menus', links: [ { label: 'Open', url: 'javascript:alert(1)' } ] },
				] }
			/>
		);

		expect( screen.getByText( 'Changed menus' ) ).toBeVisible();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'the open page', 'options-general.php?settings-updated=true', 'options-general.php', false ],
		[ 'another settings page', 'options-reading.php', 'options-general.php', true ],
		[ 'another page', 'options-general.php', 'plugins.php', true ],
		[
			'the settings, from a plugin’s page',
			'options-general.php?page=akismet',
			'options-general.php',
			true,
		],
		[ 'another post', 'post.php?post=4', 'post.php?post=5', true ],
	] )( 'links to %s only when it leads elsewhere', ( _case, page, link, isLinked ) => {
		window.history.replaceState( {}, '', `/wp-admin/${ page }` );
		onTestFinished( () => window.history.replaceState( {}, '', '/' ) );

		render(
			<SavedChanges
				changes={ [
					{ summary: 'Saved', links: [ { label: 'Open', url: `/wp-admin/${ link }` } ] },
				] }
			/>
		);

		expect( screen.queryAllByRole( 'link', { name: 'Open' } ) ).toHaveLength( isLinked ? 1 : 0 );
	} );

	it( 'renders a summary as text, not markup', () => {
		render( <SavedChanges changes={ [ { summary: '<b>Bold</b> **title**' } ] } /> );

		expect( screen.getByText( '<b>Bold</b> **title**' ) ).toBeVisible();
	} );

	describe( 'on a wp-admin screen', () => {
		beforeEach( () => {
			vi.useFakeTimers( { shouldAdvanceTime: true } );
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		it( 'says that the screen is reloading, and offers no reload', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			const reload = await changeSiteAfterTypingIn( '#nothing', { status: 'available' } );

			expect( reload ).toHaveBeenCalledTimes( 1 );
			expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Reloading this page…' );
			expect( screen.queryByRole( 'button', { name: 'Reload page' } ) ).not.toBeInTheDocument();
		} );

		it( 'offers the reload under the last change, and says it discards the screen’s unsaved edits', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			const reload = await changeSiteAfterTypingIn( '#blogname' );

			const lastChange = screen.getAllByRole( 'listitem' )[ 1 ];
			expect( lastChange ).toContainElement(
				screen.getByRole( 'button', { name: 'Reload page' } )
			);
			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'This page may be out of date. Reloading will discard your unsaved edits.'
			);

			await userEvent
				.setup( { advanceTimers: vi.advanceTimersByTime } )
				.click( screen.getByRole( 'button', { name: 'Reload page' } ) );
			expect( reload ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'says why to reload, without the warning, when the user only typed in the chat', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#chat-input' );

			expect( screen.getByRole( 'button', { name: 'Reload page' } ) ).toBeVisible();
			expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'This page may be out of date.' );
			expect( screen.getByRole( 'status' ) ).not.toHaveTextContent( 'discard' );
		} );

		it.each( [
			[
				'the fields took the change',
				'<input name="blogname" value="Old"><input name="tagline" value="New">',
				'This page is up to date. Your unsaved edits are still here.',
			],
			[
				'the user edited a field the change also set',
				'<input name="blogname" value="New"><input name="tagline" value="Old">',
				'You also edited “Site Title”. Saving will replace the agent’s change.',
			],
		] )( 'says so, and offers no reload, when %s', async ( _case, freshFields, note ) => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#blogname', {
				status: 'available',
				html: `<div id="wpbody-content">${ freshFields }</div>`,
			} );

			expect( screen.getByRole( 'status' ) ).toHaveTextContent( note );
			expect( screen.queryByRole( 'button', { name: 'Reload page' } ) ).not.toBeInTheDocument();
		} );

		it( 'lets the user switch an edited field to the agent’s change and back', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#blogname', {
				status: 'available',
				html: '<div id="wpbody-content"><input name="blogname" value="New"></div>',
			} );

			await user.click( screen.getByRole( 'button', { name: 'Use agent’s change' } ) );
			expect( screen.getByLabelText( 'Site Title' ) ).toHaveValue( 'New' );
			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'“Site Title” now shows the agent’s change.'
			);

			await user.click( screen.getByRole( 'button', { name: 'Restore my edit' } ) );
			expect( screen.getByLabelText( 'Site Title' ) ).toHaveValue( 'Mine' );
			expect( screen.getByRole( 'button', { name: 'Use agent’s change' } ) ).toHaveFocus();
		} );

		it( 'records which action the user took', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#blogname', {
				status: 'available',
				html: '<div id="wpbody-content"><input name="blogname" value="New"></div>',
			} );
			vi.mocked( recordAgentsManagerTracksEvent ).mockClear();

			await user.click( screen.getByRole( 'button', { name: 'Use agent’s change' } ) );
			await user.click( screen.getByRole( 'button', { name: 'Restore my edit' } ) );
			await user.click( screen.getByRole( 'link', { name: 'Edit' } ) );

			expect( vi.mocked( recordAgentsManagerTracksEvent ).mock.calls ).toEqual(
				[ 'use_agent_change', 'restore_edit', 'open_link' ].map( ( action ) => [
					'calypso_agents_manager_saved_changes_clicked',
					{ surface_id: 'site-changes-1', card_action: action },
				] )
			);
		} );

		it( 'speaks of the fields together when there are several', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#wpbody-content input', {
				status: 'available',
				html: '<div id="wpbody-content"><input name="blogname" value="New"><input name="tagline" value="New"></div>',
			} );

			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'You also edited what the agent changed. Saving will replace the agent’s change.'
			);

			await user.click( screen.getByRole( 'button', { name: 'Use agent’s change' } ) );
			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'This page now shows the agent’s change.'
			);
			expect( screen.getByRole( 'button', { name: 'Restore my edit' } ) ).toHaveFocus();
		} );

		it.each( [
			[ 'a post, on the posts list', 'edit.php', 'post.php?post=5&action=edit', true ],
			[ 'a setting, on its page', 'options-general.php', 'options-general.php', true ],
			[
				'a setting, on another settings page',
				'options-reading.php',
				'options-general.php',
				false,
			],
			[ 'a plugin, on the plugins page', 'plugins.php', 'plugins.php', true ],
			[ 'a plugin, on the Add Plugins page', 'plugin-install.php', 'plugins.php', true ],
			[ 'a post, on a settings page', 'options-general.php', 'post.php?post=5&action=edit', false ],
			[ 'a setting, on the posts list', 'edit.php', 'options-general.php', false ],
		] )(
			'offers the reload only where the change may show: %s',
			async ( _case, page, link, isOffered ) => {
				window.history.replaceState( {}, '', `/wp-admin/${ page }` );
				onTestFinished( () => window.history.replaceState( {}, '', '/' ) );

				render(
					<SavedChanges
						changes={ [
							{ summary: 'Saved', links: [ { label: 'Open', url: `/wp-admin/${ link }` } ] },
						] }
						surfaceId="site-changes-1"
					/>
				);
				await changeSiteAfterTypingIn( '#blogname' );

				expect( screen.queryAllByRole( 'button', { name: 'Reload page' } ) ).toHaveLength(
					isOffered ? 1 : 0
				);
				expect( screen.getByRole( 'status' ).textContent !== '' ).toBe( isOffered );
			}
		);

		it( 'says when the screen is gone, and offers no reload', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn( '#blogname', { status: 'gone' } );

			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'This page is no longer available.'
			);
			expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		} );

		it( 'offers nothing on an earlier card', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-earlier" /> );
			await changeSiteAfterTypingIn( '#blogname' );

			expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
		} );
	} );
} );
