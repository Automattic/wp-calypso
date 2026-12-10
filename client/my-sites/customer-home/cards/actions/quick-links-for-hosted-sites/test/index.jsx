/**
 * @vitest-environment jsdom
 */
import { WPCOM_FEATURES_COPY_SITE } from '@automattic/calypso-products';
import { screen } from '@testing-library/react';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import QuickLinksForHostedSites from '..';

const site = {
	ID: 1,
	URL: 'https://example.wordpress.com',
	site_owner: 123,
	options: { is_wpcom_atomic: true },
	plan: {
		product_slug: 'business-bundle',
		features: { active: [ WPCOM_FEATURES_COPY_SITE ] },
	},
};

function renderQuickLinks( currentUserId, selectedSite = site ) {
	renderWithProvider( <QuickLinksForHostedSites />, {
		reducers: { ui: uiReducer },
		initialState: {
			currentUser: {
				id: currentUserId,
				capabilities: { [ site.ID ]: { manage_options: true } },
			},
			sites: { items: { [ site.ID ]: selectedSite } },
			ui: { selectedSiteId: site.ID },
		},
	} );
}

describe( 'Copy site quick link', () => {
	it( 'links an eligible site owner to the copy flow', () => {
		renderQuickLinks( site.site_owner );
		expect( screen.getByRole( 'link', { name: 'Copy site' } ) ).toHaveAttribute(
			'href',
			'/setup/copy-site/domains?sourceSlug=example.wordpress.com'
		);
	} );

	it( 'hides the link from a non-owner administrator on the same eligible site', () => {
		renderQuickLinks( 456 );
		expect( screen.getByRole( 'link', { name: 'Explore Plugins' } ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: 'Copy site' } ) ).not.toBeInTheDocument();
	} );

	it( 'hides the link from the owner when the plan lacks the copy feature', () => {
		renderQuickLinks( site.site_owner, {
			...site,
			plan: { ...site.plan, features: { active: [] } },
		} );
		expect( screen.queryByRole( 'link', { name: 'Copy site' } ) ).not.toBeInTheDocument();
	} );
} );
