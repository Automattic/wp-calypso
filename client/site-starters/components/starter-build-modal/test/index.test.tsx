/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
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

describe( 'getBuildOutcome', () => {
	it( 'waits while the build runs', () => {
		expect( getBuildOutcome( null ) ).toBeNull();
		expect(
			getBuildOutcome( { build_status: 'delivering', ui: { state: 'generating' } } )
		).toBeNull();
	} );

	it( 'is ready only with a home URL to visit', () => {
		expect(
			getBuildOutcome( {
				ui: { state: 'ready', is_terminal: true },
				starter_home_url: 'https://a.test',
			} )
		).toBe( 'ready' );
		expect( getBuildOutcome( { build_status: 'live', starter_home_url: 'https://a.test' } ) ).toBe(
			'ready'
		);
		expect( getBuildOutcome( { ui: { state: 'ready', is_terminal: true } } ) ).toBe( 'failed' );
		expect( getBuildOutcome( { build_status: 'live' } ) ).toBe( 'failed' );
	} );

	it( 'fails on the ui verdict or a failed build_status', () => {
		expect( getBuildOutcome( { ui: { state: 'failed', is_terminal: true } } ) ).toBe( 'failed' );
		expect( getBuildOutcome( { build_status: 'failed:generation_failed' } ) ).toBe( 'failed' );
	} );
} );

describe( 'StarterBuildModal', () => {
	beforeEach( () => {
		fetchStatus.mockReset();
	} );

	it( 'offers Try again when a finished build has no home URL', async () => {
		fetchStatus.mockResolvedValue( { ui: { state: 'ready', is_terminal: true } } );
		render( <StarterBuildModal title="Plumber" siteId="123" /> );

		expect(
			await screen.findByRole( 'heading', { name: 'We couldn’t build your site' } )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( fetchStatus ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'offers Try again when only build_status says the build failed', async () => {
		fetchStatus.mockResolvedValue( { build_status: 'failed:generation_failed' } );
		render( <StarterBuildModal title="Plumber" siteId="123" /> );

		expect( await screen.findByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( fetchStatus ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'links to the site once it is ready', async () => {
		fetchStatus.mockResolvedValue( {
			ui: { state: 'ready', is_terminal: true },
			starter_home_url: 'https://plumber.test/',
		} );
		render( <StarterBuildModal title="Plumber" siteId="123" /> );

		expect( await screen.findByRole( 'link', { name: 'Visit your site' } ) ).toHaveAttribute(
			'href',
			'https://plumber.test/'
		);
	} );
} );
