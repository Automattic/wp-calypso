/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../frontend';
import '../../layout';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/performance/backend', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		config.enable( 'performance/apm' );
		mockPreferences();
		mockSiteSettings();
	} );

	afterEach( () => {
		config.disable( 'performance/apm' );
	} );

	function mockSiteWithPlan( productSlug: string ) {
		mockSite( {
			...testSite,
			plan: {
				product_slug: productSlug,
				features: { active: [ HostingFeatures.PERFORMANCE ] },
			},
		} as unknown as Site );
	}

	function mockTeams() {
		return nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/read/teams' )
			.query( true );
	}

	function mockApmAggregate() {
		return nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/apm/aggregate` )
			.query( true )
			.reply( 200, { aggregates: [] } );
	}

	test( 'renders', async () => {
		mockTeams().reply( 200, { teams: [ { slug: 'a8c' } ] } );
		mockApmAggregate();
		mockSiteWithPlan( 'business-bundle' );

		const { router } = renderRoute( `/sites/${ testSite.slug }/performance/backend` );

		expect( await screen.findByRole( 'heading', { name: 'Performance' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe(
			`/sites/${ testSite.slug }/performance/backend`
		);
	} );

	test( 'shows the upsell without asking for APM data on a plan that doesn’t include it', async () => {
		mockTeams().reply( 200, { teams: [ { slug: 'a8c' } ] } );
		const aggregate = mockApmAggregate();
		mockSiteWithPlan( 'personal-bundle' );

		renderRoute( `/sites/${ testSite.slug }/performance/backend` );

		expect( await screen.findByRole( 'button', { name: 'Upgrade plan' } ) ).toBeVisible();
		expect( aggregate.isDone() ).toBe( false );
	} );

	test.each( [
		[ 'isn’t an Automattician', 200, { teams: [] } ],
		[ 'has teams that can’t be read', 403, { error: 'unauthorized', message: 'No access.' } ],
	] )( 'redirects to /performance/frontend when the user %s', async ( _, status, reply ) => {
		mockTeams().reply( status, reply );
		mockSiteWithPlan( 'business-bundle' );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
			.query( true )
			.reply( 200, [] );

		const { router } = renderRoute( `/sites/${ testSite.slug }/performance/backend` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe(
				`/sites/${ testSite.slug }/performance/frontend`
			)
		);
		expect(
			await screen.findByRole( 'button', { name: 'Dismiss this notice' } )
		).toHaveTextContent( 'You don’t have permission to view the requested page.' );
	} );
} );
