/**
 * @vitest-environment jsdom
 */
import { uploadAndSetSiteIcon } from '@automattic/api-core';
import { readSiteQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import GlobalNotices from 'calypso/components/global-notices';
import noticesReducer from 'calypso/state/notices/reducer';
import { requestSite } from 'calypso/state/sites/actions';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ReaderSiteIconOrPicker } from '../index';

vi.mock( '@automattic/api-core', async ( importOriginal ) => ( {
	...( await importOriginal< object >() ),
	uploadAndSetSiteIcon: vi.fn(),
} ) );

// The real picker opens a canvas-based image editor, which jsdom cannot run.
// This stand-in hands back a cropped file the way the editor's "Apply" button does.
vi.mock( 'calypso/components/site-icon-with-picker', () => ( {
	SiteIconWithPicker: ( { onSelect }: { onSelect: ( file: File ) => void } ) => (
		<button
			type="button"
			onClick={ () => onSelect( new File( [ 'icon' ], 'icon.png', { type: 'image/png' } ) ) }
		>
			Add a site icon
		</button>
	),
} ) );

const SITE_ID = 123;

// The refresh after a save comes back with the new icon, as the real request would.
vi.mock( 'calypso/state/sites/actions', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( 'calypso/state/sites/actions' ) >();
	return {
		...actual,
		requestSite: vi.fn( ( siteId: number ) =>
			actual.receiveSite( {
				ID: siteId,
				icon: { media_id: 55, img: 'https://example.com/new.png' },
			} )
		),
	};
} );

function stateFor( {
	canManage,
	icon,
}: {
	canManage: boolean;
	icon?: { media_id?: number; img: string };
} ) {
	return {
		currentUser: { capabilities: { [ SITE_ID ]: { manage_options: canManage } } },
		sites: {
			items: {
				[ SITE_ID ]: { ID: SITE_ID, URL: 'https://example.com', icon },
			},
		},
	};
}

function renderHeaderIcon(
	state: ReturnType< typeof stateFor >,
	queryClient: QueryClient = new QueryClient()
) {
	renderWithProvider(
		<>
			<GlobalNotices />
			<ReaderSiteIconOrPicker siteId={ SITE_ID } size={ 116 }>
				<span>Fallback icon</span>
			</ReaderSiteIconOrPicker>
		</>,
		{ reducers: { notices: noticesReducer }, initialState: state, queryClient }
	);
}

describe( 'ReaderSiteIconOrPicker', () => {
	afterEach( () => {
		vi.clearAllMocks();
	} );

	it( 'shows the picker instead of the fallback for a manager of a site with no icon', () => {
		renderHeaderIcon( stateFor( { canManage: true } ) );

		expect( screen.getByRole( 'button', { name: 'Add a site icon' } ) ).toBeVisible();
		expect( screen.queryByText( 'Fallback icon' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the fallback icon to someone who cannot manage the site', () => {
		renderHeaderIcon( stateFor( { canManage: false } ) );

		expect( screen.getByText( 'Fallback icon' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the fallback icon when the site already has its own icon', () => {
		renderHeaderIcon(
			stateFor( { canManage: true, icon: { media_id: 77, img: 'https://example.com/icon.png' } } )
		);

		expect( screen.getByText( 'Fallback icon' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the fallback icon when the site has an icon image but no media id', () => {
		renderHeaderIcon(
			stateFor( { canManage: true, icon: { img: 'https://example.com/blavatar.png' } } )
		);

		expect( screen.getByText( 'Fallback icon' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'uploads the chosen file and confirms with a notice', async () => {
		const user = userEvent.setup();
		vi.mocked( uploadAndSetSiteIcon ).mockResolvedValue( 55 );

		renderHeaderIcon( stateFor( { canManage: true } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		expect( await screen.findByText( 'Site icon updated.' ) ).toBeVisible();
		expect( uploadAndSetSiteIcon ).toHaveBeenCalledWith( SITE_ID, expect.any( File ) );
	} );

	it( 'keeps the picker after a save even though the refreshed site has an icon', async () => {
		const user = userEvent.setup();
		vi.mocked( uploadAndSetSiteIcon ).mockResolvedValue( 55 );

		renderHeaderIcon( stateFor( { canManage: true } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		// The success notice is dispatched after the site refresh, so the refreshed icon is in place.
		expect( await screen.findByText( 'Site icon updated.' ) ).toBeVisible();
		expect( requestSite ).toHaveBeenCalledWith( SITE_ID );
		// The picker shows the new icon; the header's fallback may still be the cached one.
		expect( screen.getByRole( 'button', { name: 'Add a site icon' } ) ).toBeVisible();
		expect( screen.queryByText( 'Fallback icon' ) ).not.toBeInTheDocument();
	} );

	it( "marks the Reader's cached site stale after a save, so the header fetches the new icon", async () => {
		const user = userEvent.setup();
		vi.mocked( uploadAndSetSiteIcon ).mockResolvedValue( 55 );
		const queryClient = new QueryClient();
		const { queryKey } = readSiteQuery( SITE_ID );
		queryClient.setQueryData( queryKey, { ID: SITE_ID } as never );

		renderHeaderIcon( stateFor( { canManage: true } ), queryClient );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		expect( await screen.findByText( 'Site icon updated.' ) ).toBeVisible();
		expect( queryClient.getQueryState( queryKey )?.isInvalidated ).toBe( true );
	} );

	it( 'shows an error notice and keeps the picker when the save fails', async () => {
		const user = userEvent.setup();
		vi.mocked( uploadAndSetSiteIcon ).mockRejectedValue( new Error( 'upload failed' ) );

		renderHeaderIcon( stateFor( { canManage: true } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		expect(
			await screen.findByText( 'We could not update the site icon. Please try again.' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add a site icon' } ) ).toBeVisible();
	} );
} );
