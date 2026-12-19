/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { act, render, renderHook, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { logBuildWowEvent, requestBuildWowSite } from 'calypso/landing/stepper/utils/build-wow';
import { fetchAnonymousBuildWowStatus, pollForBuildWowStatus } from '../build-status-poller';
import { getBuildWowApiOverride } from '../poller';
import { startStepTimer, useSiteGeneration } from '../use-site-generation';
import { SiteGenerationView } from '../view';

vi.mock( '../build-status-poller', async () => ( {
	...( await vi.importActual< typeof import( '../build-status-poller' ) >(
		'../build-status-poller'
	) ),
	pollForBuildWowStatus: vi.fn( () => vi.fn() ),
} ) );

vi.mock( '../poller', async () => ( {
	...( await vi.importActual< typeof import( '../poller' ) >( '../poller' ) ),
	getBuildWowApiOverride: vi.fn( () => null ),
} ) );

const { requestPreviewBuildMock, actualIsPreviewBuildStarted } = await vi.hoisted( async () => {
	const actual = await vi.importActual<
		typeof import( 'calypso/landing/stepper/utils/build-wow' )
	>( 'calypso/landing/stepper/utils/build-wow' );
	return {
		requestPreviewBuildMock: vi.fn(),
		actualIsPreviewBuildStarted: actual.isPreviewBuildStarted,
	};
} );

vi.mock( 'calypso/landing/stepper/utils/build-wow', () => ( {
	logBuildWowEvent: vi.fn(),
	requestBuildWowSite: vi.fn(),
	isPreviewBuildStarted: actualIsPreviewBuildStarted,
	requestPreviewBuild: requestPreviewBuildMock,
} ) );

const statusPollMock = pollForBuildWowStatus as Mock;
const logMock = logBuildWowEvent as Mock;
const requestBuildWowSiteMock = requestBuildWowSite as Mock;

const STEPS = [
	{ id: 'preparing', label: 'Preparing your site' },
	{ id: 'designing', label: 'Creating your design' },
	{ id: 'building', label: 'Building your pages' },
	{ id: 'images', label: 'Adding your images' },
	{ id: 'polishing', label: 'Polishing your site' },
	{ id: 'publishing', label: 'Doing final checks' },
];

// A server checklist in the shape big_sky_build_wow_status_ui_steps() emits.
const SERVER_STEPS = ( activeIndex: number ) =>
	[
		{ id: 'prepare', label: 'Preparing your site' },
		{ id: 'design', label: 'Creating your design' },
		{ id: 'pages', label: 'Building your pages' },
		{ id: 'images', label: 'Adding your images' },
		{ id: 'polish', label: 'Polishing your site' },
		{ id: 'publish', label: 'Doing final checks' },
	].map( ( step, index ) => {
		let state = 'pending';
		if ( index < activeIndex ) {
			state = 'done';
		} else if ( index === activeIndex ) {
			state = 'active';
		}
		return { ...step, state };
	} );

describe( 'useSiteGeneration', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		statusPollMock.mockClear();
		statusPollMock.mockReturnValue( vi.fn() );
		logMock.mockClear();
		requestBuildWowSiteMock.mockReset();
		requestBuildWowSiteMock.mockResolvedValue( {} );
		requestPreviewBuildMock.mockReset();
		window.sessionStorage.clear();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	it( 'fails with missing-parameters when the site identifier is absent', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: null,
				steps: STEPS,
			} )
		);

		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'missing-parameters' );
		expect( statusPollMock ).not.toHaveBeenCalled();
	} );

	it.each( [ undefined, '', 'not a URL', 'data:text/html,untrusted' ] )(
		'offers recovery when the API destination is %o',
		( siteEditorUrl ) => {
			const { result } = renderHook( () =>
				useSiteGeneration( { siteIdentifier: '123', specId: 'spec-1', steps: STEPS } )
			);
			expect( result.current.status ).toBe( 'working' );
			expect( statusPollMock ).toHaveBeenCalledTimes( 1 );

			act( () =>
				statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
					build_status: 'live',
					site_editor_url: siteEditorUrl,
				} )
			);
			expect( result.current.failureReason ).toBe( 'editor-unavailable' );
			expect( result.current.retryBuild ).toBeNull();
			expect( requestBuildWowSiteMock ).not.toHaveBeenCalled();
			act( () => vi.advanceTimersByTime( 30 * 60 * 1000 ) );
			expect( result.current.failureReason ).toBe( 'editor-unavailable' );
		}
	);

	it( 'polls while working and fails with timed-out after the generation deadline', () => {
		const stopStatusPolling = vi.fn();
		statusPollMock.mockReturnValue( stopStatusPolling );

		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		expect( result.current.status ).toBe( 'working' );
		expect( statusPollMock ).toHaveBeenCalledTimes( 1 );

		act( () => {
			vi.advanceTimersByTime( 30 * 60 * 1000 );
		} );

		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'timed-out' );
		expect( stopStatusPolling ).toHaveBeenCalled();
	} );

	it( 'gives up on a DSL build after 5 minutes', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				graph: 'dsl',
				steps: STEPS,
			} )
		);

		act( () => {
			vi.advanceTimersByTime( 5 * 60 * 1000 - 1 );
		} );
		expect( result.current.status ).toBe( 'working' );

		act( () => {
			vi.advanceTimersByTime( 1 );
		} );
		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'timed-out' );
	} );

	it( 'keeps waiting past 5 minutes on other graphs', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				graph: 'blocks-first',
				steps: STEPS,
			} )
		);

		act( () => {
			vi.advanceTimersByTime( 5 * 60 * 1000 );
		} );
		expect( result.current.status ).toBe( 'working' );
	} );

	it( 'shows the calm fallback when the backend reports a failed build without UI', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		const { onFailed } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onFailed( 'failed:build_wow_theme_activation_failed' );
		} );

		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'timed-out' );
		expect( logMock ).toHaveBeenCalledWith( 'site_generation_failed', {
			status: 'failed:build_wow_theme_activation_failed',
			site_identifier: '123',
		} );
	} );

	it( 'preserves source when redirecting to the custom domain returned by the API', () => {
		renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				source: 'sites-dashboard',
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				site_editor_url: 'https://custom-domain.com/wp-admin/site-editor.php',
			} );
		} );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://custom-domain.com/wp-admin/site-editor.php?source=sites-dashboard'
		);
	} );

	it( 'redirects to the generated page with the separately supplied source', () => {
		renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				source: 'dashboard',
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				site_editor_url:
					'https://example.wordpress.com/wp-admin/site-editor.php?easy-mode=true&p=%2Fpage%2F12&canvas=edit',
			} );
		} );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://example.wordpress.com/wp-admin/site-editor.php?easy-mode=true&p=%2Fpage%2F12&canvas=edit&source=dashboard'
		);
	} );

	it( 'stays on the wait screen when a local status server reports the build live', () => {
		( getBuildWowApiOverride as Mock ).mockReturnValueOnce( 'http://127.0.0.1:4001/api/calypso' );

		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: 'amber-brook',
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( { build_status: 'live' } );
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
		expect( result.current.status ).toBe( 'working' );
		expect( result.current.isComplete ).toBe( true );
		expect( result.current.isOpeningEditor ).toBe( false );
		expect( result.current.failureReason ).toBeUndefined();
	} );

	it( 'does not time out after a local status server reports the build live', () => {
		vi.useFakeTimers();
		( getBuildWowApiOverride as Mock ).mockReturnValueOnce( 'http://127.0.0.1:4001/api/calypso' );

		try {
			const { result } = renderHook( () =>
				useSiteGeneration( {
					siteIdentifier: 'amber-brook',
					graph: 'dsl',
					steps: STEPS,
				} )
			);

			const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
			act( () => {
				onReady( { build_status: 'live' } );
			} );
			act( () => {
				vi.advanceTimersByTime( 31 * 60 * 1000 );
			} );

			expect( result.current.status ).toBe( 'working' );
			expect( result.current.isComplete ).toBe( true );
			expect( result.current.isOpeningEditor ).toBe( false );
			expect( result.current.failureReason ).toBeUndefined();
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'still times out a build that never reports ready', () => {
		vi.useFakeTimers();

		try {
			const { result } = renderHook( () =>
				useSiteGeneration( {
					siteIdentifier: 'amber-brook',
					graph: 'dsl',
					steps: STEPS,
				} )
			);

			act( () => {
				vi.advanceTimersByTime( 5 * 60 * 1000 + 1 );
			} );

			expect( result.current.status ).toBe( 'failed' );
			expect( result.current.failureReason ).toBe( 'timed-out' );
		} finally {
			vi.useRealTimers();
		}
	} );

	describe( 'completion presentation', () => {
		const response = {
			build_status: 'live',
			site_editor_url: 'https://example.wordpress.com/wp-admin/site-editor.php',
		};

		it( 'shows authoritative completion then redirects within a fixed bound', () => {
			const { result } = renderHook( () =>
				useSiteGeneration( {
					siteIdentifier: '123',
					steps: STEPS,
					completionDelayMs: 10000,
				} )
			);
			act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onReady( response ) );
			expect( result.current.isComplete ).toBe( true );
			expect( result.current.hostState ).toBe( 'ready' );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
			act( () => vi.advanceTimersByTime( 2599 ) );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
			act( () => vi.advanceTimersByTime( 1 ) );
			expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
			act( () => vi.advanceTimersByTime( 30 * 60 * 1000 ) );
			expect( result.current.failureReason ).toBeUndefined();
		} );

		it( 'uses the latest preview eligibility without restarting status polling', () => {
			const { rerender } = renderHook(
				( { delay } ) =>
					useSiteGeneration( {
						siteIdentifier: '123',
						steps: STEPS,
						completionDelayMs: delay,
					} ),
				{ initialProps: { delay: 0 } }
			);
			rerender( { delay: 2600 } );
			expect( statusPollMock ).toHaveBeenCalledTimes( 1 );
			act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onReady( response ) );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
			act( () => vi.advanceTimersByTime( 2600 ) );
			expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
		} );

		it.each( [
			[ true, false ],
			[ false, false ],
			[ true, true ],
			[ false, true ],
		] )(
			'keeps stream identity when terminal metadata is omitted: %s, local feed: %s',
			( omitStream, isLocal ) => {
				( getBuildWowApiOverride as Mock ).mockReturnValueOnce(
					isLocal ? 'http://calypso.localhost:4001/api/calypso' : null
				);
				const { result } = renderHook( () =>
					useSiteGeneration( {
						siteIdentifier: '123',
						steps: STEPS,
						completionDelayMs: 2600,
					} )
				);
				const info = {
					protocol: 1,
					blogId: 123,
					runId: 'run-1',
					capabilities: [ 'preview:dsl-html' ],
					eventsUrl: 'https://public-api.wordpress.com/events',
					snapshotUrl: 'https://public-api.wordpress.com/snapshot',
				};
				const callbacks = statusPollMock.mock.calls[ 0 ][ 0 ];
				act( () => callbacks.onStream( info ) );
				act( () => callbacks.onStream( { ...info, capabilities: [ ...info.capabilities ] } ) );
				expect( result.current.streamInfo ).toBe( info );
				act( () => {
					callbacks.onStream( omitStream ? null : { ...info } );
					callbacks.onReady( response );
				} );
				expect( result.current.streamInfo ).toBe( info );
				expect( result.current.isComplete ).toBe( true );
				act( () => vi.advanceTimersByTime( 3000 ) );
				expect( browserLocation.assign ).toHaveBeenCalledTimes( isLocal ? 0 : 1 );
			}
		);

		it( 'skips completion motion when the document is hidden', () => {
			const hidden = vi.spyOn( document, 'hidden', 'get' ).mockReturnValue( true );
			try {
				renderHook( () =>
					useSiteGeneration( { siteIdentifier: '123', steps: STEPS, completionDelayMs: 2600 } )
				);
				act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onReady( response ) );
				expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
			} finally {
				hidden.mockRestore();
			}
		} );

		it( 'cancels the pending redirect on unmount', () => {
			const { unmount } = renderHook( () =>
				useSiteGeneration( {
					siteIdentifier: '123',
					steps: STEPS,
					completionDelayMs: 2600,
				} )
			);
			act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onReady( response ) );
			unmount();
			act( () => vi.advanceTimersByTime( 3000 ) );
			expect( browserLocation.assign ).not.toHaveBeenCalled();
		} );
	} );

	it( 'starts on the fallback checklist until the server checklist arrives', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		expect( result.current.steps.map( ( step ) => step.status ) ).toEqual( [
			'active',
			'idle',
			'idle',
			'idle',
			'idle',
			'idle',
		] );
		expect( result.current.steps[ 0 ].label ).toBe( 'Preparing your site' );
		expect( result.current.steps[ 0 ].startedAt ).toEqual( expect.any( Number ) );
	} );

	it( 'renders the server checklist verbatim once it arrives', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		const { onUpdate } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onUpdate( { state: 'generating', steps: SERVER_STEPS( 2 ) } );
		} );

		expect( result.current.steps.map( ( step ) => step.status ) ).toEqual( [
			'done',
			'done',
			'active',
			'idle',
			'idle',
			'idle',
		] );
		expect( result.current.steps[ 2 ].id ).toBe( 'pages' );

		// Later polls keep replacing the checklist — the server owns it.
		act( () => {
			onUpdate( { state: 'finishing', steps: SERVER_STEPS( 4 ) } );
		} );
		expect( result.current.steps[ 4 ].status ).toBe( 'active' );
	} );

	it( 'keeps the active step start time until the server advances', () => {
		vi.setSystemTime( 1723032220000 );
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		const { onUpdate } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => onUpdate( { state: 'generating', steps: SERVER_STEPS( 2 ) } ) );
		expect( result.current.steps[ 2 ].startedAt ).toBe( 1723032220000 );

		act( () => {
			vi.advanceTimersByTime( 10000 );
			onUpdate( { state: 'generating', steps: SERVER_STEPS( 2 ) } );
		} );
		expect( result.current.steps[ 2 ].startedAt ).toBe( 1723032220000 );

		act( () => onUpdate( { state: 'generating', steps: SERVER_STEPS( 3 ) } ) );
		expect( result.current.steps[ 3 ].startedAt ).toBe( 1723032230000 );
	} );

	it( 'restores the active step timer after a reload', () => {
		vi.setSystemTime( 1723032220000 );
		const firstRender = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onUpdate( {
				state: 'generating',
				steps: SERVER_STEPS( 2 ),
			} );
		} );
		expect( firstRender.result.current.steps[ 2 ].startedAt ).toBe( 1723032220000 );

		firstRender.unmount();
		vi.advanceTimersByTime( 12000 );

		const secondRender = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);
		act( () => {
			statusPollMock.mock.calls[ 1 ][ 0 ].onUpdate( {
				state: 'generating',
				steps: SERVER_STEPS( 2 ),
			} );
		} );

		expect( secondRender.result.current.steps[ 2 ].startedAt ).toBe( 1723032220000 );
	} );

	it( 'continues a first step that started before the screen opened', () => {
		vi.setSystemTime( 1723032220000 );
		startStepTimer( '123', STEPS[ 0 ].id, 1723032200000 );
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		expect( result.current.steps[ 0 ].startedAt ).toBe( 1723032200000 );
	} );

	it( 'starts the next observed step at zero', () => {
		vi.setSystemTime( 1723032220000 );
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		const { onUpdate } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onUpdate( {
				state: 'generating',
				steps: SERVER_STEPS( 2 ),
			} );
		} );

		vi.advanceTimersByTime( 12000 );
		act( () => {
			onUpdate( {
				state: 'generating',
				steps: SERVER_STEPS( 3 ),
			} );
		} );

		expect( result.current.steps[ 3 ].startedAt ).toBe( 1723032232000 );
	} );

	it( 'keeps the fallback checklist when a response carries no usable steps', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);

		const { onUpdate } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onUpdate( { state: 'queued', steps: [] } );
			onUpdate( { state: 'queued' } );
		} );

		expect( result.current.steps ).toHaveLength( STEPS.length );
		expect( result.current.steps[ 0 ].status ).toBe( 'active' );
	} );

	it( 'surfaces a server build failure with its copy and a retry affordance', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				steps: STEPS,
			} )
		);

		const { onFailed } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
				label: 'We couldn’t finish building your site',
				detail: 'You can start the build again right away.',
			} );
		} );

		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'build-failed' );
		expect( result.current.failureLabel ).toBe( 'We couldn’t finish building your site' );
		expect( result.current.failureDetail ).toBe( 'You can start the build again right away.' );
		expect( result.current.retryBuild ).not.toBeNull();
	} );

	it( 'offers no retry without a specId, or when the server withholds can_retry', () => {
		const { result: withoutSpec } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				steps: STEPS,
			} )
		);
		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );
		expect( withoutSpec.current.failureReason ).toBe( 'build-failed' );
		expect( withoutSpec.current.retryBuild ).toBeNull();

		const { result: withoutRetry } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				steps: STEPS,
			} )
		);
		act( () => {
			statusPollMock.mock.calls[ 1 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: false,
			} );
		} );
		expect( withoutRetry.current.failureReason ).toBe( 'build-failed' );
		expect( withoutRetry.current.retryBuild ).toBeNull();
	} );

	it( 'continues the picked design candidate when retryBuild is called', async () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				graph: 'dsl',
				designCandidate: '2',
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );
		await act( async () => {
			result.current.retryBuild?.();
		} );

		expect( requestBuildWowSiteMock ).toHaveBeenCalledWith(
			'123',
			'spec-1',
			'dsl',
			undefined,
			'2'
		);
	} );

	it( 're-queues the build and resumes polling when retryBuild is called', async () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );
		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onUpdate?.( {
				state: 'failed',
				steps: SERVER_STEPS( 3 ),
			} );
		} );
		expect( result.current.status ).toBe( 'failed' );

		await act( async () => {
			result.current.retryBuild?.();
		} );

		expect( requestBuildWowSiteMock ).toHaveBeenCalledWith(
			'123',
			'spec-1',
			undefined,
			undefined,
			undefined
		);
		expect( logMock ).toHaveBeenCalledWith( 'site_generation_retry_requested', {
			site_identifier: '123',
			spec_id: 'spec-1',
		} );
		expect( result.current.status ).toBe( 'working' );
		expect( result.current.retryBuild ).toBeNull();
		expect( statusPollMock ).toHaveBeenCalledTimes( 2 );
		expect( result.current.steps[ 0 ].label ).toBe( 'Preparing your site' );
		expect( result.current.steps.map( ( step ) => step.status ) ).toEqual( [
			'active',
			'idle',
			'idle',
			'idle',
			'idle',
			'idle',
		] );
	} );

	it( 'stays on the failure screen and logs when the retry request fails', async () => {
		requestBuildWowSiteMock.mockRejectedValue( new Error( 'boom' ) );
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );

		await act( async () => {
			result.current.retryBuild?.();
		} );

		expect( result.current.status ).toBe( 'failed' );
		expect( result.current.failureReason ).toBe( 'build-failed' );
		expect( result.current.retryBuild ).not.toBeNull();
		expect( result.current.isRetryingBuild ).toBe( false );
		expect( logMock ).toHaveBeenCalledWith( 'site_generation_retry_failed', {
			site_identifier: '123',
			spec_id: 'spec-1',
			error: 'boom',
		} );
		expect( statusPollMock ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'never downgrades a server failure verdict to timed-out', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '123',
				specId: 'spec-1',
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );
		act( () => {
			vi.advanceTimersByTime( 30 * 60 * 1000 );
		} );

		expect( result.current.failureReason ).toBe( 'build-failed' );
	} );

	it( 'goes to the preview page when the status carries a preview_url', () => {
		renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				isPreview: true,
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				preview_url: 'https://example.wordpress.com/?share=abc123',
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
		const destination = new URL( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] );
		expect( destination.href ).toBe( 'https://example.wordpress.com/?share=abc123' );
		expect( destination.searchParams.get( 'share' ) ).toBe( 'abc123' );
	} );

	it.each( [
		// eslint-disable-next-line no-script-url
		'javascript:alert(1)',
		'data:text/html,x',
		'not a URL',
		'http://evil.example/',
	] )( 'never goes to an unsafe preview_url: %s', ( unsafeUrl ) => {
		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				isPreview: true,
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				preview_url: unsafeUrl,
			} );
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
		expect( result.current.failureReason ).toBe( 'editor-unavailable' );
	} );

	it.each( [
		// eslint-disable-next-line no-script-url
		'javascript:alert(1)',
		'data:text/html,x',
		'not a URL',
		'http://evil.example/',
	] )( 'falls back to the editor for an invalid preview_url: %s', ( unsafeUrl ) => {
		renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				source: 'sites-dashboard',
				isPreview: true,
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				preview_url: unsafeUrl,
				site_editor_url: 'https://custom-domain.com/wp-admin/site-editor.php',
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://custom-domain.com/wp-admin/site-editor.php?source=sites-dashboard'
		);
	} );

	it( 'stays on the wait screen for a local build even with a preview_url', () => {
		( getBuildWowApiOverride as Mock ).mockReturnValueOnce( 'http://127.0.0.1:4001/api/calypso' );

		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: 'amber-brook',
				isPreview: true,
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				preview_url: 'https://example.wordpress.com/?share=abc123',
			} );
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
		expect( result.current.status ).toBe( 'working' );
		expect( result.current.isComplete ).toBe( true );
		expect( result.current.isOpeningEditor ).toBe( false );
		expect( result.current.failureReason ).toBeUndefined();
	} );

	it( 'starts the preview build again on retry', async () => {
		requestPreviewBuildMock.mockResolvedValue( {
			blog_id: 9001,
			site_slug: 'retry9001.wordpress.com',
			state: 'building',
			reason_code: '',
		} );

		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				specId: 'spec-1',
				graph: 'dsl',
				designCandidate: '2',
				ref: 'site-card',
				source: 'site-overview',
				isPreview: true,
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );

		await act( async () => {
			result.current.retryBuild?.();
		} );

		expect( requestPreviewBuildMock ).toHaveBeenCalledTimes( 1 );
		expect( requestPreviewBuildMock ).toHaveBeenCalledWith( 'spec-1', 'dsl', '2' );
		expect( requestBuildWowSiteMock ).not.toHaveBeenCalled();
		expect( browserLocation.replace ).toHaveBeenCalledTimes( 1 );

		const redirect = new URL(
			vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ],
			'https://wordpress.com'
		);
		expect( redirect.pathname ).toBe( '/setup/ai-site-builder-spec/site-generation' );
		expect( redirect.searchParams.get( 'build_wow' ) ).toBe( '1' );
		expect( redirect.searchParams.get( 'siteId' ) ).toBe( '9001' );
		expect( redirect.searchParams.get( 'siteSlug' ) ).toBe( 'retry9001.wordpress.com' );
		expect( redirect.searchParams.get( 'specId' ) ).toBe( 'spec-1' );
		expect( redirect.searchParams.get( 'graph' ) ).toBe( 'dsl' );
		expect( redirect.searchParams.get( 'designCandidate' ) ).toBe( '2' );
		expect( redirect.searchParams.get( 'ref' ) ).toBe( 'site-card' );
		expect( redirect.searchParams.get( 'source' ) ).toBe( 'site-overview' );
		expect( redirect.searchParams.get( 'preview' ) ).toBe( '1' );
	} );

	it( 'sends one preview build for a repeated retry', async () => {
		requestPreviewBuildMock.mockResolvedValue( {
			blog_id: 9001,
			site_slug: 'retry9001.wordpress.com',
			state: 'building',
			reason_code: '',
		} );

		const { result } = renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				specId: 'spec-1',
				isPreview: true,
				steps: STEPS,
			} )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onFailed( 'failed:generation_failed', {
				state: 'failed',
				can_retry: true,
			} );
		} );

		await act( async () => {
			result.current.retryBuild?.();
		} );
		expect( result.current.isRetryingBuild ).toBe( true );

		await act( async () => {
			result.current.retryBuild?.();
		} );

		expect( requestPreviewBuildMock ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.replace ).toHaveBeenCalledTimes( 1 );
	} );

	const shareUrl = 'https://example.wordpress.com/?share=abc123';
	const editorUrl = 'https://custom-domain.com/wp-admin/site-editor.php';
	const editorDestination = editorUrl + '?source=sites-dashboard';
	const editorMessage = 'Your site is ready. Opening your editor…';

	it( 'opens the starter homepage without adding editor parameters', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( { siteIdentifier: '4242', source: 'sites-dashboard', steps: STEPS } )
		);
		const homeUrl = 'https://example.wpcomstaging.com/';

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
				build_status: 'live',
				starter_home_url: homeUrl,
				site_editor_url: editorUrl,
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( homeUrl );
		expect( result.current.isOpeningEditor ).toBe( false );
	} );

	it( 'opens the preview for a visitor without an account, reading its status with the claim', () => {
		const homeUrl = 'https://example.wpcomstaging.com/?share=abc';
		renderHook( () =>
			useSiteGeneration( { siteIdentifier: '4242', isAnonymous: true, steps: STEPS } )
		);

		expect( statusPollMock.mock.calls[ 0 ][ 0 ].fetchStatus ).toBe( fetchAnonymousBuildWowStatus );
		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
				build_status: 'live',
				starter_home_url: homeUrl,
				claim_url: 'https://wordpress.com/checkout/preview-claim/4242',
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( homeUrl );
	} );

	it.each( [
		[ 'no preview link', '' ],
		[ 'a preview link without https', 'http://example.wpcomstaging.com/' ],
	] )( 'sends a visitor without an account to keep the site given %s', ( _label, homeUrl ) => {
		const claimUrl = 'https://wordpress.com/checkout/preview-claim/4242';
		renderHook( () =>
			useSiteGeneration( { siteIdentifier: '4242', isAnonymous: true, steps: STEPS } )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
				build_status: 'live',
				starter_home_url: homeUrl,
				claim_url: claimUrl,
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledExactlyOnceWith( claimUrl );
	} );

	it( 'keeps one feed for a visitor without an account while each poll brings a new token', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( { siteIdentifier: '4242', isAnonymous: true, steps: STEPS } )
		);
		const feed = {
			protocol: 1,
			blogId: 4242,
			runId: 'run-1',
			capabilities: [],
			eventsUrl: 'https://public-api.wordpress.com/wpcom/v2/sites/4242/big-sky/build-wow/events',
			snapshotUrl:
				'https://public-api.wordpress.com/wpcom/v2/sites/4242/big-sky/build-wow/snapshot',
		};

		act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onStream( { ...feed, token: 'first' } ) );
		const firstFeed = result.current.streamInfo;
		act( () => statusPollMock.mock.calls[ 0 ][ 0 ].onStream( { ...feed, token: 'second' } ) );

		expect( result.current.streamInfo ).toBe( firstFeed );
		expect( result.current.streamToken ).toBe( 'second' );
	} );

	it.each( [
		[ 'no claim link', undefined ],
		[ 'a claim link off WordPress.com', 'https://example.com/checkout/preview-claim/4242' ],
		[ 'a claim link without https', 'http://wordpress.com/checkout/preview-claim/4242' ],
	] )(
		'offers recovery instead of opening the site for a visitor without an account without a preview link, given %s',
		( _label, claimUrl ) => {
			const { result } = renderHook( () =>
				useSiteGeneration( { siteIdentifier: '4242', isAnonymous: true, steps: STEPS } )
			);

			act( () => {
				statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
					build_status: 'live',
					starter_home_url: '',
					claim_url: claimUrl,
				} );
			} );

			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( result.current.failureReason ).toBe( 'home-unavailable' );
		}
	);

	it( 'offers recovery instead of opening the editor for an invalid starter homepage', () => {
		const { result } = renderHook( () =>
			useSiteGeneration( { siteIdentifier: '4242', steps: STEPS } )
		);

		act( () => {
			statusPollMock.mock.calls[ 0 ][ 0 ].onReady( {
				build_status: 'live',
				starter_home_url: 'http://example.com/',
				site_editor_url: editorUrl,
			} );
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
		expect( result.current.failureReason ).toBe( 'home-unavailable' );
	} );

	it.each( [
		[ true, shareUrl, shareUrl, 'Your site is ready.' ],
		[ false, shareUrl, editorDestination, editorMessage ],
		[ true, undefined, editorDestination, editorMessage ],
	] as const )(
		'shows the completion message for the selected destination (preview=%s, share=%s)',
		( isPreview, previewUrl, expectedUrl, message ) => {
			const { result } = renderHook( () =>
				useSiteGeneration( {
					siteIdentifier: '4242',
					source: 'sites-dashboard',
					isPreview,
					steps: STEPS,
				} )
			);

			const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
			act( () => {
				onReady( {
					build_status: 'live',
					preview_url: previewUrl,
					site_editor_url: editorUrl,
				} );
			} );

			render( <SiteGenerationView state={ result.current } onReload={ vi.fn() } /> );
			expect( screen.getByText( message ) ).toBeVisible();
			expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
			expect( browserLocation.assign ).toHaveBeenCalledWith( expectedUrl );
		}
	);

	it( 'goes to the preview page over the editor when both are valid', () => {
		renderHook( () =>
			useSiteGeneration( {
				siteIdentifier: '4242',
				isPreview: true,
				steps: STEPS,
			} )
		);

		const { onReady } = statusPollMock.mock.calls[ 0 ][ 0 ];
		act( () => {
			onReady( {
				build_status: 'live',
				preview_url: 'https://example.wordpress.com/?share=abc123',
				site_editor_url: 'https://custom-domain.com/wp-admin/site-editor.php',
			} );
		} );

		expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://example.wordpress.com/?share=abc123'
		);
	} );
} );
