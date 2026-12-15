/**
 * @vitest-environment jsdom
 */
import { updateBigSkyPlugin } from '@automattic/api-core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { markLaunchBigSkyHandoff } from '../handoff';
import LaunchBigSky from '../index';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/api-core' ) >() ),
	updateBigSkyPlugin: vi.fn( () => new Promise( () => {} ) ),
	fetchBigSkyPlugin: vi.fn(),
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		CenteredColumnLayout: ( { children }: { children: React.ReactNode } ) => (
			<div>{ children }</div>
		),
		TopBar: () => null,
		Heading: () => null,
		Loading: () => null,
	},
} ) );

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useDispatch: () => ( { setIntentOnSite: vi.fn() } ),
	useSelect: () => [],
} ) );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => new URLSearchParams( { siteSlug: 'example.wordpress.com' } ),
} ) );

vi.mock( '../../../../../hooks/use-is-site-big-sky-eligible', () => ( {
	useIsBigSkyEligible: () => ( { isEligible: true } ),
} ) );

vi.mock( '../../../../../hooks/use-site-data', () => ( {
	useSiteData: () => ( { siteSlug: 'example.wordpress.com', siteId: 123, site: {} } ),
} ) );

describe( 'LaunchBigSky', () => {
	const renderStep = () =>
		render(
			<LaunchBigSky
				flow="site-setup"
				stepName="launch-big-sky"
				navigation={ { submit: vi.fn() } }
			/>
		);

	beforeEach( () => {
		vi.clearAllMocks();
		window.sessionStorage.clear();
	} );

	it( 'asks before changing a site the setup chooser did not hand over', () => {
		renderStep();

		expect( screen.getByRole( 'button', { name: 'Build with AI' } ) ).toBeVisible();
		expect( updateBigSkyPlugin ).not.toHaveBeenCalled();
	} );

	it( 'starts once the user confirms', async () => {
		renderStep();

		fireEvent.click( screen.getByRole( 'button', { name: 'Build with AI' } ) );

		await waitFor( () =>
			expect( updateBigSkyPlugin ).toHaveBeenCalledWith( 123, {
				enable: true,
				setup_assembler_theme: true,
			} )
		);
	} );

	it( 'starts without asking for the site the setup chooser handed over', async () => {
		markLaunchBigSkyHandoff( 'example.wordpress.com' );

		renderStep();

		await waitFor( () => expect( updateBigSkyPlugin ).toHaveBeenCalledTimes( 1 ) );
		expect( window.sessionStorage ).toHaveLength( 0 );
		expect( screen.queryByRole( 'button', { name: 'Build with AI' } ) ).not.toBeInTheDocument();
	} );
} );
