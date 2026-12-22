/**
 * @vitest-environment jsdom
 */
import { DomainStatus, DomainSubtype } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { DomainExpiryField } from '..';
import { render } from '../../../../../test-utils';
import type { DomainSummary, Site } from '@automattic/api-core';

const getMockedDomain = ( customProps: Partial< DomainSummary > = {} ): DomainSummary =>
	( {
		domain: 'example.com',
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Registration' },
		auto_renewing: false,
		expired: false,
		expiry: '2027-01-01',
		subscription_id: 'sub123',
		is_domain_only_site: false,
		domain_status: { id: DomainStatus.ACTIVE, label: 'Active', type: 'success' },
		...customProps,
	} ) as DomainSummary;

describe( '<DomainExpiryField>', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/purchases' )
			.query( true )
			.reply( 200, [] );
	} );

	describe( 'default address', () => {
		const domain = getMockedDomain( {
			expiry: null,
			subtype: { id: DomainSubtype.DEFAULT_ADDRESS, label: 'Included site address' },
		} );
		const atomicFreeSite = { ID: 123, is_wpcom_atomic: true, plan: { is_free: true } } as Site;

		test( 'shows the expiry date for a preview site', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, {
					pending: false,
					preview_sites: [
						{ blog_id: atomicFreeSite.ID, expires_at: Date.UTC( 2027, 0, 13, 12 ) / 1000 },
					],
				} );

			render(
				<DomainExpiryField
					inOverview={ false }
					domain={ domain }
					site={ atomicFreeSite }
					value=""
				/>
			);

			expect( screen.queryByText( 'Free forever' ) ).not.toBeInTheDocument();
			expect( await screen.findByText( 'Expires on January 13, 2027' ) ).toBeVisible();
			expect( screen.queryByText( 'Free forever' ) ).not.toBeInTheDocument();
		} );

		test( 'shows "Free forever" immediately for a non-Atomic Free site', () => {
			const site = { ...atomicFreeSite, is_wpcom_atomic: false };

			render( <DomainExpiryField inOverview={ false } domain={ domain } site={ site } value="" /> );

			expect( screen.getByText( 'Free forever' ) ).toBeVisible();
		} );

		test( 'shows "Free forever" for an Atomic Free site that is not a preview', async () => {
			const pendingRequest = nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/wow-funnel/pending' )
				.query( true )
				.reply( 200, {
					pending: false,
					preview_sites: [ { blog_id: 456, expires_at: Date.UTC( 2027, 0, 13, 12 ) / 1000 } ],
				} );

			render(
				<DomainExpiryField
					inOverview={ false }
					domain={ domain }
					site={ atomicFreeSite }
					value=""
				/>
			);

			expect( await screen.findByText( 'Free forever' ) ).toBeVisible();
			expect( pendingRequest.isDone() ).toBe( true );
		} );
	} );

	test( 'offers "Turn on auto-renew" for an active domain with auto-renew off', () => {
		render(
			<DomainExpiryField
				inOverview={ false }
				domain={ getMockedDomain() }
				value="January 1, 2027"
			/>
		);

		expect( screen.getByRole( 'link', { name: 'Turn on auto-renew' } ) ).toBeVisible();
	} );

	test( 'shows "Auto-renew is on" when auto-renew is enabled', () => {
		render(
			<DomainExpiryField
				inOverview={ false }
				domain={ getMockedDomain( { auto_renewing: true } ) }
				value="January 1, 2027"
			/>
		);

		expect( screen.getByText( 'Auto-renew is on' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'Turn on auto-renew' } ) ).not.toBeInTheDocument();
	} );

	test( 'does not offer "Turn on auto-renew" for an expired domain', () => {
		render(
			<DomainExpiryField
				inOverview={ false }
				domain={ getMockedDomain( {
					expired: true,
					domain_status: { id: DomainStatus.EXPIRED, label: 'Expired', type: 'error' },
				} ) }
				value="January 1, 2024"
			/>
		);

		expect( screen.queryByRole( 'link', { name: 'Turn on auto-renew' } ) ).not.toBeInTheDocument();
	} );
} );
