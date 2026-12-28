/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, type Domain, type DnsRecord } from '@automattic/api-core';
import { rawUserPreferencesQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import DomainDnsScreen from '..';
import { queryClient as appQueryClient, render, renderLoaded } from '../../../../../../test-utils';

const domainName = 'example.com';

const dnsQueryKey = [ 'domains', domainName, 'dns' ];

const A_RECORDS_WARNING = 'Your domain is not using default A records';
const CNAME_WARNING = 'Your domain is not using the default WWW CNAME record';

const A_RECORDS_NOTICE_PREFERENCE = `hosting-dashboard-domain-dns-default-a-records-notice-dismissed-${ domainName }`;
const CNAME_NOTICE_PREFERENCE = `hosting-dashboard-domain-dns-default-cname-notice-dismissed-${ domainName }`;

const defaultCnameRecord: DnsRecord = {
	type: 'CNAME',
	name: 'www',
	data: `${ domainName }.`,
};

vi.mock( '../../route', async () => ( {
	...( await vi.importActual< typeof import( '../../route' ) >( '../../route' ) ),
	domainRoute: {
		useParams: () => ( { domainName: 'example.com' } ),
	},
} ) );

const getDefaultDomainData = ( customProps: Partial< Domain > = {} ): Domain =>
	( {
		domain: domainName,
		has_wpcom_nameservers: true,
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...customProps,
	} ) as Domain;

const mockDomainApiRequest = ( domainData: Domain ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/domain-details/${ domainName }/` )
		.reply( 200, domainData );

const mockDnsApiRequest = ( records: DnsRecord[] ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/domains/${ domainName }/dns` )
		.reply( 200, { records } );

// Seeds preferences without the dismissals, so only the DNS loading state can hide the warnings.
const createQueryClientWithPreferences = () => {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: 0 } },
	} );
	queryClient.setQueryData( rawUserPreferencesQuery().queryKey, {} );
	return queryClient;
};

const mockPreferencesApiRequest = ( preferences: Record< string, unknown > = {} ) =>
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.reply( 200, { calypso_preferences: preferences } );

// Mocks the DNS request but holds the response pending until the returned
// `release` callback is invoked, letting tests assert on the in-flight state
// without relying on `nock.delay()`, whose fixed timer the assertion would race.
const mockDnsApiRequestPending = ( records: DnsRecord[] ) => {
	let release!: () => void;
	const pending = new Promise< void >( ( resolve ) => {
		release = resolve;
	} );
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/domains/${ domainName }/dns` )
		.reply( 200, () => pending.then( () => ( { records } ) ) );
	return release;
};

describe( '<DomainDnsScreen>', () => {
	test( 'shows EmailSetup when domain has WordPress.com nameservers', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [] );
		mockPreferencesApiRequest();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( 'Email setup' ) ).toBeVisible();
	} );

	test( 'hides EmailSetup when domain does not have WordPress.com nameservers', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: false } ) );
		mockDnsApiRequest( [] );
		mockPreferencesApiRequest();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( 'Add record' ) ).toBeVisible();
		expect( screen.queryByText( 'Email setup' ) ).not.toBeInTheDocument();
	} );

	test( 'does not flash the WWW CNAME warning while DNS records are still loading', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		// The domain already has the default WWW CNAME record, so the warning must
		// never appear — not even during the window where the DNS query is loading.
		const release = mockDnsApiRequestPending( [ defaultCnameRecord ] );
		mockPreferencesApiRequest();

		render( <DomainDnsScreen />, { queryClient: createQueryClientWithPreferences() } );

		// The page chrome renders once the domain (suspense) query resolves, but the
		// DNS query is still in flight at this point.
		await screen.findByText( 'Add record' );
		expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument();

		// Once the DNS records load, the warning still must not appear.
		release();
		expect( await screen.findByText( 'CNAME' ) ).toBeVisible();
		expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument();
	} );

	test( 'does not flash the WWW CNAME warning when the route loader seeded stale records', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );

		// In production the route loader prefetches the DNS query via
		// `ensureQueryData`, so the cache already holds records (possibly stale) when
		// the component mounts and `isLoading` is false. With `staleTime: 0` a
		// background refetch then runs. Seed the cache with stale records that lack
		// the default WWW CNAME record to mirror that scenario.
		const queryClient = createQueryClientWithPreferences();
		queryClient.setQueryData( dnsQueryKey, { records: [] } );

		// The server actually has the default WWW CNAME record, so the warning must
		// never appear — not even while the background refetch is in flight over the
		// stale records.
		const release = mockDnsApiRequestPending( [ defaultCnameRecord ] );
		mockPreferencesApiRequest();

		render( <DomainDnsScreen />, { queryClient } );

		await screen.findByText( 'Add record' );
		expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument();

		release();
		expect( await screen.findByText( 'CNAME' ) ).toBeVisible();
		expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument();
	} );

	test( 'shows the WWW CNAME warning when the default record is missing', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		// No default WWW CNAME record present, so the warning is expected after load.
		mockDnsApiRequest( [ { type: 'A', name: domainName, data: '192.0.2.1' } ] );
		mockPreferencesApiRequest();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( CNAME_WARNING ) ).toBeVisible();
	} );

	test( 'hides only the dismissed default records warning and remembers the dismissal', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [ { type: 'A', name: domainName, data: '192.0.2.1' } ] );
		mockPreferencesApiRequest();
		let savedPreferences: unknown;
		const savePreference = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, async ( request: Request ) => {
				const body = await request.json();
				savedPreferences = body.calypso_preferences;
				return body;
			} );
		const user = userEvent.setup();

		// The dismissal is saved optimistically into the app's query client.
		await renderLoaded( <DomainDnsScreen />, { queryClient: appQueryClient } );

		expect( await screen.findByText( A_RECORDS_WARNING ) ).toBeVisible();
		expect( screen.getByText( CNAME_WARNING ) ).toBeVisible();

		// The A records warning is shown above the WWW CNAME one.
		const [ dismissARecordsWarning ] = screen.getAllByRole( 'button', { name: 'Dismiss' } );
		await user.click( dismissARecordsWarning );

		await waitFor( () =>
			expect( screen.queryByText( A_RECORDS_WARNING ) ).not.toBeInTheDocument()
		);
		await waitFor( () => expect( savePreference.isDone() ).toBe( true ) );
		expect( savedPreferences ).toEqual( { [ A_RECORDS_NOTICE_PREFERENCE ]: expect.any( String ) } );
		expect( screen.getByText( CNAME_WARNING ) ).toBeVisible();
	} );

	test( 'does not show the default records warnings the user already dismissed', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [ { type: 'A', name: domainName, data: '192.0.2.1' } ] );
		mockPreferencesApiRequest( {
			[ A_RECORDS_NOTICE_PREFERENCE ]: '2026-11-18T00:00:00.000Z',
			[ CNAME_NOTICE_PREFERENCE ]: '2026-11-18T00:00:00.000Z',
		} );
		const savePreference = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, { calypso_preferences: {} } );

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( '192.0.2.1' ) ).toBeVisible();
		expect( screen.queryByText( A_RECORDS_WARNING ) ).not.toBeInTheDocument();
		expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument();
		// The default records are still missing, so the dismissals stay.
		expect( savePreference.isDone() ).toBe( false );
	} );

	test( 'forgets the default A records warning dismissal once the default records are restored', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [ { id: '1', type: 'A', name: domainName, data: '192.0.2.1' } ] );
		mockPreferencesApiRequest( {
			[ A_RECORDS_NOTICE_PREFERENCE ]: '2026-11-18T00:00:00.000Z',
		} );
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ domainName }/dns` )
			.reply( 200, {} );
		mockDnsApiRequest( [
			{ id: '2', type: 'A', name: domainName, data: '192.0.78.9', protected_field: true },
		] );
		let clearedPreferences: unknown;
		const clearPreference = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, async ( request: Request ) => {
				clearedPreferences = ( await request.json() ).calypso_preferences;
				return { calypso_preferences: {} };
			} );
		const user = userEvent.setup();

		// The restore refetches the DNS records through the app's query client.
		await renderLoaded( <DomainDnsScreen />, { queryClient: appQueryClient } );

		expect( await screen.findByText( '192.0.2.1' ) ).toBeVisible();
		expect( screen.queryByText( A_RECORDS_WARNING ) ).not.toBeInTheDocument();

		await user.click( screen.getByRole( 'button', { name: 'DNS actions' } ) );
		await user.click(
			await screen.findByRole( 'menuitem', { name: 'Restore default A records' } )
		);
		await user.click( await screen.findByRole( 'button', { name: 'Restore' } ) );

		await waitFor( () => expect( clearPreference.isDone() ).toBe( true ) );
		expect( clearedPreferences ).toEqual( { [ A_RECORDS_NOTICE_PREFERENCE ]: null } );
	} );

	test( 'restores the default A records from the warning', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [ { id: '1', type: 'A', name: domainName, data: '192.0.2.1' } ] );
		mockPreferencesApiRequest();
		let restoreRequestBody: unknown;
		const restoreRequest = nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ domainName }/dns` )
			.reply( 200, async ( request: Request ) => {
				restoreRequestBody = JSON.parse( ( await request.json() ).dns );
				return {};
			} );
		mockDnsApiRequest( [
			{ id: '2', type: 'A', name: domainName, data: '192.0.78.9', protected_field: true },
		] );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen />, { queryClient: appQueryClient } );

		expect( await screen.findByText( A_RECORDS_WARNING ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Restore default A records' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Restore' } ) );

		await waitFor( () => expect( restoreRequest.isDone() ).toBe( true ) );
		expect( restoreRequestBody ).toMatchObject( { restore_default_a_records: true } );
		await waitFor( () =>
			expect( screen.queryByText( A_RECORDS_WARNING ) ).not.toBeInTheDocument()
		);
	} );

	test( 'restores the default WWW CNAME record from the warning', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [ { id: '1', type: 'CNAME', name: 'www', data: 'elsewhere.example.' } ] );
		mockPreferencesApiRequest();
		let restoreRequestBody: unknown;
		const restoreRequest = nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ domainName }/dns` )
			.reply( 200, async ( request: Request ) => {
				restoreRequestBody = JSON.parse( ( await request.json() ).dns );
				return {};
			} );
		mockDnsApiRequest( [ { ...defaultCnameRecord, id: '2' } ] );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen />, { queryClient: appQueryClient } );

		expect( await screen.findByText( CNAME_WARNING ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Restore default CNAME record' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Restore' } ) );

		await waitFor( () => expect( restoreRequest.isDone() ).toBe( true ) );
		expect( restoreRequestBody ).toMatchObject( {
			records_to_add: [ { type: 'CNAME', name: 'www', data: `${ domainName }.` } ],
			records_to_remove: [ { id: '1', type: 'CNAME', name: 'www' } ],
		} );
		await waitFor( () => expect( screen.queryByText( CNAME_WARNING ) ).not.toBeInTheDocument() );
	} );

	test( 'forgets the WWW CNAME warning dismissal when the default record is back', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		// The user added the default record back by hand, without the restore action.
		mockDnsApiRequest( [ { ...defaultCnameRecord, id: '1' } ] );
		mockPreferencesApiRequest( {
			[ CNAME_NOTICE_PREFERENCE ]: '2026-11-18T00:00:00.000Z',
		} );
		let clearedPreferences: unknown;
		const clearPreference = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences' )
			.reply( 200, async ( request: Request ) => {
				clearedPreferences = ( await request.json() ).calypso_preferences;
				return { calypso_preferences: {} };
			} );

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( 'www' ) ).toBeVisible();
		await waitFor( () => expect( clearPreference.isDone() ).toBe( true ) );
		expect( clearedPreferences ).toEqual( { [ CNAME_NOTICE_PREFERENCE ]: null } );
	} );

	test( 'filters DNS records by type', async () => {
		mockDomainApiRequest( getDefaultDomainData() );
		mockPreferencesApiRequest();
		mockDnsApiRequest( [
			{ ...defaultCnameRecord, id: '1' },
			{ id: '2', type: 'A', name: domainName, data: '192.0.2.1' },
			{ id: '3', type: 'TXT', name: domainName, data: 'v=spf1 -all' },
		] );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( '192.0.2.1' ) ).toBeVisible();
		expect( screen.getByText( 'v=spf1 -all' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Add filter' } ) );
		await user.click( await screen.findByRole( 'menuitem', { name: 'Type' } ) );
		await user.click( await screen.findByRole( 'option', { name: 'TXT' } ) );

		expect( await screen.findByText( 'v=spf1 -all' ) ).toBeVisible();
		expect( screen.queryByText( '192.0.2.1' ) ).not.toBeInTheDocument();
	} );

	test( 'shows an empty state when no records match the selected filters', async () => {
		mockDomainApiRequest( getDefaultDomainData() );
		mockPreferencesApiRequest();
		mockDnsApiRequest( [ { id: '2', type: 'A', name: domainName, data: '192.0.2.1' } ] );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( '192.0.2.1' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Add filter' } ) );
		await user.click( await screen.findByRole( 'menuitem', { name: 'Type' } ) );
		await user.click( await screen.findByRole( 'option', { name: 'TXT' } ) );

		expect(
			await screen.findByRole( 'heading', { name: 'No DNS records match your filters' } )
		).toBeVisible();
		expect( screen.queryByText( '192.0.2.1' ) ).not.toBeInTheDocument();
	} );

	test( 'searches DNS records by name and value', async () => {
		mockDomainApiRequest( getDefaultDomainData() );
		mockPreferencesApiRequest();
		mockDnsApiRequest( [
			{ ...defaultCnameRecord, id: '1' },
			{ id: '2', type: 'A', name: domainName, data: '192.0.2.1' },
			{ id: '3', type: 'TXT', name: domainName, data: 'v=spf1 -all' },
		] );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( '192.0.2.1' ) ).toBeVisible();

		const searchbox = screen.getByRole( 'searchbox', { name: 'Search' } );

		await user.type( searchbox, 'spf' );

		await waitFor( () => {
			expect( screen.queryByText( '192.0.2.1' ) ).not.toBeInTheDocument();
		} );
		expect( screen.getByText( 'v=spf1 -all' ) ).toBeVisible();
		expect( screen.queryByText( 'www' ) ).not.toBeInTheDocument();

		await user.clear( searchbox );
		await user.type( searchbox, 'www' );

		expect( await screen.findByText( 'www' ) ).toBeVisible();
		expect( screen.queryByText( 'v=spf1 -all' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( '192.0.2.1' ) ).not.toBeInTheDocument();

		await user.clear( searchbox );
		await user.type( searchbox, 'nomatch' );

		expect(
			await screen.findByRole( 'heading', { name: 'No DNS records match your search' } )
		).toBeVisible();
	} );

	test( 'shows the steps for pasting the verification value in email setup', async () => {
		mockDomainApiRequest( getDefaultDomainData( { has_wpcom_nameservers: true } ) );
		mockDnsApiRequest( [] );
		mockPreferencesApiRequest();

		await renderLoaded( <DomainDnsScreen /> );

		expect(
			await screen.findByText(
				'In Google Workspace, choose to verify your domain with a TXT record.'
			)
		).toBeVisible();
		expect(
			screen.getByText( 'Copy the value it shows. It starts with google-site-verification=.' )
		).toBeVisible();
	} );

	test( 'asks for confirmation before deleting a DNS record', async () => {
		mockDomainApiRequest( getDefaultDomainData() );
		mockPreferencesApiRequest();
		mockDnsApiRequest( [ { id: '3', type: 'TXT', name: 'mail', data: 'v=spf1 -all' } ] );
		const deleteRequest = nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ domainName }/dns` )
			.reply( 200, {} );
		const user = userEvent.setup();

		await renderLoaded( <DomainDnsScreen /> );

		expect( await screen.findByText( 'v=spf1 -all' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Actions' } ) );
		await user.click( await screen.findByRole( 'menuitem', { name: 'Delete…' } ) );

		expect(
			await screen.findByText( 'The TXT record for mail will be removed. This cannot be undone.' )
		).toBeVisible();
		expect( deleteRequest.isDone() ).toBe( false );

		await user.click( screen.getByRole( 'button', { name: 'Delete record' } ) );

		await waitFor( () => expect( deleteRequest.isDone() ).toBe( true ) );
	} );
} );
