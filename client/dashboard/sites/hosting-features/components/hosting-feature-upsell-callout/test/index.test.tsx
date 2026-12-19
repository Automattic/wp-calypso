/**
 * @vitest-environment jsdom
 */
import { HostingFeatures } from '@automattic/api-core';
import { browserLocation } from '@automattic/calypso-url';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import UpsellCallout from '..';
import { render } from '../../../../../test-utils';
import { dashboardLink, wpcomLink } from '../../../../../utils/link';
import type { UpsellCalloutProps } from '..';
import type { Site } from '@automattic/api-core';

const site = { ID: 123, slug: 'example.wordpress.com' } as Site;
const pagePath = '/sites/example.wordpress.com/settings/ai-tools';

beforeEach( () => {
	window.history.replaceState( null, '', pagePath );
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
} );

afterEach( () => {
	vi.restoreAllMocks();
} );

function renderCallout( props: Partial< UpsellCalloutProps > = {} ) {
	return render(
		<UpsellCallout
			site={ site }
			feature={ HostingFeatures.BIG_SKY }
			upsellId="ai-tools"
			{ ...props }
		/>
	);
}

async function clickUpgrade() {
	await userEvent.click( screen.getByRole( 'button', { name: 'Upgrade plan' } ) );
	return new URL( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] as string );
}

describe( '<UpsellCallout>', () => {
	test( 'sends the user to the plan upgrade flow without a source by default', async () => {
		const { recordTracksEvent } = renderCallout();

		const url = await clickUpgrade();

		expect( url.origin + url.pathname ).toBe( wpcomLink( '/setup/plan-upgrade/' ) );
		expect( Object.fromEntries( url.searchParams ) ).toEqual( {
			siteSlug: 'example.wordpress.com',
			cancel_to: dashboardLink( pagePath ),
			redirect_to: dashboardLink( pagePath ),
			dashboard: 'dotcom',
			feature: 'big-sky',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_impression', {
			upsell_id: 'ai-tools',
			upsell_feature_id: 'ai-tools',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_click', {
			upsell_id: 'ai-tools',
			upsell_feature_id: 'ai-tools',
		} );
	} );

	test( 'passes the source to the plan upgrade link and the tracks properties to its events', async () => {
		const { recordTracksEvent } = renderCallout( {
			source: 'agent-discovery-dashboard',
			tracksProperties: { variation: 'treatment' },
		} );

		const url = await clickUpgrade();

		expect( Object.fromEntries( url.searchParams ) ).toEqual( {
			siteSlug: 'example.wordpress.com',
			cancel_to: dashboardLink( pagePath ),
			redirect_to: dashboardLink( pagePath ),
			dashboard: 'dotcom',
			feature: 'big-sky',
			source: 'agent-discovery-dashboard',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_impression', {
			variation: 'treatment',
			upsell_id: 'ai-tools',
			upsell_feature_id: 'ai-tools',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_dashboard_upsell_click', {
			variation: 'treatment',
			upsell_id: 'ai-tools',
			upsell_feature_id: 'ai-tools',
		} );
	} );

	test( 'lands on the given address after checkout and still cancels back to the page', async () => {
		renderCallout( { redirectTo: 'https://example.wordpress.com/wp-admin/site-editor.php' } );

		const url = await clickUpgrade();

		expect( url.searchParams.get( 'redirect_to' ) ).toBe(
			'https://example.wordpress.com/wp-admin/site-editor.php'
		);
		expect( url.searchParams.get( 'cancel_to' ) ).toBe( dashboardLink( pagePath ) );
	} );
} );
