/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../../test-utils';
import { DIFM_OFFER_EXPERIMENT } from '../../../../../utils/difm-offer';
import DIFMOfferCard from '../index';
import type { Site } from '@automattic/api-core';

vi.mock( '../../../../../app/locale', () => ( {
	useLocale: () => 'en',
	useIntlLocale: () => 'en',
} ) );

const FIVE_DAYS_AGO = new Date( Date.now() - 5 * 24 * 60 * 60 * 1000 ).toISOString();

// Passes the old DIFM upsell card's own gates: unlaunched, not an agency site, over four days old.
const mockSite = {
	ID: 123,
	slug: 'example.wordpress.com',
	launch_status: 'unlaunched',
	is_wpcom_atomic: false,
	is_a4a_dev_site: false,
	plan: { product_slug: 'free_plan' },
	options: { created_at: FIVE_DAYS_AGO },
} as Site;

// Seed a live assignment into the storage ExPlat reads from, so the real `useExperiment`
// hook resolves to the given variation without a network call.
function assignExperiment( variationName: string | null ) {
	window.localStorage.setItem(
		`explat-experiment--${ DIFM_OFFER_EXPERIMENT }`,
		JSON.stringify( {
			experimentName: DIFM_OFFER_EXPERIMENT,
			variationName,
			retrievedTimestamp: Date.now(),
			ttl: 3600,
		} )
	);
}

// Keep ExPlat's request for the assignment pending until `resolveExperiment()` is called.
function mockPendingExperiment() {
	let resolveExperiment: () => void = () => {};
	const experimentLoaded = new Promise< void >( ( resolve ) => {
		resolveExperiment = resolve;
	} );
	const scope = nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/experiments/0.1.0/assignments/calypso' )
		.query( true )
		.reply( async () => {
			await experimentLoaded;
			return [ 200, { variations: {}, ttl: 3600 } ];
		} );

	return { scope, resolveExperiment };
}

// Serve the user's preferences, and echo any preference update back as saved.
function mockPreferences( preferences: Record< string, string > = {} ) {
	let savedBody: Record< string, unknown > | undefined;
	const scope = nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } )
		.post( '/rest/v1.1/me/preferences' )
		.reply( 200, async ( request: Request ) => {
			savedBody = ( await request.json() ) as Record< string, unknown >;
			return savedBody;
		} );

	return { scope, getSavedBody: () => savedBody };
}

describe( 'DIFMOfferCard', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );
	} );

	afterEach( () => {
		window.localStorage.clear();
		nock.cleanAll();
	} );

	test( 'shows the offer copy, and not the DIFM upsell, to an eligible user in a treatment', async () => {
		assignExperiment( 'no_time_to_build' );

		render( <DIFMOfferCard site={ mockSite } /> );

		expect(
			await screen.findByRole( 'heading', { name: 'No time to build your site?' } )
		).toBeVisible();
		expect(
			screen.getByText( 'Let us take that off your plate. Ready in 4 days and free with Business.' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'See the offer' } ) ).toBeVisible();
		expect( screen.queryByText( 'We’ll bring your vision to life' ) ).not.toBeInTheDocument();
	} );

	test( 'records the variation on the offer impression and click events', async () => {
		assignExperiment( 'no_time_to_build' );
		const expectedProperties = {
			upsell_id: 'site-overview-difm-offer',
			upsell_feature_id: 'difm-offer',
			variation: 'no_time_to_build',
			cta_name: 'site-overview-difm-offer',
			cta_size: 'regular',
		};

		const { recordTracksEvent } = render( <DIFMOfferCard site={ mockSite } /> );
		await userEvent.click( await screen.findByRole( 'button', { name: 'See the offer' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_banner_cta_impression',
			expectedProperties
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_banner_cta_click',
			expectedProperties
		);
	} );

	test( 'records a hover on the offer with the location', async () => {
		assignExperiment( 'no_time_to_build' );

		const { recordTracksEvent } = render( <DIFMOfferCard site={ mockSite } /> );
		const heading = await screen.findByRole( 'heading', { name: 'No time to build your site?' } );
		vi.useFakeTimers();

		fireEvent.pointerEnter( heading.closest( '.dashboard-difm-offer-card' ) as Element );
		act( () => vi.advanceTimersByTime( 500 ) );
		vi.useRealTimers();

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_difm_offer_banner_hover', {
			upsell_id: 'site-overview-difm-offer',
			upsell_feature_id: 'difm-offer',
			variation: 'no_time_to_build',
		} );
	} );

	test( 'opens the offer modal from the call to action', async () => {
		assignExperiment( 'no_time_to_build' );

		render( <DIFMOfferCard site={ mockSite } /> );
		await userEvent.click( await screen.findByRole( 'button', { name: 'See the offer' } ) );

		expect(
			await screen.findByRole( 'dialog', { name: 'We’ll build your site for free' } )
		).toBeVisible();
	} );

	test( 'shows the DIFM upsell to a user in control', async () => {
		assignExperiment( 'control' );

		render( <DIFMOfferCard site={ mockSite } /> );

		expect(
			await screen.findByRole( 'heading', { name: 'We’ll bring your vision to life' } )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'See the offer' } ) ).not.toBeInTheDocument();
	} );

	test( 'renders neither card while an eligible user’s assignment loads', async () => {
		const { scope, resolveExperiment } = mockPendingExperiment();

		const { container } = render( <DIFMOfferCard site={ mockSite } /> );
		await waitFor( () => expect( scope.isDone() ).toBe( true ) );

		expect( container ).toBeEmptyDOMElement();

		resolveExperiment();

		expect(
			await screen.findByRole( 'heading', { name: 'We’ll bring your vision to life' } )
		).toBeVisible();
	} );

	test( 'does not show the offer on an A4A dev site in a treatment', () => {
		assignExperiment( 'no_time_to_build' );

		render( <DIFMOfferCard site={ { ...mockSite, is_a4a_dev_site: true } } /> );

		expect(
			screen.queryByRole( 'heading', { name: 'No time to build your site?' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows the DIFM upsell, and not the offer, on a site past the offer age limit in a treatment', () => {
		assignExperiment( 'no_time_to_build' );
		const thirtyDaysAgo = new Date( Date.now() - 30 * 24 * 60 * 60 * 1000 ).toISOString();

		render(
			<DIFMOfferCard site={ { ...mockSite, options: { created_at: thirtyDaysAgo } } as Site } />
		);

		expect(
			screen.getByRole( 'heading', { name: 'We’ll bring your vision to life' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'No time to build your site?' } )
		).not.toBeInTheDocument();
	} );
	test( 'hides the offer, and does not show the DIFM upsell, when the user dismissed the offer', async () => {
		nock.cleanAll();
		mockPreferences( {
			'hosting-dashboard-difm-offer-dismissed': '2026-10-08T12:00:00.000Z',
		} );
		assignExperiment( 'no_time_to_build' );

		const { container, queryClient } = render( <DIFMOfferCard site={ mockSite } /> );

		// Wait until the preferences have loaded, so the check below does not pass on the loading state.
		await waitFor( () =>
			expect( queryClient.getQueryState( [ 'me', 'preferences' ] )?.status ).toBe( 'success' )
		);
		expect( container ).toBeEmptyDOMElement();
		expect( screen.queryByText( 'We’ll bring your vision to life' ) ).not.toBeInTheDocument();
	} );

	test( 'dismissing hides the offer, saves the dismissal for the user, and records the event', async () => {
		nock.cleanAll();
		const { getSavedBody } = mockPreferences();
		assignExperiment( 'no_time_to_build' );

		const { recordTracksEvent } = render( <DIFMOfferCard site={ mockSite } /> );
		await userEvent.click( await screen.findByRole( 'button', { name: 'Dismiss' } ) );

		expect(
			screen.queryByRole( 'heading', { name: 'No time to build your site?' } )
		).not.toBeInTheDocument();
		expect( screen.queryByText( 'We’ll bring your vision to life' ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_banner_dismiss', {
			cta_name: 'site-overview-difm-offer',
			upsell_id: 'site-overview-difm-offer',
			upsell_feature_id: 'difm-offer',
			variation: 'no_time_to_build',
		} );
		await waitFor( () =>
			expect( getSavedBody() ).toEqual( {
				calypso_preferences: {
					'hosting-dashboard-difm-offer-dismissed': expect.any( String ),
				},
			} )
		);
	} );

	test( 'does not offer a dismiss control to a user in control', async () => {
		assignExperiment( 'control' );

		render( <DIFMOfferCard site={ mockSite } /> );

		expect(
			await screen.findByRole( 'heading', { name: 'We’ll bring your vision to life' } )
		).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Dismiss' } ) ).not.toBeInTheDocument();
	} );
} );
