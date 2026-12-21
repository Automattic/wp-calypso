/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { mockDomain, renderRoute } from '../../../../../../test-utils/render-route';
import '..';
import type { Domain, DomainMappingSetupInfo, DomainMappingStatus } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';
const DOMAIN_NAME = 'example.com';

const domain = {
	domain: DOMAIN_NAME,
	blog_id: 1,
	site_slug: 'example.wordpress.com',
} as Domain;

const mappingStatus: DomainMappingStatus = {
	has_mapping_records: false,
	has_wpcom_nameservers: false,
	has_wpcom_ip_addresses: false,
	has_cloudflare_ip_addresses: false,
	has_mx_records: false,
	www_cname_record_target: null,
	resolves_to_wpcom: false,
	host_ip_addresses: [],
	name_servers: [],
	mode: null,
};

const setupInfo = {
	connection_mode: null,
	domain_connect_apply_wpcom_hosting: null,
	domain_connect_provider_id: null,
	default_ip_addresses: [ '192.0.2.1' ],
	wpcom_name_servers: [ 'ns1.wordpress.com', 'ns2.wordpress.com', 'ns3.wordpress.com' ],
	is_subdomain: false,
	root_domain: DOMAIN_NAME,
	registrar_url: null,
	registrar: '',
	registrar_iana_id: null,
	reseller: null,
} as DomainMappingSetupInfo;

function renderConnectionSetup( status: Partial< DomainMappingStatus > = {} ) {
	mockDomain( domain );
	nock( API )
		.persist()
		.get( `/rest/v1.1/domains/${ DOMAIN_NAME }/mapping-status` )
		.query( true )
		.reply( 200, { ...mappingStatus, ...status } );
	nock( API )
		.persist()
		.get( `/rest/v1.1/domains/${ DOMAIN_NAME }/mapping-setup-info/${ domain.blog_id }` )
		.query( true )
		.reply( 200, setupInfo );
	nock( API )
		.persist()
		.get( `/wpcom/v2/domains/propagation-status/${ DOMAIN_NAME }/` )
		.query( true )
		.reply( 200, { propagation_status: [], last_updated: '2026-01-01T00:00:00+00:00' } );

	renderRoute( `/domains/${ DOMAIN_NAME }/domain-connection-setup` );
}

function mockModeUpdateFailure() {
	return nock( API )
		.post( `/rest/v1.1/domains/${ DOMAIN_NAME }/mapping-status` )
		.reply( 500, { error: 'unexpected', message: 'Nope' } );
}

// Verify is enabled once every setup step is checked; checking one opens the next.
async function completeSetupSteps() {
	await screen.findByRole( 'button', { name: 'Verify Connection' } );
	let step;
	while (
		( step = screen
			.queryAllByRole( 'checkbox' )
			.find( ( checkbox ) => ! ( checkbox as HTMLInputElement ).checked ) )
	) {
		await userEvent.click( step );
	}
}

describe( '<DomainConnectionSetupScreen>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'says when the connection can’t be verified', async () => {
		mockModeUpdateFailure();
		renderConnectionSetup();

		await completeSetupSteps();
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify Connection' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent(
			'We could not verify your domain connection. Please try again.'
		);
	} );

	test( 'says when the connection can’t be restarted', async () => {
		mockModeUpdateFailure();
		renderConnectionSetup( { mode: 'suggested' } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Restart connection' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent(
			'We could not restart your domain connection. Please try again.'
		);
	} );
} );
