import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SITE_CHANGED_EVENT } from '../../utils/agent-activity-events';
import { installWpAdminStaleScreen } from '../../utils/wp-admin-stale-screen';
import SavedChanges from '../saved-changes';

/** A settings screen the agent just changed something behind, after the user typed in `selector`. */
async function changeSiteAfterTypingIn( selector: string, freshScreen: string | null = null ) {
	document.body.className = 'wp-admin options-general-php';
	const screenElement = document.createElement( 'div' );
	screenElement.id = 'wpbody-content';
	screenElement.innerHTML =
		'<input id="blogname" name="blogname" value="Old"><input name="tagline" value="Old">';
	const chatInput = document.createElement( 'textarea' );
	chatInput.id = 'chat-input';
	document.body.append( screenElement, chatInput );

	const reload = vi.fn();
	const uninstall = installWpAdminStaleScreen( reload, async () => freshScreen );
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
		const input = document.querySelector< HTMLInputElement >( selector )!;

		input.value = 'Mine';
		input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	};

	await act( async () => {
		// Screen edits count from page load; chat typing only once the screen is stale.
		if ( selector === '#blogname' ) {
			typeIn();
			send();
		} else {
			send();
			typeIn();
		}
		await vi.runAllTimersAsync();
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

	it.each( [ 'https://example.com/wp-admin/', 'javascript:alert(1)' ] )(
		'does not link to `%s`',
		( url ) => {
			render(
				<SavedChanges
					changes={ [ { summary: 'Changed menus', links: [ { label: 'Open', url } ] } ] }
				/>
			);

			expect( screen.getByText( 'Changed menus', { exact: false } ) ).toBeVisible();
			expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		}
	);

	it.each( [
		[ 'the open page', '/wp-admin/options-general.php', false ],
		[ 'another page', '/wp-admin/plugins.php', true ],
		[ 'another post in the same screen', '/wp-admin/options-general.php?post=5', true ],
	] )( 'links to %s only when it leads elsewhere', ( _case, url, isLinked ) => {
		window.history.replaceState( {}, '', '/wp-admin/options-general.php?settings-updated=true' );
		onTestFinished( () => window.history.replaceState( {}, '', '/' ) );

		render(
			<SavedChanges changes={ [ { summary: 'Saved', links: [ { label: 'Open', url } ] } ] } />
		);

		expect( screen.queryAllByRole( 'link', { name: 'Open' } ) ).toHaveLength( isLinked ? 1 : 0 );
	} );

	it( 'renders a summary as text, not markup', () => {
		render( <SavedChanges changes={ [ { summary: '<b>Bold</b> **title**' } ] } /> );

		expect( screen.getByText( '<b>Bold</b> **title**' ) ).toBeVisible();
	} );

	describe( 'on a screen that could not reload by itself', () => {
		beforeEach( () => {
			vi.useFakeTimers( { shouldAdvanceTime: true } );
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		it( 'ends the last change’s links with a reload, and says reloading discards the screen’s unsaved edits', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			const reload = await changeSiteAfterTypingIn( '#blogname' );

			const lastChange = screen.getAllByRole( 'listitem' )[ 1 ];
			expect( lastChange ).toContainElement(
				screen.getByRole( 'button', { name: 'Reload page' } )
			);
			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'This page may not show the change yet. Reloading discards your unsaved edits.'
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
			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'This page may not show the change yet.'
			);
			expect( screen.getByRole( 'status' ) ).not.toHaveTextContent( 'discards' );
		} );

		it.each( [
			[
				'the fields took the change',
				'<input name="blogname" value="Old"><input name="tagline" value="New">',
				'This page’s fields now show the change. Your unsaved edits are still here.',
			],
			[
				'the user edited a field the change also set',
				'<input name="blogname" value="New"><input name="tagline" value="Old">',
				'You edited a field the agent also changed. Saving this page replaces the agent’s change.',
			],
		] )( 'says so, and offers no reload, when %s', async ( _case, freshFields, note ) => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-1" /> );
			await changeSiteAfterTypingIn(
				'#blogname',
				`<div id="wpbody-content">${ freshFields }</div>`
			);

			expect( screen.getByRole( 'status' ) ).toHaveTextContent( note );
			expect( screen.queryByRole( 'button', { name: 'Reload page' } ) ).not.toBeInTheDocument();
		} );

		it.each( [
			[ 'a post, on the posts list', 'edit.php', 'post.php?post=5&action=edit', true ],
			[ 'a setting, on another settings page', 'options-reading.php', 'options-general.php', true ],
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
				expect( screen.queryAllByRole( 'status' ) ).toHaveLength( isOffered ? 1 : 0 );
			}
		);

		it( 'offers nothing on an earlier card', async () => {
			render( <SavedChanges changes={ TWO_CHANGES } surfaceId="site-changes-earlier" /> );
			await changeSiteAfterTypingIn( '#blogname' );

			expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
		} );
	} );
} );
