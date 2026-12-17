/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { requestStarterBuild } from 'calypso/landing/stepper/utils/build-wow';
import { STARTER_HANDOFF_STORAGE_KEY } from 'calypso/landing/stepper/utils/starter-handoff';
import StarterBuild from '../starter-build';

vi.mock( 'calypso/landing/stepper/utils/build-wow', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/landing/stepper/utils/build-wow' ) >() ),
	requestStarterBuild: vi.fn(),
} ) );
vi.mock( '../../site-generation', () => ( {
	SiteGenerationScreen: ( { steps }: { steps: { label: string }[] } ) => (
		<p data-first-step={ steps[ 0 ].label }>Generating { window.location.search }</p>
	),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const request = vi.mocked( requestStarterBuild );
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

const renderBuild = () =>
	render( <StarterBuild starter="dentist" queryParams={ new URLSearchParams( 'ref=x' ) } /> );

describe( 'StarterBuild', () => {
	beforeEach( () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		request.mockReset();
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
} );
