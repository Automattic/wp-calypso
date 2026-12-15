/**
 * @vitest-environment jsdom
 */
import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import Notice from '../../../../../../components/notice';
import { useSiteExpiryNoticeCandidate } from '../../../../../../sites/site-expiry-notice/hooks/use-site-expiry-notice-candidate';
import { render } from '../../../../../../test-utils';
import SitePerformanceLayout from '../layout';
import type { Site } from '@automattic/api-core';

// The candidate reads the leaf route match, which the test router does not
// have; the arbiter's own tests cover the real hook.
vi.mock(
	'../../../../../../sites/site-expiry-notice/hooks/use-site-expiry-notice-candidate',
	() => ( {
		useSiteExpiryNoticeCandidate: vi.fn( () => null ),
	} )
);
const mockCandidate = vi.mocked( useSiteExpiryNoticeCandidate );

const site = {
	ID: 1,
	slug: 'test-site',
	is_coming_soon: true,
	plan: { features: { active: [ HostingFeatures.PERFORMANCE ] } },
} as Site;

beforeEach( () => {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.slug }` )
		.query( true )
		.reply( 200, site );
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains: [] } );
} );
afterEach( () => mockCandidate.mockReturnValue( null ) );

describe( '<SitePerformanceLayout>', () => {
	test( 'keeps the launch message when an urgent notice takes the slot', async () => {
		mockCandidate.mockReturnValue( { node: <Notice>Plan expired</Notice>, isUrgent: true } );

		render( <SitePerformanceLayout siteSlug={ site.slug } /> );

		expect( await screen.findByText( 'Plan expired' ) ).toBeVisible();
		expect( screen.getByText( 'Launch your site to start measuring performance' ) ).toBeVisible();
	} );
} );
