/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import DomainConnectAuthorize from '../domain-connect-authorize';

const API = 'https://public-api.wordpress.com';

describe( 'DomainConnectAuthorize', () => {
	beforeAll( () => nock.disableNetConnect() );
	afterEach( () => nock.cleanAll() );
	afterAll( () => nock.enableNetConnect() );

	test( 'Confirm ignores request settings supplied by the link', async () => {
		const linkQuery = { domain: 'example.com', host: 'www', state: 'abc' };
		nock( API )
			.post( '/rest/v1.1/domains/example.com/dns/providers/provider/services/service/preview' )
			.reply( 200, { new_records: [] } );
		const apply = nock( API )
			.get(
				'/rest/v1.3/domain-connect/authorize/v2/domainTemplates/providers/provider/services/service/apply/authorized'
			)
			.query( linkQuery )
			.reply( 200, {} );

		render(
			<DomainConnectAuthorize
				providerId="provider"
				serviceId="service"
				params={ {
					...linkQuery,
					apiVersion: '1.1/domains/example.com/disconnect-domain-from-site?',
					apiNamespace: 'wpcom/v2',
					proxyOrigin: 'https://example.org',
				} }
			/>
		);
		const confirm = await screen.findByRole( 'button', { name: /Confirm/ } );
		await waitFor( () => expect( confirm ).toBeEnabled() );
		await userEvent.click( confirm );

		await waitFor( () => expect( apply.isDone() ).toBe( true ) );
	} );
} );
