/**
 * @vitest-environment jsdom
 */
import { uploadAndSetSiteIcon } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import * as notices from 'calypso/state/notices/actions';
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

function stateFor( { canManage, iconMediaId }: { canManage: boolean; iconMediaId?: number } ) {
	return {
		currentUser: { capabilities: { [ SITE_ID ]: { manage_options: canManage } } },
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					URL: 'https://example.com',
					icon: iconMediaId
						? { media_id: iconMediaId, img: 'https://example.com/icon.png' }
						: undefined,
				},
			},
		},
	};
}

function renderHeaderIcon( state: ReturnType< typeof stateFor > ) {
	return renderWithProvider(
		<ReaderSiteIconOrPicker siteId={ SITE_ID } size={ 116 }>
			<span>Fallback icon</span>
		</ReaderSiteIconOrPicker>,
		{ initialState: state }
	);
}

describe( 'ReaderSiteIconOrPicker', () => {
	afterEach( () => {
		vi.restoreAllMocks();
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
		renderHeaderIcon( stateFor( { canManage: true, iconMediaId: 77 } ) );

		expect( screen.getByText( 'Fallback icon' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'uploads the chosen file and confirms with a notice', async () => {
		const user = userEvent.setup();
		const successSpy = vi.spyOn( notices, 'successNotice' );
		vi.mocked( uploadAndSetSiteIcon ).mockResolvedValue( 55 );

		renderHeaderIcon( stateFor( { canManage: true } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		await waitFor( () => expect( successSpy ).toHaveBeenCalled() );
		expect( uploadAndSetSiteIcon ).toHaveBeenCalledWith( SITE_ID, expect.any( File ) );
	} );

	it( 'shows an error notice and keeps the picker when the save fails', async () => {
		const user = userEvent.setup();
		const errorSpy = vi.spyOn( notices, 'errorNotice' );
		vi.mocked( uploadAndSetSiteIcon ).mockRejectedValue( new Error( 'upload failed' ) );

		renderHeaderIcon( stateFor( { canManage: true } ) );
		await user.click( screen.getByRole( 'button', { name: 'Add a site icon' } ) );

		await waitFor( () => expect( errorSpy ).toHaveBeenCalled() );
		expect( screen.getByRole( 'button', { name: 'Add a site icon' } ) ).toBeVisible();
	} );
} );
