/**
 * @vitest-environment jsdom
 */
import {
	siteWordPressMigrationConfigurationQuery,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { WordPressMigration } from '..';
import { render, queryClient } from '../../../../../test-utils';
import type { Site } from '@automattic/api-core';

const site = {
	ID: 42,
	slug: 'example.wordpress.com',
	name: 'Example',
	URL: 'https://example.wordpress.com',
	site_migration: { type: 'wordpress', status_v2: 'started' },
} as unknown as Site;

const migration = ( status: string, extra = {} ) => ( {
	status,
	phase: null,
	findings: [],
	progress: null,
	source_url: 'https://www.example.com',
	started_at: null,
	completed_at: null,
	notification_emails: [],
	handed_off: false,
	...extra,
} );

const finding = ( code: string, severity: string ) => ( {
	code,
	severity,
	resolution: severity === 'warning' ? 'accept' : 'retry',
	suggested_action: null,
	label: `${ code } label`,
	message: `${ code } message`,
} );

const running = migration( 'running', {
	phase: 'migration',
	notification_emails: [ 'owner@example.com' ],
} );

const configuration = {
	source_url: 'https://www.example.com',
	source_connection: null,
	available_source_connections: [
		{
			method: 'manual-wpcom-install',
			key: 'public-key',
			plugin_url: 'https://wordpress.org/plugins/wpcom-migration/',
			install_url: 'https://www.example.com/wp-admin/plugin-install.php',
			connect_url: 'https://www.example.com/wp-admin/admin.php?page=wpcom-migration-status',
			manual_url: 'https://www.example.com/wp-admin/admin.php?page=wpcom-migration-manual',
		},
	],
};

const unreachable = ( extra = {} ) =>
	migration( 'failed', {
		phase: 'preflight',
		findings: [
			{ ...finding( 'source_plugin_unreachable', 'failure' ), suggested_action: 'connect_source' },
		],
		...extra,
	} );

// A run stopped by an address that may not be the site being migrated.
const wrongAddress = ( code: string, data = {} ) =>
	migration( 'failed', {
		phase: 'preflight',
		findings: [ { ...finding( code, 'failure' ), suggested_action: 'change_source', data } ],
	} );

const lastAttempt = ( code: string ) => `The last attempt ran into a problem: ${ code } label`;

const connectedConfiguration = () => ( {
	...configuration,
	available_source_connections: [
		{ ...configuration.available_source_connections[ 0 ], connected: true },
	],
} );

const mockApi = () => nock( 'https://public-api.wordpress.com' );
const statusPath = '/wpcom/v2/sites/42/wordpress-migration/status';
const configurePath = '/wpcom/v2/sites/42/wordpress-migration/configure';
const runPath = '/wpcom/v2/sites/42/wordpress-migration/run';

// A source that reads as connected starts copying on its own, so these hold the start back to look at the page before it.
function holdAutoStart() {
	mockApi().post( configurePath ).delay( 10000 ).reply( 200, configuration );
}

describe( 'WordPressMigration', () => {
	beforeEach( () => {
		window.localStorage.clear();
	} );

	afterEach( () => {
		vi.useRealTimers();
		queryClient.clear();
		// After clearing: going back to the default focus state refetches every query it finds, and a refetch still in
		// flight would take the next test's mocked replies.
		focusManager.setFocused( undefined );
		window.history.replaceState( {}, '', '/' );
		window._sva = undefined;
	} );

	test( 'asks for the migration survey once per migration, even when the run is resumed', async () => {
		const invokeEvent = vi.fn();
		Object.assign( window, { _sva: { invokeEvent } } );
		const started = { ...running, started_at: '2026-11-05T10:00:00+00:00' };
		mockApi().get( statusPath ).query( true ).reply( 200, started );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration ).persist();

		const { unmount } = render( <WordPressMigration site={ site } />, { queryClient } );
		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( invokeEvent ).toHaveBeenCalledTimes( 1 );
		expect( invokeEvent ).toHaveBeenCalledWith( 'migrationStarted' );
		unmount();

		// Coming back to the same migration, resumed after a pause, doesn't ask again.
		queryClient.clear();
		const resumed = { ...running, started_at: '2026-11-05T11:00:00+00:00' };
		mockApi().get( statusPath ).query( true ).reply( 200, resumed );
		render( <WordPressMigration site={ site } />, { queryClient } );
		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( invokeEvent ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'includes the source path in the in-progress heading', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply( 200, { ...running, source_url: 'https://www.example.com/shop/' } );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Migrating example.com/shop/' } )
		).toBeVisible();
	} );

	test( 'installs the plugin through Jetpack when the source allows it, then points to connecting it', async () => {
		const jetpackConfiguration = {
			...configuration,
			available_source_connections: [
				{
					...configuration.available_source_connections[ 0 ],
					can_install_via_jetpack: true,
					jetpack_install_blog_id: 777,
				},
			],
		};
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, jetpackConfiguration ).persist();
		const install = mockApi()
			.post( '/rest/v1.2/sites/777/plugins/wpcom-migration/install' )
			.reply( 200, { slug: 'wpcom-migration', name: 'wpcom-migration/wpcom_migration' } );
		const activate = mockApi()
			.post( '/rest/v1.2/sites/777/plugins/wpcom-migration%2Fwpcom_migration', { active: true } )
			.reply( 200, { id: 'wpcom-migration/wpcom-migration', active: true } );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const button = await screen.findByRole( 'button', { name: 'Install the plugin' } );
		expect(
			screen.getByText( /We’ll install and activate the Migrate to WordPress.com plugin/ )
		).toBeVisible();
		expect( screen.queryByRole( 'link', { name: /Install the plugin/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /Open the plugin’s settings page/ ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: /The plugin is connected, start the migration/ } )
		).not.toBeInTheDocument();
		await waitFor( () => expect( button ).toBeEnabled() );
		await userEvent.click( button );

		expect( await screen.findByText( 'Plugin installed' ) ).toBeVisible();
		expect( install.isDone() ).toBe( true );
		expect( activate.isDone() ).toBe( true );
		expect( screen.getByRole( 'link', { name: /connect it on your site/ } ) ).toHaveAttribute(
			'href',
			configuration.available_source_connections[ 0 ].connect_url
		);
	} );

	test( 'activates the plugin Jetpack already installed on an earlier attempt', async () => {
		const jetpackConfiguration = {
			...configuration,
			available_source_connections: [
				{
					...configuration.available_source_connections[ 0 ],
					can_install_via_jetpack: true,
					jetpack_install_blog_id: 777,
				},
			],
		};
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, jetpackConfiguration ).persist();
		mockApi().post( '/rest/v1.2/sites/777/plugins/wpcom-migration/install' ).reply( 400, {
			error: 'plugin_already_installed',
			message: 'The plugin is already installed',
		} );
		mockApi()
			.get( '/rest/v1.2/sites/777/plugins' )
			.query( true )
			.reply( 200, {
				plugins: [
					{ slug: 'wpcom-migration', id: 'wpcom-migration/wpcom_migration', active: false },
				],
			} );
		const activate = mockApi()
			.post( '/rest/v1.2/sites/777/plugins/wpcom-migration%2Fwpcom_migration', { active: true } )
			.reply( 200, { slug: 'wpcom-migration', active: true } );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const button = await screen.findByRole( 'button', { name: 'Install the plugin' } );
		await waitFor( () => expect( button ).toBeEnabled() );
		await userEvent.click( button );

		expect( await screen.findByText( 'Plugin installed' ) ).toBeVisible();
		expect( activate.isDone() ).toBe( true );
		expect( screen.queryByText( 'We couldn’t install the plugin' ) ).not.toBeInTheDocument();
	} );

	test( 'skips the install for a plugin that is already active on the source', async () => {
		const activeConfiguration = {
			...configuration,
			available_source_connections: [
				{ ...configuration.available_source_connections[ 0 ], source_plugin_status: 'active' },
			],
		};
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, activeConfiguration ).persist();

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Connect our plugin to start the migration' } )
		).toBeVisible();
		expect( screen.queryByText( /Install the plugin/ ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: /Connect the plugin/ } ) ).toHaveAttribute(
			'href',
			configuration.available_source_connections[ 0 ].connect_url
		);
	} );

	test( 'activates a plugin the source already has without installing it again', async () => {
		const jetpackConfiguration = {
			...configuration,
			available_source_connections: [
				{
					...configuration.available_source_connections[ 0 ],
					can_install_via_jetpack: true,
					jetpack_install_blog_id: 777,
					source_plugin_status: 'inactive',
				},
			],
		};
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, jetpackConfiguration ).persist();
		mockApi()
			.get( '/rest/v1.2/sites/777/plugins' )
			.query( true )
			.reply( 200, {
				plugins: [
					{ slug: 'wpcom-migration', id: 'wpcom-migration/wpcom_migration', active: false },
				],
			} );
		const activate = mockApi()
			.post( '/rest/v1.2/sites/777/plugins/wpcom-migration%2Fwpcom_migration', { active: true } )
			.reply( 200, { slug: 'wpcom-migration', active: true } );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const button = await screen.findByRole( 'button', { name: 'Activate the plugin' } );
		expect( screen.getByText( /Select Activate the plugin/ ) ).toBeVisible();
		await waitFor( () => expect( button ).toBeEnabled() );
		await userEvent.click( button );

		expect( await screen.findByText( 'Plugin installed' ) ).toBeVisible();
		expect( activate.isDone() ).toBe( true );
	} );

	test( 'goes on to connecting when Jetpack finds the plugin already active', async () => {
		const jetpackConfiguration = {
			...configuration,
			available_source_connections: [
				{
					...configuration.available_source_connections[ 0 ],
					can_install_via_jetpack: true,
					jetpack_install_blog_id: 777,
				},
			],
		};
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, jetpackConfiguration ).persist();
		mockApi().post( '/rest/v1.2/sites/777/plugins/wpcom-migration/install' ).reply( 400, {
			error: 'plugin_already_installed',
			message: 'The plugin is already installed',
		} );
		mockApi()
			.get( '/rest/v1.2/sites/777/plugins' )
			.query( true )
			.reply( 200, {
				plugins: [
					{ slug: 'wpcom-migration', id: 'wpcom-migration/wpcom_migration', active: true },
				],
			} );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const button = await screen.findByRole( 'button', { name: 'Install the plugin' } );
		await waitFor( () => expect( button ).toBeEnabled() );
		await userEvent.click( button );

		expect( await screen.findByText( 'Plugin installed' ) ).toBeVisible();
		expect( screen.queryByText( 'We couldn’t install the plugin' ) ).not.toBeInTheDocument();
	} );

	test( 'walks through connecting the source, then follows the migration once it starts', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const [ manualInstall ] = configuration.available_source_connections;
		expect(
			await screen.findByRole( 'heading', { name: 'Install our plugin to start the migration' } )
		).toBeVisible();
		await waitFor( () =>
			expect( screen.getByRole( 'link', { name: /Install the plugin/ } ) ).toHaveAttribute(
				'href',
				manualInstall.install_url
			)
		);
		expect( screen.queryByText( 'Plugin installed and connected' ) ).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'link', { name: /Have our team handle this migration/ } )
		).toHaveAttribute( 'href', `/sites/${ site.slug }/migration-overview/assisted` );

		// The install button comes first: the other ways in are only there for people who have trouble with it.
		expect( screen.queryByRole( 'link', { name: /WordPress.org/ } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: /Having trouble/ } ) );
		expect( screen.getByRole( 'link', { name: /WordPress.org/ } ) ).toHaveAttribute(
			'href',
			manualInstall.plugin_url
		);
		expect( screen.getByRole( 'link', { name: /settings page/ } ) ).toHaveAttribute(
			'href',
			manualInstall.connect_url
		);
		expect( screen.getByRole( 'textbox', { name: 'Migration key' } ) ).toHaveValue( 'public-key' );
		expect( screen.getByRole( 'link', { name: /migration key page/ } ) ).toHaveAttribute(
			'href',
			manualInstall.manual_url
		);

		const configure = mockApi()
			.post( configurePath, { source_connection: { method: 'manual-wpcom-install' } } )
			.reply( 200, configuration );
		const run = mockApi().post( runPath, {} ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'The plugin is connected, start the migration' } )
		);

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect(
			screen.getAllByRole( 'progressbar' ).map( ( bar ) => bar.getAttribute( 'aria-label' ) )
		).toEqual( [ 'Verifying', 'Copying', 'Finishing' ] );
		expect( screen.getByRole( 'strong' ) ).toHaveTextContent( 'owner@example.com' );
		expect( configure.isDone() ).toBe( true );
		expect( run.isDone() ).toBe( true );
	} );

	test.each( [
		[ 'https://www.example.com/shop/', 'example.com/shop/' ],
		[ 'https://www.example.com/', 'example.com' ],
	] )( 'shows the source address in the prompt for %s', async ( sourceUrl, label ) => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply( 200, migration( 'not_started', { source_url: sourceUrl } ) );
		mockApi()
			.get( configurePath )
			.query( true )
			.reply( 200, { ...configuration, source_url: sourceUrl } );

		render( <WordPressMigration site={ site } />, { queryClient } );
		await userEvent.click( await screen.findByRole( 'button', { name: /Having trouble/ } ) );

		expect(
			screen.getByText(
				( _, element ) =>
					element?.textContent ===
					`Is ${ label } not the site you’re migrating from? Change the address`
			)
		).toBeVisible();
	} );

	test( 'starts copying on its own when the source is already connected', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );
		const configure = mockApi()
			.post( configurePath, { source_connection: { method: 'manual-wpcom-install' } } )
			.reply( 200, configuration );
		const run = mockApi().post( runPath, {} ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( configure.isDone() ).toBe( true );
		expect( run.isDone() ).toBe( true );
	} );

	test( 'tells people who connected the plugin to start the migration', async () => {
		holdAutoStart();
		const sourceUrl = 'https://www.example.com/shop/';
		mockApi()
			.get( statusPath )
			.query( true )
			.reply( 200, migration( 'not_started', { source_url: sourceUrl } ) );
		mockApi()
			.get( configurePath )
			.query( true )
			.reply( 200, {
				...configuration,
				source_url: sourceUrl,
				available_source_connections: [
					{ ...configuration.available_source_connections[ 0 ], connected: true },
				],
			} );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( 'Plugin installed and connected' ) ).toBeVisible();
		expect(
			screen.getByRole( 'heading', { name: 'Ready to migrate example.com/shop/' } )
		).toBeVisible();
		expect( screen.queryByRole( 'link', { name: /Install the plugin/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /install and activate/ ) ).not.toBeVisible();
		expect(
			screen.getByRole( 'button', { name: /Having trouble/, hidden: true } )
		).not.toBeVisible();
	} );

	test( 'notices the plugin being connected in another tab', async () => {
		holdAutoStart();
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Install our plugin to start the migration' } )
		).toBeVisible();

		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );
		act( () => focusManager.setFocused( true ) );

		expect( await screen.findByText( 'Plugin installed and connected' ) ).toBeVisible();
	} );

	test( 'warns when the plugin is active on the WordPress.com site, until the source is connected', async () => {
		holdAutoStart();
		const onDestination = ( connected: boolean ) => ( {
			...configuration,
			available_source_connections: [
				{
					...configuration.available_source_connections[ 0 ],
					connected,
					installed_on_destination: true,
				},
			],
		} );
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, onDestination( false ) );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByText( 'Install the plugin on the site you’re migrating from' )
		).toBeVisible();
		expect( screen.getByText( /active on your WordPress.com site/ ) ).toHaveTextContent(
			'The Migrate to WordPress.com plugin is active on your WordPress.com site, but it needs to be on example.com. Click the button below to install it.'
		);

		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, onDestination( true ) );
		act( () => focusManager.setFocused( true ) );

		expect( await screen.findByText( 'Plugin installed and connected' ) ).toBeVisible();
		expect(
			screen.queryByText( 'Install the plugin on the site you’re migrating from' )
		).not.toBeInTheDocument();
	} );

	test( 'keeps an unreachable plugin up on its own until the next run, but offers to start once connected', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, unreachable() );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( lastAttempt( 'source_plugin_unreachable' ) ) ).toBeVisible();
		expect( screen.queryByText( 'Plugin installed and connected' ) ).not.toBeInTheDocument();

		// Connected in another tab, then back to this one. The source may still refuse a run, so the refusal stays,
		// without a success notice beside it, and the steps give way to how the source reads now.
		mockApi().get( statusPath ).query( true ).reply( 200, unreachable() );
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );
		act( () => focusManager.setFocused( true ) );

		await waitFor( () =>
			expect( screen.queryByRole( 'link', { name: /Install the plugin/ } ) ).not.toBeInTheDocument()
		);
		expect( screen.getByText( lastAttempt( 'source_plugin_unreachable' ) ) ).toBeVisible();
		expect( screen.queryByText( 'Plugin installed and connected' ) ).not.toBeInTheDocument();
		expect( screen.getByText( /appears to have the plugin installed/ ) ).toBeVisible();
		expect( screen.queryByText( /install and activate/ ) ).not.toBeVisible();
		expect( screen.getByRole( 'button', { name: /Having trouble/ } ) ).toBeVisible();

		const configure = mockApi()
			.post( configurePath, { source_connection: { method: 'manual-wpcom-install' } } )
			.reply( 200, connectedConfiguration() );
		const run = mockApi().post( runPath, {} ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click( screen.getByRole( 'button', { name: 'Start the migration' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( configure.isDone() ).toBe( true );
		expect( run.isDone() ).toBe( true );
	} );

	test( 'offers to change the address of a source whose plugin can’t be reached', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, unreachable() );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const back = await screen.findByRole( 'link', {
			name: 'Change the address of the site you’re migrating from',
		} );
		const url = new URL( back.getAttribute( 'href' ) ?? '' );
		expect( url.pathname ).toBe( '/setup/site-migration/site-migration-identify' );
		expect( Object.fromEntries( url.searchParams ) ).toMatchObject( {
			siteId: '42',
			siteSlug: 'example.wordpress.com',
			from: 'https://www.example.com',
		} );
		// Filled in, not checked again straight away.
		expect( url.searchParams.has( 'start' ) ).toBe( false );

		await userEvent.click( screen.getByRole( 'button', { name: /Having trouble/ } ) );

		expect( screen.getByRole( 'link', { name: 'Change the address' } ) ).toHaveAttribute(
			'href',
			back.getAttribute( 'href' )
		);
	} );

	test( 'sends an address that may not be the site being migrated to changing it, or back to setup', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, wrongAddress( 'source_not_wordpress' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Your migration stopped' } )
		).toBeVisible();
		expect( screen.getByText( 'source_not_wordpress label' ) ).toBeVisible();
		const change = screen.getByRole( 'link', { name: 'Change the address or platform' } );
		const url = new URL( change.getAttribute( 'href' ) ?? '' );
		expect( url.pathname ).toBe( '/setup/site-migration/site-migration-identify' );
		expect( url.searchParams.get( 'from' ) ).toBe( 'https://www.example.com' );
		// Changing it comes first, ahead of trying the same address again.
		expect(
			change.compareDocumentPosition( screen.getByRole( 'button', { name: 'Try again' } ) )
		).toBe( Node.DOCUMENT_POSITION_FOLLOWING );

		// If it's the right address after all, the plugin still gets set up there.
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );
		await userEvent.click( screen.getByRole( 'button', { name: 'Back to setup' } ) );

		expect(
			await screen.findByRole( 'heading', { name: 'Install our plugin to start the migration' } )
		).toBeVisible();
		expect( screen.getByText( lastAttempt( 'source_not_wordpress' ) ) ).toBeVisible();
	} );

	test.each( [
		[ 'source_not_wordpress', {}, 'Change the address or platform', 'Try again' ],
		[
			'source_not_wordpress',
			{ platform: 'parked' },
			'Change the address',
			'The site is live now, try again',
		],
		[ 'source_unreachable', {}, 'Change the address', 'The site is online now, try again' ],
	] )(
		'names the way back and what was fixed after %s %j',
		async ( code, data, changeLabel, runLabel ) => {
			mockApi().get( statusPath ).query( true ).reply( 200, wrongAddress( code, data ) );
			mockApi().get( configurePath ).query( true ).reply( 200, configuration );

			render( <WordPressMigration site={ site } />, { queryClient } );

			expect( await screen.findByRole( 'link', { name: changeLabel } ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: runLabel } ) ).toBeVisible();
		}
	);

	test( 'lays out an unreachable plugin as installing it, or checking what’s in the way', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply(
				200,
				unreachable( {
					findings: [
						{
							...finding( 'source_plugin_unreachable', 'failure' ),
							suggested_action: 'connect_source',
							data: { address: 'www.example.com' },
						},
					],
				} )
			);
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( /plugin on/ ) ).toHaveTextContent(
			'Install and activate the latest version of the Migrate to WordPress.com plugin on www.example.com.'
		);
		expect( screen.getByText( /If the plugin is active and up to date/ ) ).toBeVisible();
		expect( screen.queryByText( 'source_plugin_unreachable message' ) ).not.toBeInTheDocument();
	} );

	test( 'reads the site again once our team has the migration, and only then', async () => {
		const refetchQueries = vi.spyOn( queryClient, 'refetchQueries' );
		mockApi().get( statusPath ).query( true ).reply( 200, unreachable() );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		const { unmount } = render( <WordPressMigration site={ site } />, { queryClient } );
		await screen.findByText( lastAttempt( 'source_plugin_unreachable' ) );
		expect( refetchQueries ).not.toHaveBeenCalled();
		unmount();
		queryClient.clear();

		mockApi()
			.get( statusPath )
			.query( true )
			.reply( 200, unreachable( { handed_off: true } ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );
		render( <WordPressMigration site={ site } />, { queryClient } );

		await waitFor( () =>
			expect( refetchQueries ).toHaveBeenCalledWith( expect.objectContaining( { type: 'active' } ) )
		);
		refetchQueries.mockRestore();
	} );

	test( 'starts over from an unreachable plugin without checking once the source is connected', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply(
				200,
				unreachable( {
					findings: [
						{
							...finding( 'source_plugin_unreachable', 'failure' ),
							suggested_action: 'connect_source',
						},
						finding( 'source_redirect_invalid', 'failure' ),
					],
				} )
			);
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( lastAttempt( 'source_plugin_unreachable' ) ) ).toBeVisible();

		// The source is connected, so starting over doesn't need checking first.
		const configure = mockApi().post( configurePath ).reply( 200, configuration );
		mockApi().post( runPath ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Start the migration' } ) ).toBeEnabled()
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Start the migration' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( configure.isDone() ).toBe( true );
	} );

	test( 'continues a paused migration by accepting its warnings', async () => {
		const paused = migration( 'paused', {
			phase: 'preflight',
			findings: [
				finding( 'destination_site_not_new', 'warning' ),
				finding( 'source_woocommerce_active', 'warning' ),
			],
		} );
		mockApi().get( statusPath ).query( true ).reply( 200, paused );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( 'destination_site_not_new label' ) ).toBeVisible();
		expect( screen.getByText( 'source_woocommerce_active label' ) ).toBeVisible();
		// Warnings mean the migration read the source, so there's no need to set it up again.
		expect( screen.queryByRole( 'button', { name: 'Back to setup' } ) ).not.toBeInTheDocument();

		mockApi()
			.post( runPath, {
				accept_findings: [ 'destination_site_not_new', 'source_woocommerce_active' ],
			} )
			.reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
	} );

	test( 'sends a migration stopped for a missing plan to choose one, then try again', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply(
				200,
				migration( 'failed', {
					phase: 'prepare-destination',
					findings: [
						{ ...finding( 'destination_needs_plan', 'failure' ), suggested_action: 'upgrade_plan' },
					],
				} )
			);
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( 'destination_needs_plan label' ) ).toBeVisible();

		const choosePlan = new URL(
			screen.getByRole( 'link', { name: 'Choose a plan' } ).getAttribute( 'href' ) ?? ''
		);
		expect( choosePlan.pathname ).toBe( '/setup/plan-upgrade/' );
		expect( choosePlan.searchParams.get( 'siteSlug' ) ).toBe( 'example.wordpress.com' );
		expect( choosePlan.searchParams.get( 'redirect_to' ) ).toBeTruthy();

		// Coming back with a plan, the stored finding is still there, so trying again has to stay on offer.
		expect(
			screen.getByRole( 'button', { name: 'I’ve purchased a plan, continue' } )
		).toBeEnabled();
	} );

	test( 'takes a stopped migration back to setup, and leaves once it starts again', async () => {
		const stopped = migration( 'failed', {
			phase: 'preflight',
			findings: [ finding( 'migration_failed', 'failure' ) ],
		} );
		mockApi().get( statusPath ).query( true ).reply( 200, stopped );
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Your migration stopped' } )
		).toBeVisible();
		expect( screen.getByText( 'migration_failed label' ) ).toBeVisible();
		await waitFor( () =>
			expect(
				queryClient.getQueryData( siteWordPressMigrationConfigurationQuery( site.ID ).queryKey )
			).toBeDefined()
		);

		// The source was disconnected while the run was going, so going back reads it again.
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );
		// The finding says what went wrong, so the card doesn't say it again.
		expect( screen.queryByText( /couldn’t finish/ ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Back to setup' } ) );

		expect(
			await screen.findByRole( 'heading', { name: 'Install our plugin to start the migration' } )
		).toBeVisible();
		expect( screen.getByText( lastAttempt( 'migration_failed' ) ) ).toBeVisible();
		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: /Having trouble/ } ) ).toBeEnabled()
		);
		await userEvent.click( screen.getByRole( 'button', { name: /Having trouble/ } ) );
		expect( screen.getByRole( 'textbox', { name: 'Migration key' } ) ).toHaveValue( 'public-key' );

		mockApi().post( configurePath ).reply( 200, configuration );
		mockApi().post( runPath, {} ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'The plugin is connected, start the migration' } )
		);

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();

		// When that run stops too, it shows what stopped it instead of going back to setup.
		act( () => {
			queryClient.setQueryData( siteWordPressMigrationStatusQuery( site.ID ).queryKey, stopped );
		} );

		expect(
			await screen.findByRole( 'heading', { name: 'Your migration stopped' } )
		).toBeVisible();
	} );

	test( 'keeps what stopped the run on screen when going back to a connected source', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply(
				200,
				migration( 'failed', {
					phase: 'migration',
					findings: [ finding( 'generic_failure', 'failure' ) ],
				} )
			);
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() ).persist();

		render( <WordPressMigration site={ site } />, { queryClient } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Back to setup' } ) );

		expect(
			await screen.findByRole( 'heading', { name: 'Ready to migrate example.com' } )
		).toBeVisible();
		expect( screen.getByText( lastAttempt( 'generic_failure' ) ) ).toBeVisible();
		expect( screen.queryByText( 'Plugin installed and connected' ) ).not.toBeInTheDocument();
		expect( screen.getByText( /appears to have the plugin installed/ ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: /Having trouble/ } ) ).toBeVisible();
	} );

	test( 'offers a plan upgrade ahead of continuing past a storage warning', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply(
				200,
				migration( 'paused', {
					phase: 'preflight',
					findings: [
						{
							...finding( 'destination_storage_insufficient', 'warning' ),
							suggested_action: 'upgrade_plan',
						},
					],
				} )
			);
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		const upgrade = await screen.findByRole( 'link', { name: 'Upgrade your plan' } );
		const continueButton = screen.getByRole( 'button', { name: 'Continue' } );
		expect( upgrade.compareDocumentPosition( continueButton ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
		expect( screen.queryByRole( 'link', { name: 'Choose a plan' } ) ).not.toBeInTheDocument();
		// Only a suggestion, so continuing stays the main action.
		expect( upgrade ).toHaveClass( 'is-secondary' );
		expect( continueButton ).toHaveClass( 'is-primary' );
	} );

	test( 'offers to try again when a finding has to be fixed first', async () => {
		const failed = migration( 'failed', {
			phase: 'preflight',
			findings: [
				finding( 'source_woocommerce_active', 'warning' ),
				finding( 'source_redirect_invalid', 'failure' ),
			],
		} );
		mockApi().get( statusPath ).query( true ).reply( 200, failed );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( 'source_redirect_invalid label' ) ).toBeVisible();
		expect( screen.getByText( 'source_woocommerce_active label' ) ).toBeVisible();

		const run = mockApi()
			.post( runPath, {
				accept_findings: [ 'source_woocommerce_active', 'source_redirect_invalid' ],
			} )
			.reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		await waitFor( () => expect( run.isDone() ).toBe( true ) );
	} );

	test( 'sends a refused connection to adding the key by hand, then runs again without configuring', async () => {
		const failed = migration( 'failed', {
			phase: 'preflight',
			findings: [
				{ ...finding( 'source_connection_failed', 'failure' ), suggested_action: 'connect_source' },
			],
		} );
		mockApi().get( statusPath ).query( true ).reply( 200, failed );
		mockApi().get( configurePath ).query( true ).reply( 200, connectedConfiguration() );

		render( <WordPressMigration site={ site } />, { queryClient } );

		// Even when the source reads as connected: that can be another account's connection.
		expect( await screen.findByRole( 'heading', { name: 'Add the migration key' } ) ).toBeVisible();
		expect( screen.getByText( lastAttempt( 'source_connection_failed' ) ) ).toBeVisible();
		expect( screen.getByRole( 'textbox', { name: 'Migration key' } ) ).toHaveValue( 'public-key' );
		expect( screen.getByRole( 'link', { name: /Open the migration key page/ } ) ).toHaveAttribute(
			'href',
			configuration.available_source_connections[ 0 ].manual_url
		);
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
		// Our team can take it from here instead.
		expect(
			screen.getByRole( 'link', { name: /Have our team handle this migration/ } )
		).toHaveAttribute( 'href', '/sites/example.wordpress.com/migration-overview/assisted' );

		// Configuring again would forget what was accepted, like an unverified certificate, so it only runs.
		const configure = mockApi().post( configurePath ).reply( 200, configuration );
		const run = mockApi().post( runPath, {} ).reply( 202, running );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click(
			screen.getByRole( 'button', { name: 'The key is added, start the migration' } )
		);

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( run.isDone() ).toBe( true );
		expect( configure.isDone() ).toBe( false );
	} );

	test( 'checks before starting a migration that can’t reach its source', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'not_started' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		await waitFor( () =>
			expect(
				screen.getByRole( 'button', { name: 'The plugin is connected, start the migration' } )
			).toBeEnabled()
		);
		await userEvent.click(
			screen.getByRole( 'button', { name: 'The plugin is connected, start the migration' } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Go back' } ) );

		// Nothing was started: going back leaves the connect step as it was.
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'heading', { name: 'Install our plugin to start the migration' } )
		).toBeVisible();
	} );

	test( 'leaves out the email promise when no one will be notified', async () => {
		mockApi()
			.get( statusPath )
			.query( true )
			.reply( 200, { ...running, notification_emails: [] } )
			.persist();
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect(
			screen.getByText(
				'You can leave this page. The migration will continue running in the background.'
			)
		).toBeVisible();
		expect( screen.queryByText( /We will email you/ ) ).not.toBeInTheDocument();
	} );

	test( 'catches up with the migration when a run is refused', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'paused' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		mockApi()
			.post( runPath )
			.reply( 409, { code: 'site_migration_already_in_progress', message: 'Refused' } );
		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();

		await userEvent.click( await screen.findByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
	} );

	test( 'says so when the migration can’t be loaded, and loads it on another try', async () => {
		mockApi().get( statusPath ).query( true ).reply( 404, { code: 'rest_no_route' } );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect( await screen.findByText( /We couldn’t load your migration/ ) ).toBeVisible();

		mockApi().get( statusPath ).query( true ).reply( 200, running ).persist();
		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Migrating example.com' } ) ).toBeVisible();
		expect( screen.queryByText( /We couldn’t load your migration/ ) ).not.toBeInTheDocument();
	} );

	test.each( [ 'completed', 'cancelled' ] )(
		'waits for the dashboard to unlock after a %s migration',
		async ( status ) => {
			vi.useFakeTimers( {
				shouldAdvanceTime: true,
				toNotFake: [ 'nextTick', 'setImmediate', 'queueMicrotask' ],
			} );
			mockApi().get( statusPath ).query( true ).reply( 200, migration( status ) ).persist();
			mockApi().get( configurePath ).query( true ).reply( 200, configuration );
			await queryClient.ensureQueryData( siteWordPressMigrationStatusQuery( site.ID ) );

			const { router } = render( <WordPressMigration site={ site } />, { queryClient } );
			const isCompleted = status === 'completed';
			expect(
				screen.queryAllByRole( 'heading' ).map( ( heading ) => heading.textContent )
			).toEqual( isCompleted ? [ 'Your site has been migrated' ] : [] );
			expect( screen.queryByRole( 'button', { name: 'Reload' } ) ).not.toBeInTheDocument();

			act( () => vi.advanceTimersByTime( 30000 ) );
			await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );

			expect( screen.queryAllByRole( 'button' ).map( ( button ) => button.textContent ) ).toEqual(
				isCompleted ? [ 'Reload', 'Contact us' ] : []
			);
			expect( !! screen.queryByText( 'Loading your site is taking longer than it should.' ) ).toBe(
				isCompleted
			);
			expect( router.state.location.pathname ).toBe( '/' );
		}
	);

	test.each( [ 'completed', 'cancelled' ] )(
		'hands over to the site once a %s migration has unlocked it',
		async ( status ) => {
			const unlockedSite = {
				...site,
				site_migration:
					status === 'completed'
						? { type: 'wordpress', status_v2: 'completed' }
						: { migration_status: 'migration-cancelled-diy' },
			} as unknown as Site;
			mockApi().get( statusPath ).query( true ).reply( 200, migration( status ) );
			mockApi().get( configurePath ).query( true ).reply( 200, configuration );

			const { router } = render( <WordPressMigration site={ unlockedSite } />, { queryClient } );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/sites/example.wordpress.com' )
			);
			expect( router.state.location.search ).toEqual(
				status === 'completed' ? { migration: 'completed' } : { flash: 'migration-cancelled' }
			);
		}
	);

	test( 'still says a migration is underway for a status it doesn’t know', async () => {
		mockApi().get( statusPath ).query( true ).reply( 200, migration( 'assisted' ) );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'Your site is being migrated' } )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Contact us' } ) ).toBeVisible();
	} );

	test( 'tells people who can’t manage the migration that one is underway', async () => {
		mockApi().get( statusPath ).query( true ).reply( 403, { code: 'rest_forbidden' } );
		mockApi().get( configurePath ).query( true ).reply( 200, configuration );

		render( <WordPressMigration site={ site } />, { queryClient } );

		expect(
			await screen.findByRole( 'heading', { name: 'A migration to this site is underway' } )
		).toBeVisible();
		expect( screen.queryByText( /We couldn’t load your migration/ ) ).not.toBeInTheDocument();
	} );
} );
