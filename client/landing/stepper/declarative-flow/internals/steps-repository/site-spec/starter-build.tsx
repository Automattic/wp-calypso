import { browserLocation } from '@automattic/calypso-url';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { requestStarterBuild } from 'calypso/landing/stepper/utils/build-wow';
import {
	clearStarterDetails,
	readStarterHandoff,
	saveStarterHandoff,
} from 'calypso/landing/stepper/utils/starter-handoff';
import { getSiteGenerationUrl } from '../site-generation/editor-url';
import { SiteGenerationView } from '../site-generation/view';
import type { SiteGenerationState } from '../site-generation/use-site-generation';

import '../site-generation/style.scss';

const COPY_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_RETRY_AFTER_SECONDS = 5;

/**
 * Starts the build that the starter's form asked for. Looks like the generation screen, which takes
 * over as soon as the build is queued.
 */
export default function StarterBuild( {
	starter,
	queryParams,
}: {
	starter: string;
	queryParams: URLSearchParams;
} ) {
	const translate = useTranslate();
	const [ startedAt, setStartedAt ] = useState( Date.now );
	const [ failureDetail, setFailureDetail ] = useState< string | null >( null );
	const abortRef = useRef< AbortController | null >( null );
	const ref = queryParams.get( 'ref' );
	const source = queryParams.get( 'source' );

	const build = useCallback( async () => {
		const handoff = readStarterHandoff( starter );
		if ( ! handoff ) {
			return;
		}

		abortRef.current?.abort();
		const abort = new AbortController();
		abortRef.current = abort;
		const deadline = Date.now() + COPY_TIMEOUT_MS;
		let { siteId } = handoff;

		setFailureDetail( null );
		setStartedAt( Date.now() );
		saveStarterHandoff( { ...handoff, isStarted: true } );

		try {
			while ( ! abort.signal.aborted ) {
				const response = await requestStarterBuild( { ...handoff, siteId } );
				siteId = response.blog_id;

				if ( response.state === 'building' ) {
					clearStarterDetails();
					if ( ! abort.signal.aborted ) {
						browserLocation.replace(
							getSiteGenerationUrl( { siteId, siteSlug: response.site_slug, ref, source } )
						);
					}
					return;
				}

				saveStarterHandoff( { ...handoff, isStarted: true, siteId } );
				if ( Date.now() > deadline ) {
					throw new Error( translate( 'Copying the starter is taking too long.' ) );
				}
				const delaySeconds = response.retry_after_seconds ?? DEFAULT_RETRY_AFTER_SECONDS;
				await new Promise( ( resolve ) => setTimeout( resolve, delaySeconds * 1000 ) );
			}
		} catch ( error ) {
			if ( ! abort.signal.aborted ) {
				setFailureDetail(
					( error instanceof Error && error.message ) || translate( 'Please try again.' )
				);
			}
		}
	}, [ ref, source, starter, translate ] );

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

	const steps = [
		{ id: 'prepare', label: translate( 'Preparing your site' ) },
		{ id: 'design', label: translate( 'Creating your design' ) },
		{ id: 'pages', label: translate( 'Building your pages' ) },
		{ id: 'images', label: translate( 'Adding your images' ) },
		{ id: 'polish', label: translate( 'Polishing your site' ) },
		{ id: 'publish', label: translate( 'Doing final checks' ) },
	];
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
