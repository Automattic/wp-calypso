/**
 * @vitest-environment jsdom
 */
import { act, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { appStates } from 'calypso/state/imports/constants';
import { mockStepProps, renderStep } from '../../test/helpers';
import PlaygroundSetupStep from '../components/playground-setup';
import { useImportBlueprint } from '../lib/import-blueprint';
import {
	ImportFailureError,
	ImportTimeoutError,
	UnsupportedExportError,
	importPlaygroundSite,
	removeSandboxPlugins,
} from '../lib/import-playground';
import type { PlaygroundImportProgress } from '../lib/import-playground';
import type { ImportJob } from 'calypso/blocks/importer/types';

vi.mock( '../lib/import-playground', async () => ( {
	...( await vi.importActual< typeof import( '../lib/import-playground' ) >(
		'../lib/import-playground'
	) ),
	importPlaygroundSite: vi.fn(),
	removeSandboxPlugins: vi.fn(),
} ) );

vi.mock( '../lib/import-blueprint', () => ( {
	useImportBlueprint: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

// Set to override what the fake iframe reports about the boot.
const mockBoot: { isNewPlayground?: boolean } = {};

vi.mock( '../components/playground-iframe', async () => {
	const { useSearchParams } =
		await vi.importActual< typeof import( 'react-router-dom' ) >( 'react-router-dom' );
	const { useEffect } = await vi.importActual< typeof import( 'react' ) >( 'react' );
	return {
		PlaygroundIframe: ( {
			setPlaygroundClient,
		}: {
			setPlaygroundClient: ( c: object, details: { isNewPlayground: boolean } ) => void;
		} ) => {
			const [ params ] = useSearchParams();
			// Like the real iframe, hand over the client once after it boots, and say
			// whether the boot created a blank Playground because none was requested.
			useEffect( () => {
				setPlaygroundClient(
					{},
					{ isNewPlayground: mockBoot.isNewPlayground ?? ! params.has( 'playground' ) }
				);
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [] );
			return null;
		},
	};
} );

const mockSiteData = { siteId: 123, siteSlug: 'example.wordpress.com' };
vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( { ...mockSiteData } ),
} ) );

const importPlaygroundSiteMock = importPlaygroundSite as Mock;
const importBlueprintMock = vi.fn();
( useImportBlueprint as Mock ).mockReturnValue( { mutateAsync: importBlueprintMock } );

/**
 * Renders the step while the import reports the given phase and never finishes.
 */
async function renderDuring( progress: PlaygroundImportProgress, search?: string ) {
	importPlaygroundSiteMock.mockImplementation(
		( _slug, _siteId, onProgress: ( p: PlaygroundImportProgress ) => void ) => {
			onProgress( progress );
			return new Promise( () => {} );
		}
	);

	return renderSetupStep( search );
}

async function renderSetupStep( search = 'playground=abc&siteSlug=example.wordpress.com' ) {
	const props = mockStepProps();
	const initialEntry = `/setup/onboarding/importerPlayground?${ search }`;
	let rendered: ReturnType< typeof renderStep >;
	await act( async () => {
		rendered = renderStep( <PlaygroundSetupStep { ...props } />, { initialEntry } );
	} );
	const rerender = async ( nextProps: typeof props ) => {
		await act( async () => {
			rendered.rerender(
				<MemoryRouter initialEntries={ [ initialEntry ] }>
					<PlaygroundSetupStep { ...nextProps } />
				</MemoryRouter>
			);
		} );
	};
	return { ...props, rerender };
}

const BLUEPRINT_SEARCH = 'blueprint=my-blueprint&siteSlug=example.wordpress.com';
const STORE_SEARCH = 'playground=abc&intent=woocommerce&siteSlug=example.wordpress.com';

describe( 'PlaygroundSetupStep', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		delete mockBoot.isNewPlayground;
		mockSiteData.siteSlug = 'example.wordpress.com';
		// Onboarding leaves the site it created here before it hands over.
		window.sessionStorage.setItem( 'wpcom_signup_complete_site_slug', 'example.wordpress.com' );
	} );

	afterEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'shows that the Playground site is loading before packing starts', async () => {
		importPlaygroundSiteMock.mockReturnValue( new Promise( () => {} ) );
		await renderSetupStep();

		expect( screen.getByText( 'Loading your Playground site...' ) ).toBeVisible();
	} );

	it( 'shows that the import is starting once the upload is done', async () => {
		await renderDuring( { phase: 'starting' } );

		expect( screen.getByText( 'Starting the import...' ) ).toBeVisible();
	} );

	it( 'shows that the site is being packed up', async () => {
		await renderDuring( { phase: 'packing' } );

		expect( screen.getByText( 'Packing up your site...' ) ).toBeVisible();
	} );

	it( 'calls a WooCommerce launch a store', async () => {
		await renderDuring( { phase: 'packing' }, STORE_SEARCH );

		expect( screen.getByText( 'Packing up your store...' ) ).toBeVisible();
	} );

	it( 'shows the real upload percentage', async () => {
		await renderDuring( { phase: 'uploading', percent: 40 } );

		expect( screen.getByText( 'Uploading to WordPress.com...' ) ).toBeVisible();
		expect( screen.getByRole( 'progressbar' ) ).toHaveAttribute( 'aria-valuenow', '40' );
	} );

	it( 'shows the current import step reported by the server', async () => {
		await renderDuring( {
			phase: 'importing',
			job: {
				importerId: 'import-id',
				importerState: appStates.IMPORTING,
				importerFileType: 'playground',
				type: 'importer-type-wordpress',
				site: { ID: 123 },
				customData: { current_step: 'process_files' },
				progress: { steps: { completed: 4, total: 9 } },
			} as ImportJob,
		} );

		expect( screen.getByText( 'Moving your files...' ) ).toBeVisible();
		expect(
			screen.getByText(
				'This usually takes a few minutes. Keep this window open until your site is ready.'
			)
		).toBeVisible();
		expect( screen.queryByText( /Feel free to close this window/ ) ).not.toBeInTheDocument();
	} );

	it( 'keeps every phase on the same keep-this-window-open screen', async () => {
		await renderDuring( { phase: 'uploading', percent: 40 } );

		expect(
			screen.getByText(
				'This usually takes a few minutes. Keep this window open until your site is ready.'
			)
		).toBeVisible();
	} );

	it.each( [
		[ 'a site launch', undefined ],
		[ 'a WooCommerce publish launch', STORE_SEARCH ],
	] )( 'hands %s back to its flow when the import finishes', async ( _name, search ) => {
		importPlaygroundSiteMock.mockResolvedValue( 'import-id' );
		const props = await renderSetupStep( search );

		expect( props.navigation.submit ).toHaveBeenCalledWith( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
		} );
	} );

	it( 'removes the sandbox plugins from a store and records store import events', async () => {
		importPlaygroundSiteMock.mockResolvedValue( 'import-id' );
		await renderSetupStep( STORE_SEARCH );

		expect( removeSandboxPlugins ).toHaveBeenCalled();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_playground_woo_import_started', {
			site_id: 123,
		} );
	} );

	it( 'keeps the sandbox plugins of any other Playground site', async () => {
		importPlaygroundSiteMock.mockResolvedValue( 'import-id' );
		await renderSetupStep();

		expect( removeSandboxPlugins ).not.toHaveBeenCalled();
	} );

	it( 'shows an error with a retry when the import fails', async () => {
		importPlaygroundSiteMock.mockRejectedValueOnce( new ImportFailureError() );
		importPlaygroundSiteMock.mockReturnValueOnce( new Promise( () => {} ) );
		await renderSetupStep();

		expect( screen.getByText( 'Your site could not be imported' ) ).toBeVisible();

		await act( async () => {
			screen.getByRole( 'button', { name: 'Try again' } ).click();
		} );

		expect( importPlaygroundSiteMock ).toHaveBeenCalledTimes( 2 );
		expect( screen.queryByText( 'Your site could not be imported' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'import_failure', new ImportFailureError() ],
		[ 'timeout', new ImportTimeoutError() ],
		[ 'unsupported_file_type', new UnsupportedExportError( 'content' ) ],
	] )( 'records a %s failure', async ( reason, error ) => {
		importPlaygroundSiteMock.mockRejectedValue( error );
		await renderSetupStep();

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_playground_import_failed',
			expect.objectContaining( { site_id: 123, reason } )
		);
	} );

	it( 'offers the dashboard instead of a retry when the import times out', async () => {
		importPlaygroundSiteMock.mockRejectedValue( new ImportTimeoutError() );
		await renderSetupStep();

		expect( screen.getByText( /may still finish/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Go to dashboard' } ) ).toHaveAttribute(
			'href',
			'/home/example.wordpress.com'
		);
	} );

	it( 'submits once a blueprint import finishes', async () => {
		importBlueprintMock.mockResolvedValueOnce( { importId: '1' } );
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		expect( importBlueprintMock ).toHaveBeenCalledWith( {
			blueprint: 'my-blueprint',
			siteId: 123,
		} );
		expect( importPlaygroundSiteMock ).not.toHaveBeenCalled();
		expect( props.navigation.submit ).toHaveBeenCalledWith( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
		} );
	} );

	it( 'asks before importing a blueprint into a site this browser did not create', async () => {
		window.sessionStorage.clear();
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		expect( screen.getByText( 'Import a design into your site?' ) ).toBeVisible();
		expect( importBlueprintMock ).not.toHaveBeenCalled();
		expect( props.navigation.submit ).not.toHaveBeenCalled();
	} );

	it( 'imports the blueprint once the user confirms', async () => {
		window.sessionStorage.clear();
		importBlueprintMock.mockResolvedValueOnce( { importId: '1' } );
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		await act( async () => {
			screen.getByRole( 'button', { name: 'Import design' } ).click();
		} );

		expect( importBlueprintMock ).toHaveBeenCalledWith( {
			blueprint: 'my-blueprint',
			siteId: 123,
		} );
		expect( props.navigation.submit ).toHaveBeenCalledWith( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
		} );
	} );

	it( 'shows an error with a retry when a blueprint import fails', async () => {
		importBlueprintMock.mockRejectedValueOnce( new Error( 'nope' ) );
		importBlueprintMock.mockReturnValueOnce( new Promise( () => {} ) );
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		expect( screen.getByText( 'Your site could not be imported' ) ).toBeVisible();
		expect( screen.getByText( /while setting up your site/ ) ).toBeVisible();
		expect( props.navigation.submit ).not.toHaveBeenCalled();
		expect( importBlueprintMock ).toHaveBeenCalledTimes( 1 );

		await act( async () => {
			screen.getByRole( 'button', { name: 'Try again' } ).click();
		} );

		expect( importBlueprintMock ).toHaveBeenCalledTimes( 2 );
		expect( importPlaygroundSiteMock ).not.toHaveBeenCalled();
		expect( screen.queryByText( 'Your site could not be imported' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Loading your Playground site...' ) ).toBeVisible();
	} );

	it( 'records a failed blueprint import', async () => {
		importBlueprintMock.mockRejectedValueOnce( new Error( 'nope' ) );
		await renderSetupStep( BLUEPRINT_SEARCH );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_playground_blueprint_import_failed',
			{ site_id: 123, blueprint: 'my-blueprint', error_message: 'nope' }
		);
	} );

	it( 'starts a blueprint import once even when the flow re-renders with a new submit', async () => {
		importBlueprintMock.mockReturnValueOnce( new Promise( () => {} ) );
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		await props.rerender( { ...props, navigation: { ...props.navigation, submit: vi.fn() } } );

		expect( importBlueprintMock ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'starts a blueprint import once even when the site slug changes after the site loads', async () => {
		let finishImport: ( value: unknown ) => void = () => {};
		importBlueprintMock.mockReturnValueOnce(
			new Promise( ( resolve ) => ( finishImport = resolve ) )
		);
		const props = await renderSetupStep( BLUEPRINT_SEARCH );

		mockSiteData.siteSlug = 'example.com';
		await props.rerender( props );
		await act( async () => finishImport( { importId: '1' } ) );

		expect( importBlueprintMock ).toHaveBeenCalledTimes( 1 );
		expect( props.navigation.submit ).toHaveBeenCalledWith( {
			siteSlug: 'example.com',
			siteId: 123,
		} );
	} );

	it( 'offers only the dashboard when the saved Playground is gone', async () => {
		await renderSetupStep( 'siteSlug=example.wordpress.com' );

		expect( screen.getByText( /could not be found in this browser/ ) ).toBeVisible();
		expect( importPlaygroundSiteMock ).not.toHaveBeenCalled();
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Go to dashboard' } ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_playground_import_failed', {
			site_id: 123,
			reason: 'playground_not_found',
		} );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_playground_import_started',
			expect.anything()
		);
	} );

	it( 'does not upload a blank Playground that the boot created under the requested id', async () => {
		mockBoot.isNewPlayground = true;
		await renderSetupStep();

		expect( screen.getByText( /could not be found in this browser/ ) ).toBeVisible();
		expect( importPlaygroundSiteMock ).not.toHaveBeenCalled();
	} );

	it( 'offers only the dashboard when the upload is not a Playground export', async () => {
		importPlaygroundSiteMock.mockRejectedValue( new UnsupportedExportError( 'content' ) );
		await renderSetupStep();

		expect( screen.getByText( /did not recognize this Playground site/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Go to dashboard' } ) ).toBeVisible();
	} );
} );
