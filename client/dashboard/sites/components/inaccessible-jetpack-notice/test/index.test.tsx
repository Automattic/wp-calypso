/**
 * @vitest-environment jsdom
 */

import { DotcomFeatures, HostingFeatures } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { InaccessibleJetpackNotice } from '..';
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
} );
