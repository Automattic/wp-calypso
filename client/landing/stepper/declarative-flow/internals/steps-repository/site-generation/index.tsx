import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { useReducedMotion } from '@wordpress/compose';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useDesignCandidatesEnabled } from 'calypso/landing/stepper/hooks/use-design-candidates-enabled';
import {
	BUILD_WOW_STREAMING_FLAG,
	getBuildWowGraph,
	getDesignCandidate,
} from 'calypso/landing/stepper/utils/build-wow';
import { useBuildWowStream } from './stream/use-build-wow-stream';
import { useSiteGeneration } from './use-site-generation';
import { SiteGenerationView } from './view';
import type { Step as StepType } from '../../types';
import './style.scss';

type GenerationSteps = { id: string; label: string }[];

/**
 * `steps` is the fallback checklist only: the server-computed ui.steps from the status
 * endpoint is authoritative (labels included, already localized). It covers the moments
 * before the first response arrives, and backends that do not send the ui block yet. Keep
 * its IDs aligned with the server so React preserves each progress row when the first
 * response arrives.
 */
export function SiteGenerationScreen( { steps }: { steps: GenerationSteps } ) {
	const translate = useTranslate();
	const query = useMemo( () => new URLSearchParams( window.location.search ), [] );
	const siteIdentifier = query.get( 'siteId' ) || query.get( 'siteSlug' );
	const siteSlug = query.get( 'siteSlug' );
	const ref = query.get( 'ref' );
	const source = query.get( 'source' );
	const specId = query.get( 'specId' );
	const graph = getBuildWowGraph( query );
	const isPreview = query.get( 'preview' ) === '1';
	const isAnonymous = query.get( 'anonymous' ) === '1';
	// A retry sends the pick again only while the picker is on, as the first request did.
	// The pick is kept while the check runs: the site-spec step added it only for a picker that was on.
	const pickedCandidate = getDesignCandidate( query.get( 'designCandidate' ) );
	const designCandidates = useDesignCandidatesEnabled( !! pickedCandidate );
	const designCandidate =
		designCandidates.isEnabled || designCandidates.isLoading ? pickedCandidate : undefined;
	const [ previewReady, setPreviewReady ] = useState( false );
	const shouldReduceMotion = useReducedMotion();
	const state = useSiteGeneration( {
		siteIdentifier,
		ref,
		source,
		specId,
		graph,
		designCandidate,
		isPreview,
		isAnonymous,
		steps,
		completionDelayMs: previewReady && ! shouldReduceMotion ? 2600 : 0,
	} );
	// The feed needs a token for the site, which a visitor without an account can't get.
	const streamingEnabled = config.isEnabled( BUILD_WOW_STREAMING_FLAG ) && ! isAnonymous;
	const stream = useBuildWowStream( streamingEnabled ? ( state.streamInfo ?? null ) : null );
	// The build only asks for a feed; the server may decline it. Show the live
	// canvas once the status response advertises a stream, even before the
	// event subscription delivers its first state.
	const streamRequested = streamingEnabled && Boolean( state.streamInfo );

	const reload = () => {
		browserLocation.reload();
	};

	return (
		<>
			<DocumentHead title={ translate( 'Generating your site' ) } />
			<SiteGenerationView
				graph={ graph }
				onReload={ reload }
				onPreviewReady={ setPreviewReady }
				siteSlug={ siteSlug }
				state={ state }
				stream={ streamingEnabled ? stream : null }
				streamRequested={ streamRequested }
			/>
		</>
	);
}

const SiteGeneration: StepType = function SiteGeneration() {
	const translate = useTranslate();
	const steps = useMemo(
		() => [
			{ id: 'prepare', label: translate( 'Preparing your site' ) },
			{ id: 'design', label: translate( 'Creating your design' ) },
			{ id: 'pages', label: translate( 'Building your pages' ) },
			{ id: 'images', label: translate( 'Adding your images' ) },
			{ id: 'polish', label: translate( 'Polishing your site' ) },
			{ id: 'publish', label: translate( 'Doing final checks' ) },
		],
		[ translate ]
	);

	return <SiteGenerationScreen steps={ steps } />;
};

export default SiteGeneration;
