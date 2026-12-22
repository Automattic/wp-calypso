/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, DomainTransferStatus, type Domain } from '@automattic/api-core';
import { domainQuery, rawUserPreferencesQuery, sslDetailsQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import SslAutoProvisionNotice from '..';
import { queryClient, render } from '../../../../../test-utils';

const domainName = 'example.com';
const AUTO_PROVISIONED_AT = 1765360000;
const PREFERENCE = `hosting-dashboard-ssl-auto-provision-notice-dismissed-${ domainName }`;
const RETRY_TEXT = 'We’re retrying to provision your SSL certificate right now.';
const SUCCESS_TITLE = 'SSL certificate issued';

const getMockedDomainData = ( customProps: Partial< Domain > = {} ): Domain =>
	( {
		domain: domainName,
		ssl_status: 'pending',
		points_to_wpcom: true,
		transfer_status: null,
		pending_registration: false,
		pending_registration_at_registry: false,
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...customProps,
	} ) as Domain;

const interceptAutoProvision = ( name = domainName ) =>
	nock( 'https://public-api.wordpress.com' ).post(
		`/wpcom/v2/domains/ssl/${ name }/auto-provision`
	);

// The notice sends the retry only after it fetches the domain during the visit.
const interceptDomain = ( domain: Domain = getMockedDomainData() ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/domain-details/${ domain.domain }/` )
		.reply( 200, domain );

const interceptSslDetails = ( details: object = {} ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/domains/ssl/${ domainName }/` )
		.reply( 200, {
			data: {
				certificate_provisioned: true,
				is_newly_registered: false,
				is_expired: false,
				...details,
			},
		} );

const interceptPreferences = ( preferences: object = {} ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } );

// The mutations write to the shared api-queries query client, so the tests render against it.
const renderNotice = ( domain: Domain ) =>
	render( <SslAutoProvisionNotice domain={ domain } />, { queryClient } );

const otherDomainName = 'example.org';

// Mirrors DomainOverview, which keys the notice by domain because the route can stay mounted
// while the customer moves to another domain.
function DomainSwitcher() {
	const [ name, setName ] = useState( domainName );
	return (
		<>
			<button onClick={ () => setName( otherDomainName ) }>Switch domain</button>
			<SslAutoProvisionNotice key={ name } domain={ getMockedDomainData( { domain: name } ) } />
		</>
	);
}

describe( '<SslAutoProvisionNotice>', () => {
	test.each( [ 'pending', 'failed' ] as const )(
		'requests one automatic retry for a %s certificate',
		async ( sslStatus ) => {
			// The interceptor replies once, so a second request would fail the test as unmocked.
			const scope = interceptAutoProvision().reply( 200, { status: 'throttled' } );
			const domain = getMockedDomainData( { ssl_status: sslStatus } );
			interceptDomain( domain );

			const { recordTracksEvent } = renderNotice( domain );

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
			} );
			await waitFor( () => {
				expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
			} );
			expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_domain_ssl_auto_provision_trigger',
				{ domain_name: domainName, ssl_status: sslStatus }
			);
		}
	);

	test( 'requests a retry for each domain the customer moves between', async () => {
		const user = userEvent.setup();
		const firstScope = interceptAutoProvision().reply( 200, { status: 'throttled' } );
		const secondScope = interceptAutoProvision( otherDomainName ).reply( 200, {
			status: 'throttled',
		} );
		interceptDomain();
		interceptDomain( getMockedDomainData( { domain: otherDomainName } ) );

		render( <DomainSwitcher />, { queryClient } );

		await waitFor( () => {
			expect( firstScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
		} );

		await user.click( screen.getByRole( 'button', { name: 'Switch domain' } ) );

		await waitFor( () => {
			expect( secondScope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
		} );
	} );

	test( 'sends no retry for an active certificate', async () => {
		const scope = interceptAutoProvision().reply( 200, { status: 'not_needed' } );
		interceptSslDetails();

		const { recordTracksEvent } = renderNotice( getMockedDomainData( { ssl_status: 'active' } ) );

		await waitFor( () => {
			expect( queryClient.getQueryState( sslDetailsQuery( domainName ).queryKey )?.status ).toBe(
				'success'
			);
		} );
		expect( scope.isDone() ).toBe( false );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
		expect( screen.queryByText( SUCCESS_TITLE ) ).not.toBeInTheDocument();
	} );

	test( 'sends no retry when the certificate was issued after the domain was cached', async () => {
		const cachedDomain = getMockedDomainData( { ssl_status: 'pending' } );
		queryClient.setQueryData( domainQuery( domainName ).queryKey, cachedDomain );
		interceptDomain( getMockedDomainData( { ssl_status: 'active' } ) );

		const { recordTracksEvent } = renderNotice( cachedDomain );

		await waitFor( () => {
			expect(
				queryClient.getQueryData< Domain >( domainQuery( domainName ).queryKey )?.ssl_status
			).toBe( 'active' );
		} );
		expect( recordTracksEvent ).not.toHaveBeenCalled();
		expect( queryClient.getMutationCache().getAll() ).toHaveLength( 0 );
		expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
	} );

	test.each< [ string, Partial< Domain > ] >( [
		[ 'a pending registration', { pending_registration: true } ],
		[ 'an expired domain', { expired: true, ssl_status: 'failed' } ],
		[ 'a transfer', { subtype: { id: DomainSubtype.DOMAIN_TRANSFER, label: 'Domain Transfer' } } ],
		[
			'a completed transfer not pointing here',
			{ transfer_status: DomainTransferStatus.COMPLETED, points_to_wpcom: false },
		],
	] )( 'sends no retry for %s', ( _, props ) => {
		const { recordTracksEvent } = renderNotice( getMockedDomainData( props ) );

		expect( recordTracksEvent ).not.toHaveBeenCalled();
		expect( queryClient.getMutationCache().getAll() ).toHaveLength( 0 );
	} );

	test( 'shows the retry notice while the request runs, then the success notice', async () => {
		const { promise: released, resolve: release } = Promise.withResolvers< void >();
		const scope = interceptAutoProvision().reply( async () => {
			await released;
			return [
				200,
				{
					status: 'certificate_provisioned',
					data: {
						certificate_provisioned: true,
						certificate_expiration_date: '2027-03-10T00:00:00+00:00',
						auto_provisioned_at: AUTO_PROVISIONED_AT,
					},
				},
			];
		} );
		interceptPreferences();
		// The mutation refetches the domain when it settles.
		interceptDomain().persist();

		const { recordTracksEvent } = renderNotice( getMockedDomainData() );

		expect( await screen.findByText( RETRY_TEXT ) ).toBeVisible();
		release();

		expect( await screen.findByText( SUCCESS_TITLE ) ).toBeVisible();
		expect( scope.isDone() ).toBe( true );
		expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_domain_ssl_auto_provision_success',
			{ domain_name: domainName }
		);
	} );

	test( 'shows nothing when the live checks are not ready', async () => {
		const scope = interceptAutoProvision().reply( 200, {
			status: 'not_ready',
			data: { certificate_provisioned: false, failure_reasons: [] },
		} );

		const domain = getMockedDomainData( { ssl_status: 'failed' } );
		interceptDomain( domain );

		const { recordTracksEvent } = renderNotice( domain );

		await waitFor( () => {
			expect( scope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
		} );
		expect( screen.queryByText( SUCCESS_TITLE ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_dashboard_domain_ssl_auto_provision_success',
			expect.anything()
		);
	} );

	test( 'shows nothing when the request fails', async () => {
		const scope = interceptAutoProvision().reply( 500, { error: 'internal_error' } );
		const domain = getMockedDomainData( { ssl_status: 'failed' } );
		// The mutation refetches the domain when it settles.
		interceptDomain( domain ).persist();

		const { recordTracksEvent } = renderNotice( domain );

		await waitFor( () => {
			expect( scope.isDone() ).toBe( true );
		} );
		await waitFor( () => {
			expect( screen.queryByText( RETRY_TEXT ) ).not.toBeInTheDocument();
		} );
		expect( screen.queryByText( SUCCESS_TITLE ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_dashboard_domain_ssl_auto_provision_success',
			expect.anything()
		);
	} );

	test( 'shows the success notice for a certificate an automatic retry issued', async () => {
		interceptSslDetails( { auto_provisioned_at: AUTO_PROVISIONED_AT } );
		interceptPreferences();

		renderNotice( getMockedDomainData( { ssl_status: 'active' } ) );

		expect( await screen.findByText( SUCCESS_TITLE ) ).toBeVisible();
	} );

	test( 'hides the success notice when the user dismissed it for that certificate', async () => {
		interceptSslDetails( { auto_provisioned_at: AUTO_PROVISIONED_AT } );
		interceptPreferences( { [ PREFERENCE ]: AUTO_PROVISIONED_AT } );

		renderNotice( getMockedDomainData( { ssl_status: 'active' } ) );

		await waitFor( () => {
			expect( queryClient.getQueryState( rawUserPreferencesQuery().queryKey )?.status ).toBe(
				'success'
			);
		} );
		expect( screen.queryByText( SUCCESS_TITLE ) ).not.toBeInTheDocument();
	} );

	test( 'shows the success notice again for a certificate issued after the dismissal', async () => {
		interceptSslDetails( { auto_provisioned_at: AUTO_PROVISIONED_AT } );
		interceptPreferences( { [ PREFERENCE ]: AUTO_PROVISIONED_AT - 1 } );

		renderNotice( getMockedDomainData( { ssl_status: 'active' } ) );

		expect( await screen.findByText( SUCCESS_TITLE ) ).toBeVisible();
	} );

	test( 'saves the dismissal for that certificate', async () => {
		const user = userEvent.setup();
		interceptSslDetails( { auto_provisioned_at: AUTO_PROVISIONED_AT } );
		interceptPreferences();
		let body: unknown;
		const saveScope = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, async ( request: Request ) => {
				body = await request.json();
				return { calypso_preferences: {} };
			} );

		const { recordTracksEvent } = renderNotice( getMockedDomainData( { ssl_status: 'active' } ) );

		await user.click( await screen.findByRole( 'button', { name: 'Dismiss' } ) );

		expect( screen.queryByText( SUCCESS_TITLE ) ).not.toBeInTheDocument();
		await waitFor( () => {
			expect( saveScope.isDone() ).toBe( true );
		} );
		expect( body ).toEqual( { calypso_preferences: { [ PREFERENCE ]: AUTO_PROVISIONED_AT } } );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_domain_ssl_auto_provision_notice_dismiss',
			{ domain_name: domainName }
		);
	} );
} );
