import { isEnabled } from '@automattic/calypso-config';
import { useExperiment } from 'calypso/lib/explat';
import { useAuth } from '../../../app/auth';
import { useAppContext } from '../../../app/context';
import {
	AGENT_DISCOVERY_EXPERIMENT,
	AGENT_DISCOVERY_FORCE_TREATMENT_FLAG,
	AGENT_DISCOVERY_TREATMENT,
	isEligibleForAgentDiscovery,
} from '../utils';
import type { Site } from '@automattic/api-core';

export function useIsAgentDiscoveryTreatment( site: Site ): boolean {
	const { supports } = useAppContext();
	const { user } = useAuth();
	const isEligible = isEligibleForAgentDiscovery( site, user, supports.agentDiscovery );
	const isForced = isEligible && isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );

	// Always call the hook. Keep ineligible sites and forced testers out of the experiment.
	const [ , assignment ] = useExperiment( AGENT_DISCOVERY_EXPERIMENT, {
		isEligible: isEligible && ! isForced,
	} );

	return isEligible && ( isForced || assignment?.variationName === AGENT_DISCOVERY_TREATMENT );
}
