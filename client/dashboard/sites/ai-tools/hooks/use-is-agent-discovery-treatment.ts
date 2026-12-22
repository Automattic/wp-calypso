import { isEnabled } from '@automattic/calypso-config';
import { useExperiment } from 'calypso/lib/explat';
import { useAppContext } from '../../../app/context';
import { useLocaleSlug } from '../../../app/locale';
import {
	AGENT_DISCOVERY_EXPERIMENT,
	AGENT_DISCOVERY_FORCE_TREATMENT_FLAG,
	AGENT_DISCOVERY_TREATMENT,
	isEligibleSite,
} from '../utils';
import type { Site } from '@automattic/api-core';

export function useIsAgentDiscoveryTreatment( site: Site ): boolean {
	const { supports } = useAppContext();
	const locale = useLocaleSlug();
	const isEligible = supports.agentDiscovery && isEligibleSite( site, locale );
	const isForced = isEligible && isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );

	// Always call the hook. Keep ineligible sites and forced testers out of the experiment.
	const [ , assignment ] = useExperiment( AGENT_DISCOVERY_EXPERIMENT, {
		isEligible: isEligible && ! isForced,
	} );

	return isEligible && ( isForced || assignment?.variationName === AGENT_DISCOVERY_TREATMENT );
}
