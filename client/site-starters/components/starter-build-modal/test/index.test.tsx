/**
 * @vitest-environment jsdom
 */
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { fetchSiteEndpoint } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-generation/poller';
import { getBuildOutcome, StarterBuildModal } from '../index';

vi.mock(
	'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-generation/poller',
	() => ( {
		fetchSiteEndpoint: vi.fn(),
		getBuildWowApiOverride: () => null,
	} )
);

const fetchStatus = vi.mocked( fetchSiteEndpoint );
const home = 'https://plumber.test/';

describe( 'getBuildOutcome', () => {
	it( 'waits while the build runs', () => {
		expect( getBuildOutcome( null ) ).toBeNull();
		expect(
			getBuildOutcome( { build_status: 'delivering', ui: { state: 'generating' } } )
		).toBeNull();
		expect( getBuildOutcome( { build_status: 1 } ) ).toBeNull();
	} );

	it( 'is ready only with an HTTPS home URL to visit', () => {
		expect(
			getBuildOutcome( { ui: { state: 'ready', is_terminal: true }, starter_home_url: home } )
		).toBe( 'ready' );
		expect( getBuildOutcome( { ui: { state: 'ready' }, starter_home_url: home } ) ).toBe( 'ready' );
		expect( getBuildOutcome( { build_status: 'live', starter_home_url: home } ) ).toBe( 'ready' );
		expect( getBuildOutcome( { ui: { state: 'ready', is_terminal: true } } ) ).toBe( 'failed' );
		expect( getBuildOutcome( { build_status: 'live' } ) ).toBe( 'failed' );
		expect(
			getBuildOutcome( { build_status: 'live', starter_home_url: 'http://plumber.test/' } )
		).toBe( 'failed' );
		expect( getBuildOutcome( { build_status: 'live', starter_home_url: 'not a url' } ) ).toBe(
			'failed'
		);
	} );

	it( 'fails on the ui verdict or a failed build_status', () => {
		expect( getBuildOutcome( { ui: { state: 'failed', is_terminal: true } } ) ).toBe( 'failed' );
		expect( getBuildOutcome( { build_status: 'failed:generation_failed' } ) ).toBe( 'failed' );
	} );
} );

describe( 'StarterBuildModal', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		fetchStatus.mockReset();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	async function renderAndWaitPastNextPoll() {
		render( <StarterBuildModal title="Plumber" siteId="123" /> );
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 5000 );
		} );
	}

	it( 'offers Try again and stops checking when a finished build has no home URL', async () => {
		fetchStatus.mockResolvedValue( { ui: { state: 'ready', is_terminal: true } } );
		await renderAndWaitPastNextPoll();

		expect( screen.getByRole( 'heading', { name: 'We couldn’t build your site' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( fetchStatus ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers Try again and stops checking when only build_status says the build failed', async () => {
		fetchStatus.mockResolvedValue( { build_status: 'failed:generation_failed' } );
		await renderAndWaitPastNextPoll();

		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( fetchStatus ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps checking through a status it can’t read', async () => {
		fetchStatus.mockResolvedValue( { build_status: 1 } );
		await renderAndWaitPastNextPoll();

		expect( screen.getByRole( 'heading', { name: 'Building your site' } ) ).toBeVisible();
		expect( fetchStatus.mock.calls.length ).toBeGreaterThan( 1 );
	} );

	it( 'links to the site and stops checking once it is ready', async () => {
		fetchStatus.mockResolvedValue( { ui: { state: 'ready' }, starter_home_url: home } );
		await renderAndWaitPastNextPoll();

		expect( screen.getByRole( 'link', { name: 'Visit your site' } ) ).toHaveAttribute(
			'href',
			home
		);
		expect( fetchStatus ).toHaveBeenCalledTimes( 1 );
	} );
} );
