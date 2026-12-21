import nock from 'nock';
import { AGENT_DISCOVERY_EXPERIMENT } from '../hooks/use-is-agent-discovery-treatment';
import type { Site } from '@automattic/api-core';

/**
 * Seeds a live assignment into the storage ExPlat reads from, so the real `useExperiment`
 * hook resolves to the given variation without a network call.
 */
export function assignAgentDiscovery( variationName: string | null ) {
	window.localStorage.setItem(
		`explat-experiment--${ AGENT_DISCOVERY_EXPERIMENT }`,
		JSON.stringify( {
			experimentName: AGENT_DISCOVERY_EXPERIMENT,
			variationName,
			retrievedTimestamp: Date.now(),
			ttl: 3600,
		} )
	);
}

/**
 * Answers the request for the site's theme, which the experiment makes for an eligible site.
 */
export function mockActiveTheme( site: Site, isBlockTheme = true ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wp/v2/sites/${ site.ID }/themes` )
		.query( true )
		.reply( 200, [ { is_block_theme: isBlockTheme } ] );
}
