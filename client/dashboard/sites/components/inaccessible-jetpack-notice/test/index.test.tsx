/**
 * @vitest-environment jsdom
 */

import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { select } from '@wordpress/data';
import nock from 'nock';
import { InaccessibleJetpackNotice } from '..';
import { HELP_CENTER_STORE } from '../../../../app/help-center';
import { render } from '../../../../test-utils';
import type { Site } from '@automattic/api-core';

const site = {
	ID: 1,
	slug: 'broken.wpcomstaging.com',
	jetpack: true,
	is_wpcom_atomic: true,
	capabilities: { manage_options: true },
	plan: {
		features: {
			active: [ DotcomFeatures.ATOMIC, HostingFeatures.SFTP ],
		},
	},
} as Site;

const siteWithoutSftp = {
	...site,
	plan: { features: { active: [ DotcomFeatures.ATOMIC ] } },
} as Site;

const siteWithBackups = {
	...site,
	plan: {
		features: {
			active: [ DotcomFeatures.ATOMIC, HostingFeatures.SFTP, HostingFeatures.BACKUPS_SELF_SERVE ],
		},
	},
} as Site;

describe( '<InaccessibleJetpackNotice>', () => {
	test( 'shows a plain message instead of the error message', async () => {
		const scope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/logstash' )
			.reply( 200 );

		const error = new Error( 'Connection timed out' );
		render( <InaccessibleJetpackNotice error={ error } /> );

		expect( screen.getByText( 'WordPress.com can’t reach your site right now.' ) ).toBeVisible();
		expect( screen.queryByText( 'Connection timed out' ) ).not.toBeInTheDocument();
		await waitFor( () => expect( scope.isDone() ).toBe( true ) );
	} );

	test( 'logs to Logstash on mount', async () => {
		const scope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/logstash', ( body ) => {
				const params = typeof body?.params === 'string' ? JSON.parse( body.params ) : {};
				return (
					params.feature === 'calypso_client' &&
					params.message === 'Connection timed out' &&
					params.tags?.includes( 'jetpack-inaccessible' )
				);
			} )
			.reply( 200 );

		const error = new Error( 'Connection timed out' );
		render( <InaccessibleJetpackNotice error={ error } /> );

		await waitFor( () => {
			expect( scope.isDone() ).toBe( true );
		} );
	} );

	test( 'links to the critical error page when the site is in the critical error state', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
		const criticalErrorSite = {
			...site,
			__inaccessible_jetpack_error: new Error(),
			options: { jetpack_recovery_mode_status: { recovery_mode_email_last_sent: 100 } },
		} as Site;

		render( <InaccessibleJetpackNotice error={ new Error() } site={ criticalErrorSite } /> );

		expect( await screen.findByRole( 'link', { name: 'See what happened' } ) ).toHaveAttribute(
			'href',
			'/sites/broken.wpcomstaging.com/critical-error'
		);
	} );

	test( 'does not link to the SFTP/SSH settings in the critical error state', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
		const criticalErrorSite = {
			...site,
			__inaccessible_jetpack_error: new Error(),
			options: { jetpack_recovery_mode_status: { recovery_mode_email_last_sent: 100 } },
		} as Site;

		render( <InaccessibleJetpackNotice error={ new Error() } site={ criticalErrorSite } /> );

		expect( await screen.findByRole( 'link', { name: 'See what happened' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: /Troubleshoot your Jetpack connection/ } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Connect over SFTP/SSH' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not link to the critical error page for other errors', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ site } /> );

		expect( await screen.findByText( 'Your site isn’t responding' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'See what happened' } ) ).not.toBeInTheDocument();
	} );

	test( 'links to the SFTP/SSH settings when the plan includes SFTP', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ site } /> );

		expect( await screen.findByRole( 'link', { name: 'Connect over SFTP/SSH' } ) ).toHaveAttribute(
			'href',
			'/sites/broken.wpcomstaging.com/settings/sftp-ssh'
		);
	} );

	test( 'links to the SFTP/SSH settings when the plan does not include SFTP', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ siteWithoutSftp } /> );

		expect( await screen.findByRole( 'link', { name: 'Connect over SFTP/SSH' } ) ).toHaveAttribute(
			'href',
			'/sites/broken.wpcomstaging.com/settings/sftp-ssh'
		);
	} );

	test( 'does not link to the SFTP/SSH settings for a self-hosted Jetpack site', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render(
			<InaccessibleJetpackNotice
				error={ new Error() }
				site={ { ...site, is_wpcom_atomic: false, jetpack_connection: true } as Site }
			/>
		);

		expect( await screen.findByText( 'Your site isn’t responding' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Connect over SFTP/SSH' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not link to the SFTP/SSH settings for users who cannot manage the site', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render(
			<InaccessibleJetpackNotice
				error={ new Error() }
				site={ { ...siteWithoutSftp, capabilities: { manage_options: false } } as Site }
			/>
		);

		expect( await screen.findByText( 'Your site isn’t responding' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Connect over SFTP/SSH' } )
		).not.toBeInTheDocument();
	} );

	test( 'links to the backups first when the plan includes self-serve restores', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ siteWithBackups } /> );

		expect( await screen.findByRole( 'link', { name: 'Restore from a backup' } ) ).toHaveAttribute(
			'href',
			'/sites/broken.wpcomstaging.com/backups'
		);
		expect( screen.getAllByRole( 'link' )[ 0 ] ).toHaveAccessibleName( 'Restore from a backup' );
		expect( screen.queryByRole( 'button', { name: 'Contact support' } ) ).not.toBeInTheDocument();
	} );

	test( 'opens the Help Center when the plan does not include self-serve restores', async () => {
		const user = userEvent.setup();
		nock( 'https://public-api.wordpress.com' ).persist().post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ site } /> );

		await user.click( await screen.findByRole( 'button', { name: 'Contact support' } ) );

		await waitFor( () => expect( select( HELP_CENTER_STORE )?.isHelpCenterShown() ).toBe( true ) );
		expect(
			screen.queryByRole( 'link', { name: 'Restore from a backup' } )
		).not.toBeInTheDocument();
	} );

	test.each( [
		[
			'a user who cannot manage the site',
			{ ...siteWithBackups, capabilities: { manage_options: false } },
		],
		[ 'a multisite', { ...siteWithBackups, is_multisite: true } ],
		[ 'an expired plan', { ...siteWithBackups, plan: { ...siteWithBackups.plan, expired: true } } ],
		[ 'a site without plan data', { ...siteWithBackups, plan: undefined } ],
		[ 'a plan without feature data', { ...siteWithBackups, plan: {} } ],
		[ 'a staging site without self-serve restores', { ...site, is_wpcom_staging_site: true } ],
	] )( 'offers support first and no restore for %s', async ( _, unrestorableSite ) => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );

		render( <InaccessibleJetpackNotice error={ new Error() } site={ unrestorableSite as Site } /> );

		const supportButton = await screen.findByRole( 'button', { name: 'Contact support' } );
		expect( supportButton.compareDocumentPosition( screen.getAllByRole( 'link' )[ 0 ] ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
		expect(
			screen.queryByRole( 'link', { name: 'Restore from a backup' } )
		).not.toBeInTheDocument();
	} );

	test( 'links to the backups of a staging site with self-serve restores', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
		const stagingSite = { ...siteWithBackups, is_wpcom_staging_site: true } as Site;

		render( <InaccessibleJetpackNotice error={ new Error() } site={ stagingSite } /> );

		expect( await screen.findByRole( 'link', { name: 'Restore from a backup' } ) ).toHaveAttribute(
			'href',
			'/sites/broken.wpcomstaging.com/backups'
		);
		expect( screen.queryByRole( 'button', { name: 'Contact support' } ) ).not.toBeInTheDocument();
	} );

	test.each( [ siteWithBackups, site ] )(
		'offers only the critical error page and Jetpack help in the critical error state',
		async ( baseSite ) => {
			nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
			const criticalErrorSite = {
				...baseSite,
				__inaccessible_jetpack_error: new Error(),
				options: { jetpack_recovery_mode_status: { recovery_mode_email_last_sent: 100 } },
			} as Site;

			render( <InaccessibleJetpackNotice error={ new Error() } site={ criticalErrorSite } /> );

			expect( await screen.findByRole( 'link', { name: 'See what happened' } ) ).toBeVisible();
			expect( screen.getAllByRole( 'link' ) ).toHaveLength( 2 );
			expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		}
	);

	test( 'offers only Jetpack help for a self-hosted Jetpack site', async () => {
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1/logstash' ).reply( 200 );
		const selfHostedSite = {
			...site,
			is_wpcom_atomic: false,
			jetpack_connection: true,
			plan: { features: { active: [ HostingFeatures.BACKUPS_SELF_SERVE ] } },
		} as Site;

		render( <InaccessibleJetpackNotice error={ new Error() } site={ selfHostedSite } /> );

		expect( await screen.findByRole( 'link' ) ).toHaveAccessibleName(
			/Troubleshoot your Jetpack connection/
		);
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
	} );
} );
