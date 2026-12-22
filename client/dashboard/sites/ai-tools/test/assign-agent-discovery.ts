import { AGENT_DISCOVERY_EXPERIMENT } from '../hooks/use-is-agent-discovery-treatment';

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
