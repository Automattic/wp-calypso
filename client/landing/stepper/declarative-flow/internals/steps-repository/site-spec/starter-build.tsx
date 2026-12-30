import { browserLocation } from '@automattic/calypso-url';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import DocumentHead from 'calypso/components/data/document-head';
import {
	requestAnonymousStarterBuild,
	requestStarterBuild,
} from 'calypso/landing/stepper/utils/build-wow';
import {
	clearStarterDetails,
	readStarterHandoff,
	saveStarterHandoff,
} from 'calypso/landing/stepper/utils/starter-handoff';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { SiteGenerationScreen } from '../site-generation';
import { getSiteGenerationUrl } from '../site-generation/editor-url';
import { startStepTimer } from '../site-generation/use-site-generation';
import { SiteGenerationView } from '../site-generation/view';
import type { SiteGenerationState } from '../site-generation/use-site-generation';

import '../site-generation/style.scss';

const COPY_TIMEOUT_MS = 15 * 60 * 1000;

function statusOf( error: unknown ): number {
	const { status, statusCode } = ( error ?? {} ) as { status?: number; statusCode?: number };
	return status ?? statusCode ?? 0;
}

/**
 * Before a copy exists: closed (404), over its limits (429) or without a copy to give (503). After:
 * this browser no longer holds the copy (404), so nothing can go on with it. Other refusals stand.
 */
function isUnavailable( error: unknown, hasCopy: boolean ): boolean {
	return ( hasCopy ? [ 404 ] : [ 404, 429, 503 ] ).includes( statusOf( error ) );
}
const DEFAULT_RETRY_AFTER_SECONDS = 5;

/**
 * Starts the build that the starter's form asked for. Looks like the generation screen, which takes
 * over as soon as the build is queued. This flow has no generation step for a starter's URL, so the
 * screen is shown from here, and only the address changes.
 */
export default function StarterBuild( {
	starter,
	queryParams,
}: {
	starter: string;
	queryParams: URLSearchParams;
} ) {
	const translate = useTranslate();
	// Keep the IDs and labels aligned with the server's checklist for a starter build.
	const steps = useMemo(
		() => [
			{ id: 'prepare', label: translate( 'Setting up your site' ) },
			{ id: 'details', label: translate( 'Adding your details' ) },
			{ id: 'pages', label: translate( 'Writing your pages' ) },
			{ id: 'images', label: translate( 'Preparing images' ) },
			{ id: 'polish', label: translate( 'Putting it all together' ) },
			{ id: 'publish', label: translate( 'Doing final checks' ) },
		],
		[ translate ]
	);
	const [ startedAt, setStartedAt ] = useState( Date.now );
	const [ failureDetail, setFailureDetail ] = useState< string | null >( null );
	const [ isBuilding, setIsBuilding ] = useState( false );
	const abortRef = useRef< AbortController | null >( null );
	const ref = queryParams.get( 'ref' );
	const source = queryParams.get( 'source' );
	const isLoggedIn = useSelector( isUserLoggedIn );

	const build = useCallback( async () => {
		const handoff = readStarterHandoff( starter );
		if ( ! handoff ) {
			return;
		}

		abortRef.current?.abort();
		const abort = new AbortController();
		abortRef.current = abort;
		const requestedAt = Date.now();
		const deadline = requestedAt + COPY_TIMEOUT_MS;
		let { siteId } = handoff;
		// A copy keeps going the way it started, even if the visitor signed in since.
		const isAnonymous = siteId ? handoff.isAnonymous === true : ! isLoggedIn;
		const request = isAnonymous ? requestAnonymousStarterBuild : requestStarterBuild;

		setFailureDetail( null );
		setStartedAt( requestedAt );
		saveStarterHandoff( { ...handoff, isStarted: true, isAnonymous } );

		try {
			while ( ! abort.signal.aborted ) {
				const response = await request( { ...handoff, siteId } );
				siteId = response.blog_id;

				if ( response.state === 'building' ) {
					recordTracksEvent( 'calypso_site_starters_site_created', {
						starter,
						ref,
						blog_id: siteId,
						answered_count: handoff.answers.length,
					} );
					clearStarterDetails();
					if ( ! abort.signal.aborted ) {
						startStepTimer( String( siteId ), 'prepare', requestedAt );
						window.history.replaceState(
							window.history.state,
							'',
							getSiteGenerationUrl( {
								siteId,
								siteSlug: response.site_slug,
								ref,
								source,
								anonymous: isAnonymous,
							} )
						);
						setIsBuilding( true );
					}
					return;
				}

				saveStarterHandoff( { ...handoff, isStarted: true, siteId, isAnonymous } );
				if ( Date.now() > deadline ) {
					throw new Error( translate( 'Copying the starter is taking too long.' ) );
				}
				const delaySeconds = response.retry_after_seconds ?? DEFAULT_RETRY_AFTER_SECONDS;
				await new Promise( ( resolve ) => setTimeout( resolve, delaySeconds * 1000 ) );
			}
		} catch ( error ) {
			// Building without an account is open only at times and has its own limits, and a copy is
			// reachable only with its claim cookie. The visitor can still build the usual way, after
			// signing up.
			if ( isAnonymous && isUnavailable( error, !! siteId ) && ! abort.signal.aborted ) {
				saveStarterHandoff( { ...handoff, isStarted: false, siteId: null, isAnonymous: false } );
				browserLocation.replace( addQueryArgs( window.location.href, { signup: '1' } ) );
				return;
			}
			if ( ! abort.signal.aborted ) {
				setFailureDetail(
					( error instanceof Error && error.message ) || translate( 'Please try again.' )
				);
			}
		}
	}, [ isLoggedIn, ref, source, starter, translate ] );

	useEffect( () => {
		const handoff = readStarterHandoff( starter );
		// The answer to the first request was lost, so nobody knows whether it made a site.
		if ( handoff?.isStarted && ! handoff.siteId ) {
			setFailureDetail(
				translate(
					'The page was reloaded before your site was ready. Starting again makes another site.'
				)
			);
		} else {
			build();
		}

		return () => abortRef.current?.abort();
		// The build starts once, when the page opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	if ( isBuilding ) {
		return <SiteGenerationScreen steps={ steps } />;
	}

	const hasFailed = failureDetail !== null;
	const state: SiteGenerationState = {
		status: hasFailed ? 'failed' : 'working',
		...( hasFailed
			? {
					failureReason: 'build-failed' as const,
					failureLabel: translate( 'We couldn’t start your site' ),
					failureDetail,
				}
			: {} ),
		steps: steps.map( ( step, index ) => ( {
			...step,
			status: index === 0 ? 'active' : 'idle',
			startedAt: index === 0 ? startedAt : undefined,
		} ) ),
		retryBuild: hasFailed ? build : null,
		isRetryingBuild: false,
	};

	return (
		<>
			<DocumentHead title={ translate( 'Generating your site' ) } />
			<SiteGenerationView state={ state } onReload={ () => browserLocation.reload() } />
		</>
	);
}
