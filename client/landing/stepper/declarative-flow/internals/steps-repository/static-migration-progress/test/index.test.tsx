/**
 * @vitest-environment jsdom
 */
import { useStaticSiteImport } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import documentHeadReducer from 'calypso/state/document-head/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import StaticMigrationProgress from '..';
import { mockStepProps } from '../../test/helpers';
import type { StaticSiteImport } from '@automattic/api-queries';

vi.mock( '@automattic/api-queries', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/api-queries' ) >(
		'@automattic/api-queries'
	) ),
	useStaticSiteImport: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( { useSiteData: vi.fn() } ) );

const QUERY =
	'from=source.example.com&siteId=456&siteSlug=site.wordpress.com&importSessionId=abc123';

const render = ( siteImport: StaticSiteImport | null, query = QUERY ) => {
	vi.mocked( useStaticSiteImport ).mockReturnValue( siteImport );
	vi.mocked( useSiteData ).mockReturnValue( {
		siteId: 456,
	} as unknown as ReturnType< typeof useSiteData > );
	const submit = vi.fn();
	renderWithProvider(
		<MemoryRouter initialEntries={ [ `/static-migration-progress?${ query }` ] }>
			<StaticMigrationProgress
				{ ...mockStepProps( { navigation: { submit }, stepName: 'static-migration-progress' } ) }
			/>
		</MemoryRouter>,
		{ reducers: { documentHead: documentHeadReducer, ui: uiReducer } }
	);
	return submit;
};

describe( 'StaticMigrationProgress', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'names the site as the move’s destination, and shows the move', () => {
		const submit = render( { status: 'moving' } );

		expect(
			screen.getByText(
				'We’re copying source.example.com onto your WordPress.com site. Your current site stays live and unchanged.'
			)
		).toBeVisible();
		expect( screen.getByText( 'Moving it onto your site' ) ).toBeVisible();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( useStaticSiteImport ).toHaveBeenLastCalledWith( 456, 'abc123', { launch: false } );
		expect( submit ).not.toHaveBeenCalled();
	} );

	it( 'launches a site this move’s checkout created once the move lands', () => {
		render( { status: 'moving' }, `${ QUERY }&launch=true` );

		expect( useStaticSiteImport ).toHaveBeenLastCalledWith( 456, 'abc123', { launch: true } );
	} );

	it( 'shows the move onto a preview built for it', () => {
		render( { status: 'moving' }, `${ QUERY }&isPreview=true` );

		expect(
			screen.getByText(
				'We’re copying source.example.com into a private preview on WordPress.com. Your current site stays live and unchanged.'
			)
		).toBeVisible();
		expect( screen.getByText( 'Preparing your preview' ) ).toBeVisible();
		expect( useStaticSiteImport ).toHaveBeenLastCalledWith( 456, 'abc123', { launch: false } );
	} );

	it( 'moves on once the move finishes', async () => {
		const submit = render( { status: 'finished' } as StaticSiteImport );
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'finished' } ) );
		expect( submit ).toHaveBeenCalledTimes( 1 );
	} );

	it.each( [
		[ 'failed', { status: 'failed' } ],
		[ 'unavailable', { status: 'unavailable' } ],
		[ 'stalled', { status: 'stalled' } ],
	] )( 'moves on once the move has %s', async ( _, siteImport ) => {
		const submit = render( siteImport as StaticSiteImport );
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'stopped' } ) );
	} );

	it( 'moves on without a move to follow', async () => {
		const submit = render( null, 'from=source.example.com&siteId=456' );
		await waitFor( () => expect( submit ).toHaveBeenCalledWith( { action: 'stopped' } ) );
	} );
} );
