/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import {
	requestAnonymousStarterBuild,
	requestStarterBuild,
} from 'calypso/landing/stepper/utils/build-wow';
import { STARTER_HANDOFF_STORAGE_KEY } from 'calypso/landing/stepper/utils/starter-handoff';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import StarterBuild from '../starter-build';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/landing/stepper/utils/build-wow', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/landing/stepper/utils/build-wow' ) >() ),
	requestStarterBuild: vi.fn(),
	requestAnonymousStarterBuild: vi.fn(),
} ) );
vi.mock( '../../site-generation', () => ( {
	SiteGenerationScreen: ( { steps }: { steps: { label: string }[] } ) => (
		<p data-first-step={ steps[ 0 ].label }>Generating { window.location.search }</p>
	),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const request = vi.mocked( requestStarterBuild );
const anonymousRequest = vi.mocked( requestAnonymousStarterBuild );
const answers = [ { title: 'Site name', answer: 'Crumbs' } ];
const response = ( state: 'copying' | 'building' ) => ( {
	blog_id: 42,
	site_slug: 'crumbs.wordpress.com',
	state,
	retry_after_seconds: state === 'copying' ? 5 : null,
} );

function store( progress = {} ) {
	window.sessionStorage.setItem(
		STARTER_HANDOFF_STORAGE_KEY,
		JSON.stringify( { starter: 'dentist', answers, prompt: 'Keep it calm', ...progress } )
	);
}

const renderBuild = ( { isLoggedIn = true } = {} ) =>
	renderWithProvider(
		<StarterBuild starter="dentist" queryParams={ new URLSearchParams( 'ref=x' ) } />,
		{ initialState: { currentUser: { id: isLoggedIn ? 1 : null } } }
	);

describe( 'StarterBuild', () => {
	beforeEach( () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		request.mockReset();
		vi.mocked( recordTracksEvent ).mockReset();
		anonymousRequest.mockReset();
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		window.sessionStorage.clear();
		window.history.replaceState( null, '', '/' );
	} );

	it( 'opens the generation screen once the copy is ready and its build is queued', async () => {
		store();
		request
			.mockResolvedValueOnce( response( 'copying' ) )
			.mockResolvedValueOnce( response( 'building' ) );

		renderBuild();
		expect( screen.getByRole( 'main' ) ).toHaveAttribute( 'data-generation-view', 'working' );
		await act( () => vi.advanceTimersByTimeAsync( 5000 ) );

		expect( request ).toHaveBeenCalledTimes( 2 );
		expect( request ).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining( { answers, prompt: 'Keep it calm', siteId: null } )
		);
		expect( request ).toHaveBeenNthCalledWith( 2, expect.objectContaining( { siteId: 42 } ) );
		expect( screen.getByText( /^Generating .*siteId=42/ ) ).toBeVisible();
		expect( window.location.pathname ).toBe( '/setup/ai-site-builder-spec/site-generation' );
		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ).toBeNull();
	} );

	it( 'records which starter the site comes from once its build is queued', async () => {
		store();
		request
			.mockResolvedValueOnce( response( 'copying' ) )
			.mockResolvedValueOnce( response( 'building' ) );

		renderBuild();
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );
		expect( recordTracksEvent ).not.toHaveBeenCalled();

		await act( () => vi.advanceTimersByTimeAsync( 5000 ) );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_site_starters_site_created', {
			starter: 'dentist',
			ref: 'x',
			blog_id: 42,
			answered_count: 1,
		} );
	} );

	it( 'records the site once when a reload continues the same copy', async () => {
		store( { isStarted: true, siteId: 42 } );
		request.mockResolvedValue( response( 'building' ) );

		renderBuild();
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_site_starters_site_created',
			expect.objectContaining( { starter: 'dentist', blog_id: 42 } )
		);
	} );

	it( 'records the site once when a retry succeeds', async () => {
		store();
		request
			.mockRejectedValueOnce( new Error( 'Refused' ) )
			.mockResolvedValueOnce( response( 'building' ) );

		renderBuild();
		await userEvent
			.setup( { advanceTimers: vi.advanceTimersByTime } )
			.click( await screen.findByRole( 'button', { name: 'Start again' } ) );
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( request ).toHaveBeenCalledTimes( 2 );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'records no site when the build is refused', async () => {
		store();
		request.mockRejectedValue( new Error( 'Refused' ) );

		renderBuild();
		await screen.findByText( 'Refused' );

		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'counts the time of the copy toward the first step', async () => {
		store();
		const startedAt = Date.now();
		request
			.mockResolvedValueOnce( response( 'copying' ) )
			.mockResolvedValueOnce( response( 'building' ) );

		renderBuild();
		await act( () => vi.advanceTimersByTimeAsync( 5000 ) );

		const observedAt = window.sessionStorage.getItem(
			'site-generation-step-timer-v1:42:observed-at'
		);
		expect( Number( observedAt ) ).toBeGreaterThanOrEqual( startedAt );
		expect( Number( observedAt ) ).toBeLessThan( startedAt + 1000 );
	} );

	it( 'continues with the same copy after a reload', async () => {
		store( { isStarted: true, siteId: 42 } );
		request.mockResolvedValue( response( 'building' ) );

		renderBuild();
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( request ).toHaveBeenCalledWith( expect.objectContaining( { siteId: 42 } ) );
	} );

	it( 'asks before it may make a second site', async () => {
		store( { isStarted: true } );
		request.mockResolvedValue( response( 'building' ) );

		renderBuild();

		expect( request ).not.toHaveBeenCalled();
		await userEvent
			.setup( { advanceTimers: vi.advanceTimersByTime } )
			.click( screen.getByRole( 'button', { name: 'Start again' } ) );
		expect( request ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'shows why the build was refused', async () => {
		store();
		request.mockRejectedValue( new Error( 'This starter has no question for: Your story.' ) );

		renderBuild();

		expect(
			await screen.findByText( 'This starter has no question for: Your story.' )
		).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );

	it( 'builds on a preview to claim for a visitor without an account', async () => {
		store();
		anonymousRequest.mockResolvedValue( {
			...response( 'building' ),
			claim_url: 'https://wordpress.com/checkout/preview-claim/42',
		} );

		renderBuild( { isLoggedIn: false } );
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( request ).not.toHaveBeenCalled();
		expect( anonymousRequest ).toHaveBeenCalledWith(
			expect.objectContaining( { answers, siteId: null } )
		);
		expect( screen.getByText( /^Generating .*anonymous=1/ ) ).toBeVisible();
	} );

	it.each( [ 404, 429, 503 ] )(
		'sends a visitor to sign up when building without an account is refused with %i',
		async ( statusCode ) => {
			store();
			anonymousRequest.mockRejectedValue(
				Object.assign( new Error( 'Refused.' ), { statusCode } )
			);

			renderBuild( { isLoggedIn: false } );
			await act( () => vi.advanceTimersByTimeAsync( 0 ) );

			expect( browserLocation.replace ).toHaveBeenCalledWith(
				expect.stringContaining( 'signup=1' )
			);
			expect(
				JSON.parse( window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ?? '{}' )
			).toMatchObject( { answers, isStarted: false, siteId: null, isAnonymous: false } );
		}
	);

	it( 'sends a visitor to sign up when their browser no longer holds the copy', async () => {
		store( { isStarted: true, siteId: 42, isAnonymous: true } );
		anonymousRequest.mockRejectedValue(
			Object.assign( new Error( 'No route was found.' ), { statusCode: 404 } )
		);

		renderBuild( { isLoggedIn: false } );
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( browserLocation.replace ).toHaveBeenCalledWith( expect.stringContaining( 'signup=1' ) );
		expect(
			JSON.parse( window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ?? '{}' )
		).toMatchObject( { answers, isStarted: false, siteId: null, isAnonymous: false } );
	} );

	it( 'keeps a copy made without an account and shows why its build was refused', async () => {
		store();
		anonymousRequest
			.mockResolvedValueOnce( {
				...response( 'copying' ),
				claim_url: 'https://wordpress.com/checkout/preview-claim/42',
			} )
			.mockRejectedValueOnce(
				Object.assign( new Error( 'Too many sites are being built.' ), { statusCode: 429 } )
			);

		renderBuild( { isLoggedIn: false } );
		await act( () => vi.advanceTimersByTimeAsync( 5000 ) );

		expect( screen.getByText( 'Too many sites are being built.' ) ).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect(
			JSON.parse( window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ?? '{}' )
		).toMatchObject( { siteId: 42, isAnonymous: true } );
	} );

	it( 'goes on with a copy made without an account after the visitor signs in', async () => {
		store( { isStarted: true, siteId: 42, isAnonymous: true } );
		anonymousRequest.mockResolvedValue( {
			...response( 'building' ),
			claim_url: 'https://wordpress.com/checkout/preview-claim/42',
		} );

		renderBuild( { isLoggedIn: true } );
		await act( () => vi.advanceTimersByTimeAsync( 0 ) );

		expect( request ).not.toHaveBeenCalled();
		expect( anonymousRequest ).toHaveBeenCalledWith( expect.objectContaining( { siteId: 42 } ) );
	} );

	it( 'shows answers that no build would take to a visitor without an account', async () => {
		store();
		anonymousRequest.mockRejectedValue(
			Object.assign( new Error( 'Give the site a shorter name.' ), { statusCode: 400 } )
		);

		renderBuild( { isLoggedIn: false } );

		expect( await screen.findByText( 'Give the site a shorter name.' ) ).toBeVisible();
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );
} );
