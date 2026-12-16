import { DotcomPlans } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import { useExperiment } from 'calypso/lib/explat';
import { useAppContext } from '../../../app/context';
import { isP2, isSimple } from '../../../utils/site-types';
import type { Site } from '@automattic/api-core';

export const AGENT_DISCOVERY_EXPERIMENT = 'calypso_site_agent_discovery_free_202612_v1';

/**
 * The variation that sees the AI tools item. Any other is control.
 */
export const AGENT_DISCOVERY_TREATMENT = 'wp_agent_promotion';

/**
 * A QA flag that puts an eligible site in the treatment without an ExPlat assignment.
 * Every config file sets it to false. Turn it on with `?flags=agent-discovery/force-treatment`,
 * which Calypso honours only in development, on calypso.live, and on the wpcalypso, horizon and
 * stage builds, so nobody can turn it on in production.
 */
export const AGENT_DISCOVERY_FORCE_TREATMENT_FLAG = 'agent-discovery/force-treatment';

/**
 * The purchase source that the AI tools upgrade link carries for the treatment.
 */
export const AGENT_DISCOVERY_UPGRADE_SOURCE = 'agent-discovery-dashboard';

export function useIsAgentDiscoveryTreatment( site: Site ): boolean {
	const { supports } = useAppContext();
	const isEligible =
		supports.agentDiscovery &&
		site.plan?.product_slug === DotcomPlans.FREE_PLAN &&
		isSimple( site ) &&
		! isP2( site ) &&
		! site.big_sky_enabled &&
		!! site.capabilities?.manage_options;
	const isForced = isEligible && isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );

	// Always call the hook. Keep ineligible sites and forced testers out of the experiment.
	const [ , assignment ] = useExperiment( AGENT_DISCOVERY_EXPERIMENT, {
		isEligible: isEligible && ! isForced,
	} );

	return isEligible && ( isForced || assignment?.variationName === AGENT_DISCOVERY_TREATMENT );
}
