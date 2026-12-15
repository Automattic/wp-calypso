/**
 * @vitest-environment jsdom
 */

import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SiteCriticalErrorScreen from '..';
import { render } from '../../../../../../test-utils';
import type { Site } from '@automattic/api-core';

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

function renderCriticalError( site: Site ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( siteBySlugQuery( siteSlug ).queryKey, site );

	return render( <SiteCriticalErrorScreen siteSlug={ siteSlug } />, { queryClient } );
}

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
} );
