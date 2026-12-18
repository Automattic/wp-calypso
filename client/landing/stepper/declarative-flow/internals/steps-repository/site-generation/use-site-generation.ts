import { browserLocation } from '@automattic/calypso-url';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
	isPreviewBuildStarted,
	logBuildWowEvent,
	requestBuildWowSite,
	requestPreviewBuild,
} from 'calypso/landing/stepper/utils/build-wow';
import { fetchAnonymousBuildWowStatus, pollForBuildWowStatus } from './build-status-poller';
import {
	getEditorUrlFromStatus,
	getClaimUrlFromStatus,
	getPreviewUrlFromStatus,
	getSiteGenerationUrl,
} from './editor-url';
import { getBuildWowApiOverride } from './poller';
import { isStreamInfoEqual } from './stream/types';
import type { BuildWowUi } from './build-status-poller';
import type { BuildWowStreamInfo } from './stream/types';
import type { BuildWowGraph } from 'calypso/landing/stepper/utils/build-wow';

export type SiteGenerationStep = {
	id: string;
	label: string;
	status: 'idle' | 'active' | 'done';
	startedAt?: number;
};

export type SiteGenerationFailureReason =
	'missing-parameters' | 'timed-out' | 'build-failed' | 'editor-unavailable' | 'home-unavailable';

export type SiteGenerationState = {
	status: 'working' | 'failed';
	hostState?: string;
	isComplete?: boolean;
	isOpeningEditor?: boolean;
	failureReason?: SiteGenerationFailureReason;
	failureLabel?: string;
	failureDetail?: string;
	steps: SiteGenerationStep[];
	retryBuild: ( () => void ) | null;
	isRetryingBuild: boolean;
	// The live feed the status endpoint advertises for this run, while working.
	streamInfo?: BuildWowStreamInfo | null;
	// The latest token for the feed, for a visitor without an account.
	streamToken?: string | null;
};

const GENERATION_TIMEOUT_MS = 30 * 60 * 1000;
// The wait screen promises DSL builds in about 4 minutes; past 5, stop waiting.
const DSL_GENERATION_TIMEOUT_MS = 5 * 60 * 1000;
const STEP_TIMER_STORAGE_PREFIX = 'site-generation-step-timer-v1';

type GenerationFailure =
	| { reason: 'timed-out' | 'editor-unavailable' | 'home-unavailable' }
	| { reason: 'build-failed'; ui: BuildWowUi };

function getStoredObservedAt(
	siteIdentifier: string,
	stepId: string,
	firstObservedAt: number,
	now: number
): number {
	const storedObservedAt = readStepTimer( siteIdentifier, stepId, now );
	if ( storedObservedAt !== null ) {
		return storedObservedAt;
	}

	const storageKey = `${ STEP_TIMER_STORAGE_PREFIX }:${ siteIdentifier }`;
	const storedStepId = window.sessionStorage.getItem( `${ storageKey }:step` );
	const observedAt = storedStepId === null ? firstObservedAt : now;
	startStepTimer( siteIdentifier, stepId, observedAt );
	return observedAt;
}

function readStepTimer( siteIdentifier: string, stepId: string, now: number ): number | null {
	const storageKey = `${ STEP_TIMER_STORAGE_PREFIX }:${ siteIdentifier }`;
	const observedAt = Number( window.sessionStorage.getItem( `${ storageKey }:observed-at` ) );
	const isStored = window.sessionStorage.getItem( `${ storageKey }:step` ) === stepId;
	return isStored && observedAt > 0 && observedAt <= now ? observedAt : null;
}

/** Let a step's timer go on from a moment before the generation screen opened. */
export function startStepTimer( siteIdentifier: string, stepId: string, startedAt: number ): void {
	const storageKey = `${ STEP_TIMER_STORAGE_PREFIX }:${ siteIdentifier }`;
	window.sessionStorage.setItem( `${ storageKey }:step`, stepId );
	window.sessionStorage.setItem( `${ storageKey }:observed-at`, String( startedAt ) );
}

function clearStoredStepTimer( siteIdentifier: string ): void {
	const storageKey = `${ STEP_TIMER_STORAGE_PREFIX }:${ siteIdentifier }`;
	window.sessionStorage.removeItem( `${ storageKey }:step` );
	window.sessionStorage.removeItem( `${ storageKey }:observed-at` );
}

function getStepsFromServer(
	ui: BuildWowUi,
	previousSteps: SiteGenerationStep[] | null,
	siteIdentifier: string,
	fallbackStartedAt: number,
	now: number
): SiteGenerationStep[] {
	return ( ui.steps ?? [] )
		.filter( ( step ) => step.id && step.label )
		.map( ( step, index ) => {
			let status: SiteGenerationStep[ 'status' ] = 'idle';
			if ( step.state === 'done' ) {
				status = 'done';
			} else if ( step.state === 'active' ) {
				status = 'active';
			}

			let startedAt: number | undefined;
			if ( status === 'active' ) {
				const previousStartedAt = previousSteps?.find(
					( previousStep ) => previousStep.id === step.id && previousStep.status === 'active'
				)?.startedAt;
				const firstObservedAt =
					previousStartedAt ?? ( previousSteps === null && index === 0 ? fallbackStartedAt : now );
				startedAt = getStoredObservedAt( siteIdentifier, step.id as string, firstObservedAt, now );
			}

			return {
				id: step.id as string,
				label: step.label as string,
				status,
				startedAt,
			};
		} );
}

export function useSiteGeneration( {
	siteIdentifier,
	ref,
	source,
	specId,
	graph,
	designCandidate,
	isPreview = false,
	isAnonymous = false,
	completionDelayMs = 0,
	steps,
}: {
	siteIdentifier: string | null;
	ref?: string | null;
	source?: string | null;
	specId?: string | null;
	/** Graph the build was queued with, so a retry rebuilds on the same one. */
	graph?: BuildWowGraph;
	/** The design candidate the build continues, so a retry continues it too. */
	designCandidate?: string;
	isPreview?: boolean;
	/** A build on a preview held for a visitor without an account, which they keep at its claim link. */
	isAnonymous?: boolean;
	completionDelayMs?: number;
	steps: Array< Pick< SiteGenerationStep, 'id' | 'label' > >;
} ): SiteGenerationState {
	const [ serverSteps, setServerSteps ] = useState< SiteGenerationStep[] | null >( null );
	const [ fallbackStartedAt, setFallbackStartedAt ] = useState( () => {
		const now = Date.now();
		return (
			( siteIdentifier && steps[ 0 ] && readStepTimer( siteIdentifier, steps[ 0 ].id, now ) ) || now
		);
	} );
	const [ failure, setFailure ] = useState< GenerationFailure | null >( null );
	const [ buildAttempt, setBuildAttempt ] = useState( 0 );
	const [ isRetryingBuild, setIsRetryingBuild ] = useState( false );
	const [ streamInfo, setStreamInfo ] = useState< BuildWowStreamInfo | null >( null );
	const [ streamToken, setStreamToken ] = useState< string | null >( null );
	const isRetryingRef = useRef( false );
	const completionDelayRef = useRef( completionDelayMs );
	completionDelayRef.current = completionDelayMs;
	const [ hostState, setHostState ] = useState< string >();
	const [ completionTarget, setCompletionTarget ] = useState< 'editor' | 'preview' | null >( null );
	const hasRequiredParameters = Boolean( siteIdentifier );
	const generationTimeoutMs = graph === 'dsl' ? DSL_GENERATION_TIMEOUT_MS : GENERATION_TIMEOUT_MS;

	useEffect( () => {
		if ( ! siteIdentifier || failure ) {
			return;
		}

		setCompletionTarget( null );
		setHostState( undefined );
		let redirectTimer: ReturnType< typeof setTimeout > | undefined;
		let ready = false;
		let lastStreamInfo: BuildWowStreamInfo | null = null;
		const generationTimeout = window.setTimeout(
			() => setFailure( ( previous ) => previous ?? { reason: 'timed-out' } ),
			generationTimeoutMs
		);
		const stopStatusPolling = pollForBuildWowStatus( {
			siteIdentifier,
			...( isAnonymous ? { fetchStatus: fetchAnonymousBuildWowStatus } : {} ),
			onReady: ( response ) => {
				if ( ready ) {
					return;
				}
				ready = true;
				window.clearTimeout( generationTimeout );
				clearStoredStepTimer( siteIdentifier );
				const isLocalBuild = Boolean( getBuildWowApiOverride() );
				const isStarter = response.starter_home_url !== undefined;
				const previewUrl = isPreview ? getPreviewUrlFromStatus( response.preview_url ) : null;
				let destination = null;
				if ( isAnonymous ) {
					// The claim link asks them to log in first; the preview's badge offers it once they've looked.
					destination =
						getPreviewUrlFromStatus( response.starter_home_url ) ??
						getClaimUrlFromStatus( response.claim_url );
					if ( ! destination ) {
						setFailure( { reason: 'home-unavailable' } );
						return;
					}
				} else if ( ! isLocalBuild ) {
					destination = isStarter
						? getPreviewUrlFromStatus( response.starter_home_url )
						: ( previewUrl ?? getEditorUrlFromStatus( response.site_editor_url, source ) );
					if ( ! destination ) {
						setFailure( { reason: isStarter ? 'home-unavailable' : 'editor-unavailable' } );
						return;
					}
				}
				setHostState( 'ready' );
				setCompletionTarget( isLocalBuild || isStarter || previewUrl ? 'preview' : 'editor' );
				if ( lastStreamInfo ) {
					const finalStreamInfo = lastStreamInfo;
					setStreamInfo( ( previous ) =>
						isStreamInfoEqual( previous, finalStreamInfo ) ? previous : finalStreamInfo
					);
				}
				if ( ! destination ) {
					return;
				}
				const delay = document.hidden
					? 0
					: Math.min( 2600, Math.max( 0, completionDelayRef.current ) );
				if ( delay ) {
					redirectTimer = setTimeout( () => browserLocation.assign( destination ), delay );
				} else {
					browserLocation.assign( destination );
				}
			},
			onFailed: ( status, ui ) => {
				clearStoredStepTimer( siteIdentifier );
				logBuildWowEvent( 'site_generation_failed', {
					status,
					site_identifier: siteIdentifier,
				} );
				setFailure( ui ? { reason: 'build-failed', ui } : { reason: 'timed-out' } );
			},
			onUpdate: ( ui ) => {
				setHostState( ui.state );
				const now = Date.now();
				setServerSteps( ( previousSteps ) => {
					const nextSteps = getStepsFromServer(
						ui,
						previousSteps,
						siteIdentifier,
						fallbackStartedAt,
						now
					);
					return nextSteps.length > 0 ? nextSteps : previousSteps;
				} );
			},
			onStream: ( nextStreamInfo ) => {
				if ( nextStreamInfo && ! isStreamInfoEqual( lastStreamInfo, nextStreamInfo ) ) {
					lastStreamInfo = nextStreamInfo;
				}
				setStreamInfo( ( previous ) =>
					isStreamInfoEqual( previous, nextStreamInfo ) ? previous : nextStreamInfo
				);
				setStreamToken( nextStreamInfo?.token ?? null );
			},
			onRequestError: ( reason ) =>
				logBuildWowEvent( 'site_generation_status_request_failed', {
					site_identifier: siteIdentifier,
					error: reason,
				} ),
		} );

		return () => {
			window.clearTimeout( generationTimeout );
			clearTimeout( redirectTimer );
			stopStatusPolling();
		};
	}, [
		buildAttempt,
		source,
		failure,
		fallbackStartedAt,
		generationTimeoutMs,
		siteIdentifier,
		isPreview,
		isAnonymous,
	] );

	const retryBuild = useCallback( async () => {
		if ( ! siteIdentifier || ! specId || isRetryingRef.current ) {
			return;
		}
		isRetryingRef.current = true;
		setIsRetryingBuild( true );
		logBuildWowEvent( 'site_generation_retry_requested', {
			site_identifier: siteIdentifier,
			spec_id: specId,
		} );
		let redirecting = false;
		try {
			if ( isPreview ) {
				const response = await requestPreviewBuild( specId, graph, designCandidate );
				if ( ! isPreviewBuildStarted( response ) ) {
					throw new Error( response.reason_code || 'The build could not be started.' );
				}
				clearStoredStepTimer( siteIdentifier );
				redirecting = true;
				browserLocation.replace(
					getSiteGenerationUrl( {
						siteId: response.blog_id,
						siteSlug: response.site_slug,
						specId,
						ref,
						source,
						graph,
						designCandidate,
						preview: true,
					} )
				);
				return;
			}
			await requestBuildWowSite( siteIdentifier, specId, graph, undefined, designCandidate );
			clearStoredStepTimer( siteIdentifier );
			setStreamInfo( null );
			setHostState( undefined );
			setCompletionTarget( null );
			setFallbackStartedAt( Date.now() );
			setServerSteps( null );
			setFailure( null );
			setBuildAttempt( ( attempt ) => attempt + 1 );
		} catch ( error ) {
			logBuildWowEvent( 'site_generation_retry_failed', {
				site_identifier: siteIdentifier,
				spec_id: specId,
				error: error instanceof Error ? error.message : String( error ),
			} );
		} finally {
			if ( ! redirecting ) {
				isRetryingRef.current = false;
				setIsRetryingBuild( false );
			}
		}
	}, [ siteIdentifier, ref, source, specId, graph, designCandidate, isPreview ] );

	let failureReason: SiteGenerationFailureReason | undefined;
	if ( ! hasRequiredParameters ) {
		failureReason = 'missing-parameters';
	} else if ( failure ) {
		failureReason = failure.reason;
	}

	const failedUi = failure?.reason === 'build-failed' ? failure.ui : undefined;
	const canRetryBuild = Boolean( failedUi?.can_retry && siteIdentifier && specId );

	return {
		status: failureReason ? 'failed' : 'working',
		hostState,
		isComplete: ! failureReason && completionTarget !== null,
		isOpeningEditor: completionTarget === 'editor',
		failureReason,
		failureLabel: failedUi?.label,
		failureDetail: failedUi?.detail,
		steps:
			serverSteps ??
			steps.map( ( step, index ) => ( {
				...step,
				status: index === 0 ? ( 'active' as const ) : ( 'idle' as const ),
				startedAt: index === 0 ? fallbackStartedAt : undefined,
			} ) ),
		retryBuild: canRetryBuild ? retryBuild : null,
		isRetryingBuild,
		streamInfo: failureReason ? null : streamInfo,
		streamToken: failureReason ? null : streamToken,
	};
}
