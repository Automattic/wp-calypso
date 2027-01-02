/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import pluginsReducer from 'calypso/state/plugins/reducer';
import { uploadPlugin } from 'calypso/state/plugins/upload/actions';
import themesReducer from 'calypso/state/themes/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ProductInstallErrorView from '../product-install-error';
import type { InstallErrorTrackingProps } from '../use-product-install';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/state/plugins/upload/actions', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/state/plugins/upload/actions' ) >(
		'calypso/state/plugins/upload/actions'
	) ),
	uploadPlugin: vi.fn( () => ( { type: 'TEST_UPLOAD_PLUGIN' } ) ),
} ) );

const SITE_ID = 1;
const file = { name: 'plugin.zip' };

const renderPluginExists = ( installedVersion?: string, uploadedVersion?: string ) =>
	renderWithProvider(
		<ProductInstallErrorView
			error={ {
				type: 'plugin-exists',
				pluginSlug: 'hello-dolly',
				installedVersion,
				uploadedVersion,
			} }
			pluginSlug=""
			themeSlug=""
			trackingProps={ {} as InstallErrorTrackingProps }
			onActivateTheme={ () => {} }
		/>,
		{
			reducers: { plugins: pluginsReducer, themes: themesReducer, ui: uiReducer },
			initialState: {
				ui: { selectedSiteId: SITE_ID },
				sites: { items: { [ SITE_ID ]: { ID: SITE_ID, URL: 'https://example.com' } } },
				plugins: { upload: { uploadFile: { [ SITE_ID ]: file } } },
			},
		}
	);

describe( 'ProductInstallErrorView for an installed plugin', () => {
	it( 'links to the plugins page without offering a replacement when the versions match', () => {
		renderPluginExists( '1.6', '1.6' );

		expect( screen.getByRole( 'link', { name: 'Go to plugins' } ) ).toHaveAttribute(
			'href',
			'/plugins/example.com'
		);
		expect(
			screen.queryByRole( 'button', { name: 'Replace installed plugin' } )
		).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'newer', '1.6', '2.0', /Version 2\.0 is ready to replace installed version 1\.6/ ],
		[ 'older', '2.0', '1.6', /Version 1\.6 is ready to replace installed version 2\.0/ ],
		[ 'unknown', '1.6', undefined, /Replace it with the uploaded version\?/ ],
	] )( 'replaces the plugin with the same file for a %s upload', async ( _, from, to, copy ) => {
		renderPluginExists( from, to );

		expect( screen.getByText( copy ) ).toBeVisible();
		expect( screen.getByText( 'The plugin will be active once it’s replaced.' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Replace installed plugin' } ) );

		expect( uploadPlugin ).toHaveBeenCalledExactlyOnceWith( SITE_ID, file, 'hello-dolly' );
	} );
} );
