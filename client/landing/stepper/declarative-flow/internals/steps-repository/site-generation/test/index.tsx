/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { pollForBuildWowStatus } from '../build-status-poller';
import SiteGeneration from '../index';
import { useBuildWowStream } from '../stream/use-build-wow-stream';
import { useSiteGeneration } from '../use-site-generation';
import { SiteGenerationView } from '../view';
import type { SiteGenerationState } from '../use-site-generation';

let mockState: SiteGenerationState;

vi.mock( '@automattic/calypso-config', () => ( {
	default: Object.assign( vi.fn(), { isEnabled: vi.fn() } ),
} ) );

let mockIsAutomattician = false;
let mockIsAutomatticianLoading = false;
vi.mock( 'calypso/landing/stepper/hooks/use-design-candidates-enabled', () => ( {
	useDesignCandidatesEnabled: ( requested: boolean ) => ( {
		isEnabled:
			config.isEnabled( 'site-spec/design-candidates' ) || ( requested && mockIsAutomattician ),
		isLoading: requested && mockIsAutomatticianLoading,
	} ),
} ) );

vi.mock( 'i18n-calypso', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		useTranslate: () => ( text: string ) => text,
	} )
);

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

vi.mock( '../use-site-generation', () => ( {
	useSiteGeneration: vi.fn( () => mockState ),
} ) );

vi.mock( '../build-status-poller', () => ( {
	pollForBuildWowStatus: vi.fn( () => vi.fn() ),
} ) );

vi.mock( '../stream/use-build-wow-stream', () => ( {
	useBuildWowStream: vi.fn( () => null ),
} ) );

vi.mock( '../view', () => ( {
	SiteGenerationView: vi.fn( ( { onReload }: { onReload: () => void } ) => (
		<button onClick={ onReload }>Recover</button>
	) ),
} ) );

describe( 'SiteGeneration recovery', () => {
	const navigation = { submit: vi.fn() };
	const useSiteGenerationMock = useSiteGeneration as Mock;

	beforeEach( () => {
		vi.clearAllMocks();
		mockIsAutomattician = false;
		mockIsAutomatticianLoading = false;
		vi.mocked( config.isEnabled ).mockImplementation(
			( flag ) => flag === 'site-spec/build-wow-streaming'
		);
		useSiteGenerationMock.mockImplementation( () => mockState );
		mockState = {
			status: 'failed',
			failureReason: 'build-failed',
			steps: [],
			retryBuild: null,
			isRetryingBuild: false,
		};
		window.history.replaceState(
			null,
			'',
			'/?build_wow=1&siteId=123&siteSlug=example.wordpress.com&specId=spec-1&editorUrl=https%3A%2F%2Fexample.wordpress.com%2Fwp-admin%2Fadmin.php%3Fpage%3Deasy-site-editor&ref=site-card&source=site-overview'
		);
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'reload' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
		vi.restoreAllMocks();
	} );

	const renderStep = () =>
		render(
			<SiteGeneration
				flow="ai-site-builder-spec"
				navigation={ navigation }
				stepName="site-generation"
			/>
		);

	it.each( [
		'',
		'https://evil.example/wp-admin/site-editor.php?spec_id=untrusted',
		'https://old-domain.com/wp-admin/site-editor.php?source=old-source',
		// eslint-disable-next-line no-script-url
		'javascript:alert(1)',
	] )(
		'uses the API destination and ignores an old editorUrl parameter: %s',
		async ( editorUrl ) => {
			const query = new URLSearchParams( {
				siteSlug: 'example.wordpress.com',
				source: 'sites-dashboard',
			} );
			if ( editorUrl ) {
				query.set( 'editorUrl', editorUrl );
			}
			window.history.replaceState( null, '', `?${ query }` );
			useSiteGenerationMock.mockImplementation(
				(
					await vi.importActual< typeof import( '../use-site-generation' ) >(
						'../use-site-generation'
					)
				).useSiteGeneration
			);
			renderStep();

			const statusPollMock = pollForBuildWowStatus as Mock;
			expect( statusPollMock ).toHaveBeenCalledTimes( 1 );
			expect( statusPollMock.mock.calls[ 0 ][ 0 ].siteIdentifier ).toBe( 'example.wordpress.com' );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
			act( () =>
				statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
					build_status: 'live',
					site_editor_url:
						'https://new-domain.com/wp-admin/site-editor.php?p=%2Fpage%2F12&canvas=edit',
				} )
			);
			expect( browserLocation.assign ).toHaveBeenCalledWith(
				'https://new-domain.com/wp-admin/site-editor.php?p=%2Fpage%2F12&canvas=edit&source=sites-dashboard'
			);
		}
	);

	it.each( [
		[ true, '2' ],
		[ false, undefined ],
	] )(
		'gives the picked design from the URL to the retry while the flag is %s',
		( flagOn, expected ) => {
			vi.mocked( config.isEnabled ).mockImplementation(
				( flag ) =>
					flag === 'site-spec/build-wow-streaming' ||
					( flagOn && flag === 'site-spec/design-candidates' )
			);
			window.history.replaceState(
				null,
				'',
				'?siteSlug=example.wordpress.com&specId=spec-1&designCandidate=2'
			);
			renderStep();

			expect( useSiteGenerationMock ).toHaveBeenCalledWith(
				expect.objectContaining( { specId: 'spec-1', designCandidate: expected } )
			);
		}
	);

	it( 'gives the picked design to the retry of an Automattician with the flag off', () => {
		mockIsAutomattician = true;
		window.history.replaceState(
			null,
			'',
			'?siteSlug=example.wordpress.com&specId=spec-1&designCandidate=3'
		);
		renderStep();

		expect( useSiteGenerationMock ).toHaveBeenCalledWith(
			expect.objectContaining( { specId: 'spec-1', designCandidate: '3' } )
		);
	} );

	it( 'keeps the picked design for the retry while the Automattician check runs', () => {
		mockIsAutomatticianLoading = true;
		window.history.replaceState(
			null,
			'',
			'?siteSlug=example.wordpress.com&specId=spec-1&designCandidate=3'
		);
		renderStep();

		expect( useSiteGenerationMock ).toHaveBeenCalledWith(
			expect.objectContaining( { specId: 'spec-1', designCandidate: '3' } )
		);
	} );

	it( 'reloads when a failed build has no server retry', () => {
		renderStep();
		fireEvent.click( screen.getByRole( 'button', { name: 'Recover' } ) );

		expect( browserLocation.reload ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'uses the same fallback step IDs as the server checklist', () => {
		renderStep();

		const { steps } = useSiteGenerationMock.mock.calls[ 0 ][ 0 ];
		expect( steps.map( ( step: { id: string } ) => step.id ) ).toEqual( [
			'prepare',
			'design',
			'pages',
			'images',
			'polish',
			'publish',
		] );
	} );

	it.each( [ true, false ] )(
		'waits for the server to advertise a stream with streaming enabled: %s',
		( enabled ) => {
			vi.mocked( config.isEnabled ).mockReturnValue( enabled );
			window.history.replaceState( null, '', '?build_wow=1&siteSlug=example.wordpress.com' );
			mockState = { ...mockState, status: 'working', streamInfo: null };
			renderStep();

			expect( SiteGenerationView ).toHaveBeenCalledWith(
				expect.objectContaining( { streamRequested: false, siteSlug: 'example.wordpress.com' } ),
				undefined
			);
			expect( useBuildWowStream ).toHaveBeenCalledWith( null, undefined );
		}
	);

	it.each( [
		[ true, '' ],
		[ false, '' ],
		[ true, '&anonymous=1' ],
	] )( 'gates a server-advertised stream with streaming enabled: %s %s', ( enabled, anonymous ) => {
		vi.mocked( config.isEnabled ).mockReturnValue( enabled );
		window.history.replaceState(
			null,
			'',
			`?build_wow=1&siteSlug=example.wordpress.com${ anonymous }`
		);
		mockState = {
			...mockState,
			status: 'working',
			streamInfo: {
				protocol: 1,
				blogId: 123,
				runId: 'run-1',
				capabilities: [ 'progress' ],
				eventsUrl: 'https://example.com/events',
				snapshotUrl: 'https://example.com/snapshot',
			},
			streamToken: 'visitor-token',
		};
		renderStep();

		expect( SiteGenerationView ).toHaveBeenCalledWith(
			expect.objectContaining( { streamRequested: enabled, siteSlug: 'example.wordpress.com' } ),
			undefined
		);
		expect( useBuildWowStream ).toHaveBeenCalledWith(
			enabled ? mockState.streamInfo : null,
			'visitor-token'
		);
	} );

	it( 'reloads when checking again after a timeout', () => {
		mockState.failureReason = 'timed-out';
		renderStep();
		fireEvent.click( screen.getByRole( 'button', { name: 'Recover' } ) );

		expect( browserLocation.reload ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'preview=1', true ],
		[ '', false ],
	] )( 'passes isPreview=%s from the URL to useSiteGeneration (%s)', ( previewParam, expected ) => {
		window.history.replaceState(
			null,
			'',
			`?build_wow=1&siteId=4242&siteSlug=stub4242.wordpress.com&specId=spec-1&ref=site-card${
				previewParam ? `&${ previewParam }` : ''
			}`
		);
		renderStep();

		expect( useSiteGenerationMock ).toHaveBeenCalledWith(
			expect.objectContaining( {
				isPreview: expected,
				ref: 'site-card',
			} )
		);
	} );
} );
