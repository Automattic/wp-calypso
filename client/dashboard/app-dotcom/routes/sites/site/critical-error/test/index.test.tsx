/**
 * @vitest-environment jsdom
 */

import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteCriticalErrorScreen from '..';
import { SUCCESSFUL_BACKUP_ACTIVITIES } from '../../../../../../sites/backups/utils';
import { render } from '../../../../../../test-utils';
import { formatDate } from '../../../../../../utils/datetime';
import type { JetpackRecoverySessionError, Site } from '@automattic/api-core';

const siteSlug = 'broken.wpcomstaging.com';

function createSite( overrides: Partial< Site > = {} ) {
	return {
		ID: 1,
		slug: siteSlug,
		jetpack: true,
		is_wpcom_atomic: true,
		capabilities: { manage_options: true },
		plan: {
			features: {
				active: [ DotcomFeatures.ATOMIC, HostingFeatures.SFTP, HostingFeatures.BACKUPS_SELF_SERVE ],
			},
		},
		options: {
			jetpack_recovery_mode_status: {
				recovery_mode_email_last_sent: Math.floor( Date.now() / 1000 ),
			},
		},
		__inaccessible_jetpack_error: new Error( 'The site is unreachable.' ),
		...overrides,
	} as Site;
}

const createQueryClient = () =>
	new QueryClient( { defaultOptions: { queries: { retry: false, staleTime: Infinity } } } );

function renderCriticalError( site: Site, queryClient = createQueryClient() ) {
	queryClient.setQueryData( siteBySlugQuery( siteSlug ).queryKey, site );

	return render( <SiteCriticalErrorScreen siteSlug={ siteSlug } />, { queryClient } );
}

const API_BASE = 'https://public-api.wordpress.com';
const HOUR = 60 * 60;
const errorTime = Math.floor( Date.now() / 1000 ) - 2 * HOUR;

function createSiteWithErrors( errors: Partial< JetpackRecoverySessionError >[] ) {
	return createSite( {
		options: {
			jetpack_recovery_mode_status: {
				recovery_mode_email_last_sent: errorTime,
				recovery_session_errors: errors.map( ( error ) => ( {
					kind: 'plugin',
					slug: 'broken-plugin',
					version: '2.0',
					errno: 1,
					message: 'Uncaught Error',
					file: 'broken.php',
					line: 12,
					...error,
				} ) ),
			},
		},
	} as Partial< Site > );
}

// A full backup finishes at its rewind ID and started a bit earlier.
const startOf = ( finish: number ) => Math.floor( finish ) - 30;

const backup = ( time: number, isRewindable = true, period = startOf( time ) ) => ( {
	name: 'rewind__backup_complete_full',
	rewind_id: String( time ),
	is_rewindable: isRewindable,
	content: { text: '' },
	object: { type: 'Backup', backup_period: period as unknown },
} );

const event = ( time: number, name = 'post__published' ) => ( {
	...backup( time ),
	name,
	object: undefined,
} );

// Like the API, includes the limit and ignores fractions of a second.
const mockBackups = ( backups: ReturnType< typeof backup | typeof event >[] ) =>
	nock( API_BASE )
		.get( '/wpcom/v2/sites/1/activity/rewindable' )
		.query( true )
		.reply( 200, ( request: Request ) => {
			const params = new URL( request.url ).searchParams;
			const after = Math.floor( Date.parse( params.get( 'after' ) ?? '' ) / 1000 );
			const orderedItems = backups
				.filter( ( { rewind_id } ) => Math.floor( Number( rewind_id ) ) >= after )
				.slice( 0, Number( params.get( 'number' ) ) );
			return { current: { orderedItems } };
		} );

const mockPlugins = ( time: number, response: object ) =>
	nock( API_BASE )
		.post( '/wpcom/v2/sites/1/rewind/backup/ls', { backup_id: time, path: '/wp-content/plugins/' } )
		.reply( 200, response );

const pluginList = ( versions: Record< string, string | undefined > ) => ( {
	ok: true,
	contents: Object.fromEntries(
		Object.entries( versions ).map( ( [ name, version ] ) => [
			name,
			{ type: 'plugin', extension_version: version, extension_symlink: null },
		] )
	),
} );

// The version of the broken plugin in each backup, by the time the backup finished. The page asks
// for one from before the error by its start.
const mockVersions = ( versions: [ number, string ][] ) =>
	versions.forEach( ( [ time, version ] ) =>
		mockPlugins(
			time < errorTime ? startOf( time ) : time,
			pluginList( { 'broken-plugin': version } )
		)
	);

const getStatuses = ( queryClient: QueryClient, key: string ) =>
	queryClient
		.getQueryCache()
		.findAll( { queryKey: [ 'site', 1, key ] } )
		.map( ( query ) => query.state.status );

const getRestoreLink = () => screen.findByRole( 'link', { name: 'Restore from a backup' } );
const restoreUrl = ( finish: number ) =>
	`/sites/${ siteSlug }/backups/${ startOf( finish ) }/restore`;

describe( '<SiteCriticalErrorScreen>', () => {
	test( 'links to the SFTP/SSH settings when the plan includes SFTP', async () => {
		const user = userEvent.setup();
		const { recordTracksEvent } = renderCriticalError( createSite() );

		const link = await screen.findByRole( 'link', { name: 'Connect over SFTP/SSH' } );
		expect( link ).toHaveAttribute( 'href', `/sites/${ siteSlug }/settings/sftp-ssh` );

		await user.click( link );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_critical_error_sftp_click',
			{ has_sftp_feature: true }
		);
	} );

	test( 'links to the SFTP/SSH settings when the plan does not include SFTP', async () => {
		const user = userEvent.setup();
		const { recordTracksEvent } = renderCriticalError(
			createSite( {
				plan: { features: { active: [ DotcomFeatures.ATOMIC ] } },
			} as Partial< Site > )
		);

		const link = await screen.findByRole( 'link', { name: 'Connect over SFTP/SSH' } );
		expect( link ).toHaveAttribute( 'href', `/sites/${ siteSlug }/settings/sftp-ssh` );

		await user.click( link );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_critical_error_sftp_click',
			{ has_sftp_feature: false }
		);
	} );

	test( 'does not link to the SFTP/SSH settings for users who cannot manage the site', async () => {
		renderCriticalError(
			createSite( { capabilities: { manage_options: false } } as Partial< Site > )
		);

		expect( await screen.findByText( 'Get your site back online' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Connect over SFTP/SSH' } )
		).not.toBeInTheDocument();
	} );

	test( 'links to Backups when the site supports backups', async () => {
		renderCriticalError( createSite() );

		expect( await screen.findByRole( 'link', { name: 'Restore from a backup' } ) ).toHaveAttribute(
			'href',
			`/sites/${ siteSlug }/backups`
		);
	} );

	test( 'does not link to Backups when the plan does not include backups', async () => {
		renderCriticalError(
			createSite( {
				plan: { features: { active: [ DotcomFeatures.ATOMIC ] } },
			} as Partial< Site > )
		);

		expect( await screen.findByText( 'Get your site back online' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Restore from a backup' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows the error summary and keeps the stack trace behind Error details', async () => {
		const user = userEvent.setup();
		renderCriticalError(
			createSite( {
				options: {
					jetpack_recovery_mode_status: {
						recovery_mode_email_last_sent: Math.floor( Date.now() / 1000 ),
						recovery_session_errors: [
							{
								kind: 'plugin',
								slug: 'broken-plugin',
								errno: 1,
								message:
									'Uncaught Error: Call to undefined function foo()\nStack trace:\n#0 {main}',
								file: '/wp-content/plugins/broken-plugin/broken.php',
								line: 12,
							},
						],
					},
				},
			} as Partial< Site > )
		);

		expect( await screen.findByText( 'Suspected plugin: broken-plugin' ) ).toBeVisible();
		expect(
			screen.getByText( 'broken-plugin', { selector: 'strong' } ).parentElement
		).toHaveTextContent( 'A critical error in the broken-plugin plugin is stopping your site' );
		expect(
			await screen.findByText( 'Uncaught Error: Call to undefined function foo()' )
		).toBeVisible();
		expect( screen.queryByText( /#0 \{main\}/ ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'Error details' } ) );

		expect( screen.getByText( /#0 \{main\}/ ) ).toBeVisible();
	} );

	test( 'names the theme and offers to switch it when a theme caused the error', async () => {
		renderCriticalError(
			createSite( {
				options: {
					jetpack_recovery_mode_status: {
						recovery_mode_email_last_sent: Math.floor( Date.now() / 1000 ),
						recovery_session_errors: [
							{
								kind: 'theme',
								slug: 'broken-theme',
								errno: 1,
								message: 'Uncaught Error: Call to undefined function foo()',
								file: 'functions.php',
								line: 3,
							},
						],
					},
				},
			} as Partial< Site > )
		);

		expect( await screen.findByText( 'Suspected theme: broken-theme' ) ).toBeVisible();
		expect( screen.getByText( 'Switch the theme' ) ).toBeVisible();
		expect( screen.queryByText( 'Deactivate the plugin' ) ).not.toBeInTheDocument();
	} );

	describe( 'suggested backup', () => {
		const backupsUrl = `/sites/${ siteSlug }/backups`;

		const findSuggestedUrl = async () => {
			await screen.findByText( /^This backup has a different version of the plugin: / );
			return ( await getRestoreLink() ).getAttribute( 'href' );
		};

		const getUrlAfterLoading = async ( queryClient: QueryClient, key: string ) => {
			await waitFor( () => expect( getStatuses( queryClient, key ) ).toContain( 'success' ) );
			await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );
			return ( await getRestoreLink() ).getAttribute( 'href' );
		};

		test( 'is the newest one with another version, without an update in the log', async () => {
			const activity = nock( API_BASE )
				.get( '/wpcom/v2/sites/1/activity' )
				.query( true )
				.reply( 200, { current: { orderedItems: [] } } );
			mockBackups( [
				backup( errorTime + 60, false ),
				backup( errorTime - 60, false ),
				backup( errorTime - 120 ),
				backup( errorTime - 180 ),
			] );
			mockVersions( [
				[ errorTime - 120, '1.0' ],
				[ errorTime - 180, '1.0' ],
			] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 120 ) );
			expect( activity.isDone() ).toBe( false );
		} );

		test( 'is an older one when newer ones have the broken version', async () => {
			// The list can repeat a backup.
			mockBackups( [ 60, 60, 120, 180 ].map( ( age ) => backup( errorTime - age ) ) );
			mockVersions( [
				[ errorTime - 60, '2.0' ],
				[ errorTime - 120, '2.0' ],
				[ errorTime - 180, '1.0' ],
			] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 180 ) );
		} );

		test( 'is not offered when the three newest ones have the broken version', async () => {
			mockBackups( [ 60, 120, 180, 240 ].map( ( age ) => backup( errorTime - age ) ) );
			mockVersions( [
				[ errorTime - 60, '2.0' ],
				[ errorTime - 120, '2.0' ],
				[ errorTime - 180, '2.0' ],
				[ errorTime - 240, '1.0' ],
			] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		// The restore point of an event lists the plugins of the last full backup, but restores later
		// plugin updates too.
		test( 'is a full backup and not a newer event from after the update', async () => {
			mockBackups( [
				event( errorTime - 60 ),
				event( errorTime - 120, 'plugin__updated' ),
				backup( errorTime - 180 ),
			] );
			mockVersions( [
				[ errorTime - 60, '1.0' ],
				[ errorTime - 120, '1.0' ],
				[ errorTime - 180, '1.0' ],
			] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 180 ) );
		} );

		// The plugin list is from the start of a backup, but restoring its finish time also brings back
		// updates from while it ran.
		test( 'is restored to its start when the plugin was updated while it ran', async () => {
			const finish = errorTime - 600.25;
			const start = errorTime - 1800;
			mockBackups( [
				backup( finish, true, start ),
				event( errorTime - 1200.5, 'plugin__updated' ),
			] );
			const finishRequest = mockPlugins( finish, pluginList( { 'broken-plugin': '1.0' } ) );
			mockPlugins( start, pluginList( { 'broken-plugin': '1.0' } ) );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( `/sites/${ siteSlug }/backups/${ start }/restore` );
			expect( finishRequest.isDone() ).toBe( false );
			const date = formatDate( new Date( start * 1000 ), 'en', {
				dateStyle: 'medium',
				timeStyle: 'short',
				timeZone: 'UTC',
				timeZoneName: 'short',
			} ).replace( /\s+/g, ' ' );
			expect(
				screen.getByText( ( text ) => text.includes( `version of the plugin: ${ date }.` ) )
			).toBeVisible();
		} );

		test.each( SUCCESSFUL_BACKUP_ACTIVITIES )( 'can be a %s entry', async ( name ) => {
			mockBackups( [ { ...backup( errorTime - 60 ), name } ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test.each( [
			[ 'has no start', undefined ],
			[ 'has false as its start', false ],
			[ 'has a start that is not a number', 'unknown' ],
			[ 'has a start with a fraction', errorTime - 90.5 ],
			[ 'has a blank start', '' ],
			[ 'has a start in milliseconds', ( errorTime - 90 ) * 1000 ],
			[ 'has a start in hours', Math.floor( ( errorTime - 90 ) / HOUR ) ],
			[ 'started more than a day before the error', errorTime - 24 * HOUR - 1 ],
			[ 'started after it finished', errorTime - 59 ],
		] )( 'is not an older one when the newest one %s', async ( _, period ) => {
			const newest = backup( errorTime - 60 );
			mockBackups( [
				{ ...newest, object: { ...newest.object, backup_period: period } },
				backup( errorTime - 120 ),
			] );
			const requests = [ period, errorTime - 60, startOf( errorTime - 120 ) ].map( ( time ) =>
				mockPlugins( Number( time ), pluginList( { 'broken-plugin': '1.0' } ) )
			);
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup-activity-log' ) ).toBe( backupsUrl );
			expect( requests.some( ( request ) => request.isDone() ) ).toBe( false );
		} );

		test( 'can be newer than one without a start', async () => {
			const older = backup( errorTime - 120 );
			mockBackups( [
				backup( errorTime - 60 ),
				{ ...older, object: { ...older.object, backup_period: false } },
			] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test( 'is not an older one when a newer one without a start follows a broken one', async () => {
			const middle = backup( errorTime - 120 );
			mockBackups( [
				backup( errorTime - 60 ),
				{ ...middle, object: { ...middle.object, backup_period: false } },
				backup( errorTime - 180 ),
			] );
			mockVersions( [ [ errorTime - 60, '2.0' ] ] );
			const older = mockPlugins(
				startOf( errorTime - 180 ),
				pluginList( { 'broken-plugin': '1.0' } )
			);
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
			expect( older.isDone() ).toBe( false );
		} );

		// A restore gives a symlinked plugin the latest version, whatever the backup lists.
		test.each( [
			[ 'the newest one from before the error', -60, '1.0' ],
			[ 'a newer one with the broken version', -60, '2.0' ],
			[ 'a backup from after the error', 60, '2.0' ],
		] )( 'is not offered when the plugin is a symlink in %s', async ( _, age, version ) => {
			const time = errorTime + age;
			mockBackups( [ backup( time ), backup( errorTime - 120 ) ] );
			mockPlugins( time < errorTime ? startOf( time ) : time, {
				ok: true,
				contents: {
					'broken-plugin': {
						type: 'plugin',
						extension_version: version,
						extension_symlink: '/wordpress/plugins/broken-plugin/latest',
					},
				},
			} );
			mockVersions( [ [ errorTime - 120, '1.0' ] ] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test.each( [
			[ 'omitted', {} ],
			[ 'empty', { extension_symlink: '' } ],
		] )( 'can be one with an %s symlink, next to a symlinked plugin', async ( _, symlink ) => {
			mockBackups( [ backup( errorTime - 60 ) ] );
			mockPlugins( startOf( errorTime - 60 ), {
				ok: true,
				contents: {
					'broken-plugin': { type: 'plugin', extension_version: '1.0', ...symlink },
					'other-plugin': {
						type: 'plugin',
						extension_version: '1.0',
						extension_symlink: '/wordpress/plugins/other-plugin/latest',
					},
				},
			} );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test( 'can be newer than one where the plugin is a symlink', async () => {
			mockBackups( [ backup( errorTime - 60 ), backup( errorTime - 120 ) ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			const older = mockPlugins( startOf( errorTime - 120 ), {
				ok: true,
				contents: {
					'broken-plugin': {
						type: 'plugin',
						extension_version: '0.9',
						extension_symlink: '/wordpress/plugins/broken-plugin/latest',
					},
				},
			} );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe(
				restoreUrl( errorTime - 60 )
			);
			expect( older.isDone() ).toBe( true );
		} );

		test( 'counts backups with the same start once', async () => {
			const start = errorTime - 100;
			mockBackups( [
				...[ 20, 30, 40 ].map( ( age ) => backup( errorTime - age, true, start ) ),
				backup( errorTime - 200 ),
			] );
			mockPlugins( start, pluginList( { 'broken-plugin': '2.0' } ) );
			mockVersions( [ [ errorTime - 200, '1.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 200 ) );
		} );

		test( 'is not one that started before the error and finished after it', async () => {
			mockBackups( [ backup( errorTime + 10 ), backup( errorTime - 60 ) ] );
			mockVersions( [
				[ errorTime + 10, '1.0' ],
				[ errorTime - 60, '1.0' ],
			] );
			mockPlugins( startOf( errorTime + 10 ), pluginList( { 'broken-plugin': '1.0' } ) );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test( 'is the third full backup, not counting events', async () => {
			mockBackups( [
				event( errorTime - 10 ),
				backup( errorTime - 20 ),
				event( errorTime - 30 ),
				backup( errorTime - 40 ),
				event( errorTime - 50 ),
				backup( errorTime - 60 ),
			] );
			mockVersions( [
				[ errorTime - 20, '2.0' ],
				[ errorTime - 40, '2.0' ],
				[ errorTime - 60, '1.0' ],
			] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test( 'is not offered without a full backup in the day before the error', async () => {
			mockBackups( [ event( errorTime - 60 ), backup( errorTime - 25 * HOUR ) ] );
			mockVersions( [
				[ errorTime - 60, '1.0' ],
				[ errorTime - 25 * HOUR, '1.0' ],
			] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup-activity-log' ) ).toBe( backupsUrl );
		} );

		test( 'is not offered when an event from after the error has another version', async () => {
			mockBackups( [ event( errorTime + 60 ), backup( errorTime - 60 ) ] );
			mockVersions( [
				[ errorTime + 60, '1.0' ],
				[ errorTime - 60, '1.0' ],
			] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test( 'can have a newer version, after a downgrade', async () => {
			mockBackups( [ backup( errorTime - 60 ) ] );
			mockVersions( [ [ errorTime - 60, '3.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		// WordPress keeps the time of an error for a day, so a new error can have an older time.
		test.each( [
			[ 'has another version', [ [ 22, '2.0' ] ] ],
			[
				'has another version and a newer one the broken version',
				[
					[ 24, '3.0' ],
					[ 22, '2.0' ],
				],
			],
			[
				'has another version and an older one the broken version',
				[
					[ 22, '2.0' ],
					[ 1, '3.0' ],
				],
			],
		] as [ string, [ number, string ][] ][] )(
			'is not offered when a backup from after the recorded error %s',
			async ( _, laterVersions ) => {
				const versions = [ ...laterVersions, [ -18, '1.0' ] ].map(
					( [ hours, version ] ) =>
						[ errorTime + Number( hours ) * HOUR, version ] as [ number, string ]
				);
				mockBackups( versions.map( ( [ time ] ) => backup( time ) ) );
				mockVersions( versions );
				const { queryClient } = renderCriticalError(
					createSiteWithErrors( [ { version: '3.0' } ] )
				);

				expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
			}
		);

		test( 'is offered when the backups from after the error have the broken version', async () => {
			const later = [ 180, 120, 60 ].map( ( seconds ) => errorTime + seconds );
			const earlier = [ 60, 120, 180, 240 ].map( ( age ) => errorTime - age );
			mockBackups( [ ...later, ...earlier ].map( ( time ) => backup( time ) ) );
			mockVersions( [
				...later.map( ( time ): [ number, string ] => [ time, '2.0' ] ),
				...earlier.map( ( time ): [ number, string ] => [ time, '1.0' ] ),
			] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
			// Three from before the error and three from after it.
			expect( getStatuses( queryClient, 'backup' ) ).toHaveLength( 6 );
		} );

		test( 'is not offered when a backup at the time of the error has another version', async () => {
			mockBackups( [ backup( errorTime ), backup( errorTime - 60 ) ] );
			mockVersions( [
				[ errorTime, '1.0' ],
				[ errorTime - 60, '1.0' ],
			] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test( 'is not looked up when there are too many backups from after the error', async () => {
			mockBackups( [ 240, 180, 120, 60, -60 ].map( ( age ) => backup( errorTime + age ) ) );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup-activity-log' ) ).toBe( backupsUrl );
			expect( getStatuses( queryClient, 'backup' ) ).toEqual( [] );
		} );

		test.each( [
			[ 'cannot be read', [] ],
			[ 'does not say the version', pluginList( { 'broken-plugin': undefined } ) ],
		] )( 'is not offered when a backup from after the error %s', async ( _, response ) => {
			mockBackups( [ backup( errorTime + 60 ), backup( errorTime - 60 ) ] );
			mockPlugins( errorTime + 60, response );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test( 'is not offered while a backup from after the error loads', async () => {
			mockBackups( [ backup( errorTime + 60 ), backup( errorTime - 60 ) ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			let reply = () => {};
			const replied = new Promise< void >( ( resolve ) => ( reply = resolve ) );
			nock( API_BASE )
				.post( '/wpcom/v2/sites/1/rewind/backup/ls', ( body ) => body.backup_id === errorTime + 60 )
				.reply( 200, async () => {
					await replied;
					return pluginList( { 'broken-plugin': '2.0' } );
				} );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			await waitFor( () =>
				expect( getStatuses( queryClient, 'backup' ).sort() ).toEqual( [ 'pending', 'success' ] )
			);
			expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl );

			reply();
			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test( 'can be one that started when it finished', async () => {
			const time = errorTime - 60;
			mockBackups( [ backup( time, true, time ) ] );
			mockPlugins( time, pluginList( { 'broken-plugin': '1.0' } ) );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( `/sites/${ siteSlug }/backups/${ time }/restore` );
		} );

		test.each( [
			[ 'started exactly a day before the error', errorTime - 24 * HOUR + 30 ],
			[ 'finished a fraction of a second before the error', errorTime - 0.25 ],
		] )( 'can be one that %s', async ( _, time ) => {
			mockBackups( [ backup( time ) ] );
			mockVersions( [ [ time, '1.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( time ) );
		} );

		test.each( [
			[ 'finished at the same moment as the error', errorTime ],
			[ 'finished in the same second, but after the error', errorTime + 0.25 ],
			[ 'started a day and a second before the error', errorTime - 24 * HOUR + 29 ],
			[ 'finished more than a day before the error', errorTime - 24 * HOUR - 0.25 ],
		] )( 'is not one that %s', async ( _, time ) => {
			// The limits must hold even if the API ignores its own.
			nock( API_BASE )
				.get( '/wpcom/v2/sites/1/activity/rewindable' )
				.query( true )
				.reply( 200, { current: { orderedItems: [ backup( time ) ] } } );
			mockVersions( [ [ time, '1.0' ] ] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup-activity-log' ) ).toBe( backupsUrl );
		} );

		test.each( [
			[ 'the list cannot be read', [] ],
			[ 'the list is missing', { ok: true } ],
			[ 'the list does not have the plugin', pluginList( { 'another-plugin': '1.0' } ) ],
			[ 'the list does not say its version', pluginList( { 'broken-plugin': undefined } ) ],
		] )( 'is not an older one when %s for a newer one', async ( _, response ) => {
			mockBackups( [ backup( errorTime - 60 ), backup( errorTime - 120 ) ] );
			mockPlugins( startOf( errorTime - 60 ), response );
			mockVersions( [ [ errorTime - 120, '1.0' ] ] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await getUrlAfterLoading( queryClient, 'backup' ) ).toBe( backupsUrl );
		} );

		test( 'is not an older one while a newer one that could not be read loads again', async () => {
			const backups = [ backup( errorTime - 60 ), backup( errorTime - 120 ) ];
			mockBackups( backups );
			mockPlugins( startOf( errorTime - 60 ), [] );
			mockVersions( [ [ errorTime - 120, '1.0' ] ] );
			const queryClient = createQueryClient();
			const { unmount } = renderCriticalError( createSiteWithErrors( [ {} ] ), queryClient );
			await getUrlAfterLoading( queryClient, 'backup' );
			unmount();

			mockBackups( backups );
			let reply = () => {};
			const replied = new Promise< void >( ( resolve ) => ( reply = resolve ) );
			const scope = nock( API_BASE )
				.post( '/wpcom/v2/sites/1/rewind/backup/ls' )
				.reply( 200, async () => {
					await replied;
					return pluginList( { 'broken-plugin': '1.0' } );
				} );
			renderCriticalError( createSiteWithErrors( [ {} ] ), queryClient );

			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
			expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl );

			reply();
			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
		} );

		test( 'checks the version of hello.php and not of a plugin in a hello folder', async () => {
			const slug = 'hello.php';
			const otherPlugin = 'hello';
			mockBackups( [ backup( errorTime - 60 ), backup( errorTime - 120 ) ] );
			mockPlugins(
				startOf( errorTime - 60 ),
				pluginList( { [ slug ]: '2.0', [ otherPlugin ]: '1.0' } )
			);
			mockPlugins(
				startOf( errorTime - 120 ),
				pluginList( { [ slug ]: '1.0', [ otherPlugin ]: '1.0' } )
			);
			renderCriticalError( createSiteWithErrors( [ { slug } ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 120 ) );
		} );

		test( 'does not wait for older ones when the newest one is safe', async () => {
			mockBackups( [ backup( errorTime - 60 ), backup( errorTime - 120 ) ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			let reply = () => {};
			const replied = new Promise< void >( ( resolve ) => ( reply = resolve ) );
			nock( API_BASE )
				.post(
					'/wpcom/v2/sites/1/rewind/backup/ls',
					( body ) => body.backup_id === startOf( errorTime - 120 )
				)
				.reply( 200, async () => {
					await replied;
					return [];
				} );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
			expect( queryClient.isFetching() ).toBe( 1 );

			reply();
			await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );
		} );

		test( 'is found behind many backups that cannot be restored', async () => {
			mockBackups( [
				...Array.from( { length: 999 }, ( _, i ) => backup( errorTime - 1 - i, false ) ),
				backup( errorTime - 1000 ),
			] );
			mockVersions( [ [ errorTime - 1000, '1.0' ] ] );
			renderCriticalError( createSiteWithErrors( [ {} ] ) );

			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 1000 ) );
		} );

		test.each( [
			[ 'a theme', [ { kind: 'theme' } ] ],
			[ 'several plugins', [ {}, { slug: 'another-plugin' } ] ],
			[ 'a plugin without a version', [ { version: undefined } ] ],
		] )( 'is not looked up for %s', async ( _, errors ) => {
			renderCriticalError( createSiteWithErrors( errors ) );

			expect( await getRestoreLink() ).toHaveAttribute( 'href', `/sites/${ siteSlug }/backups` );
		} );

		test.each( [
			[ 'a theme', [ { kind: 'theme' } ] ],
			[ 'several plugins', [ {}, { slug: 'another-plugin' } ] ],
		] )( 'goes away when the error changes to %s', async ( _, errors ) => {
			mockBackups( [ backup( errorTime - 60 ) ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );
			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );

			act( () => {
				queryClient.setQueryData(
					siteBySlugQuery( siteSlug ).queryKey,
					createSiteWithErrors( errors )
				);
			} );

			await waitFor( async () =>
				expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl )
			);
		} );

		test.each( [
			[ 'a theme', [ { kind: 'theme' } ] ],
			[ 'several plugins', [ {}, { slug: 'another-plugin' } ] ],
		] )( 'is not looked up after the error changes to %s', async ( _, errors ) => {
			let reply = () => {};
			const replied = new Promise< void >( ( resolve ) => ( reply = resolve ) );
			nock( API_BASE )
				.get( '/wpcom/v2/sites/1/activity/rewindable' )
				.query( true )
				.reply( 200, async () => {
					await replied;
					return { current: { orderedItems: [ backup( errorTime - 60 ) ] } };
				} );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );
			await getRestoreLink();

			act( () => {
				queryClient.setQueryData(
					siteBySlugQuery( siteSlug ).queryKey,
					createSiteWithErrors( errors )
				);
			} );
			reply();

			expect( await getUrlAfterLoading( queryClient, 'backup-activity-log' ) ).toBe( backupsUrl );
			expect( getStatuses( queryClient, 'backup' ) ).toEqual( [] );
		} );

		test.each( [
			[ 'activity/rewindable', 'backup-activity-log' ],
			[ 'rewind/backup/ls', 'backup' ],
		] )( 'is not offered when the %s request fails', async ( path, key ) => {
			if ( path === 'rewind/backup/ls' ) {
				mockBackups( [ backup( errorTime - 60 ) ] );
			}
			nock( API_BASE )
				.intercept( `/wpcom/v2/sites/1/${ path }`, path === 'rewind/backup/ls' ? 'POST' : 'GET' )
				.query( true )
				.reply( 500, { code: 'error', message: 'Failed' } );
			const { queryClient } = renderCriticalError( createSiteWithErrors( [ {} ] ) );

			await waitFor( () => expect( getStatuses( queryClient, key ) ).toContain( 'error' ) );
			expect( await getRestoreLink() ).toHaveAttribute( 'href', `/sites/${ siteSlug }/backups` );
		} );

		test( 'does not retry when the list of plugins in a backup fails to load', async () => {
			mockBackups( [ backup( errorTime - 60 ) ] );
			nock( API_BASE )
				.post( '/wpcom/v2/sites/1/rewind/backup/ls' )
				.reply( 500, { code: 'error', message: 'Failed' } );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			const { queryClient } = renderCriticalError(
				createSiteWithErrors( [ {} ] ),
				new QueryClient( {
					defaultOptions: { queries: { retry: 1, retryDelay: 0, staleTime: Infinity } },
				} )
			);

			await waitFor( () => expect( getStatuses( queryClient, 'backup' ) ).toContain( 'error' ) );
			expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl );
		} );

		test( 'is not offered from old data when the list of backups is slow and fails', async () => {
			// Learn the queries of a page that had a suggestion, then open it again with their old data.
			mockBackups( [ backup( errorTime - 60 ) ] );
			mockVersions( [ [ errorTime - 60, '1.0' ] ] );
			const queryClient = createQueryClient();
			const { unmount } = renderCriticalError( createSiteWithErrors( [ {} ] ), queryClient );
			expect( await findSuggestedUrl() ).toBe( restoreUrl( errorTime - 60 ) );
			unmount();

			let fail = () => {};
			const failed = new Promise< void >( ( resolve ) => ( fail = resolve ) );
			const scope = nock( API_BASE )
				.get( '/wpcom/v2/sites/1/activity/rewindable' )
				.query( true )
				.reply( 500, async () => {
					await failed;
					return { code: 'error', message: 'Failed' };
				} );
			renderCriticalError( createSiteWithErrors( [ {} ] ), queryClient );

			await waitFor( () => expect( scope.isDone() ).toBe( true ) );
			expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl );

			fail();
			await waitFor( () =>
				expect( getStatuses( queryClient, 'backup-activity-log' ) ).toContain( 'error' )
			);
			expect( await getRestoreLink() ).toHaveAttribute( 'href', backupsUrl );
		} );
	} );
} );
