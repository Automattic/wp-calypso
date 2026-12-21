import { DotcomPlans, HostingFeatures } from '@automattic/api-core';
import {
	isSiteUsingBlockThemeQuery,
	queryClient,
	siteActiveThemesQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { englishLocales } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import { addQueryArgs } from '@wordpress/url';
import { loadExperimentAssignment, useExperiment } from 'calypso/lib/explat';
import { AUTH_QUERY_KEY } from '../../../app/auth';
import { useAppContext } from '../../../app/context';
import { getUserLanguage, useLocaleSlug } from '../../../app/locale';
import { getSessionLocale } from '../../../app/locale/session-locale';
import { getCurrentDashboard } from '../../../app/routing';
import { redirectToDashboardLink, wpcomLink } from '../../../utils/link';
import { isP2, isSimple } from '../../../utils/site-types';
import type { Site, User } from '@automattic/api-core';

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
 * Where the treatment's upgrade goes: the plans step, then checkout, then the Site Editor with
 * the agent open, as the paid plans' AI Editor menu item opens it, where `agent-ready` has the
 * editor say that the agent is ready. The source is recorded on the purchase, which switches the
 * agent on. Leaving the plans step returns to the current page.
 */
export function getAgentDiscoveryUpgradeUrl( site: Site ): string {
	return addQueryArgs( wpcomLink( '/setup/plan-upgrade' ), {
		siteSlug: site.slug,
		feature: HostingFeatures.BIG_SKY,
		source: 'agent-discovery-dashboard',
		cancel_to: redirectToDashboardLink(),
		redirect_to: addQueryArgs( `${ site.options?.admin_url }site-editor.php`, {
			canvas: 'edit',
			'easy-mode': 'true',
			'ai-open': 'true',
			'agent-ready': 'true',
		} ),
		dashboard: getCurrentDashboard(),
	} );
}

/**
 * Whether the experiment is for this site and this language. The copy is in English only. The
 * theme is checked apart, as it takes a request.
 */
function isEligibleSite( site: Site, locale: string ): boolean {
	return (
		englishLocales.includes( locale ) &&
		site.plan?.product_slug === DotcomPlans.FREE_PLAN &&
		isSimple( site ) &&
		! isP2( site ) &&
		! site.big_sky_enabled &&
		!! site.capabilities?.manage_options
	);
}

export function useIsAgentDiscoveryTreatment( site: Site ): boolean {
	const { supports } = useAppContext();
	const locale = useLocaleSlug();
	const isEligibleSoFar = supports.agentDiscovery && isEligibleSite( site, locale );
	// The agent works in the Site Editor, which a classic theme does not have.
	const { data: isBlockTheme = false } = useQuery( {
		...isSiteUsingBlockThemeQuery( site.ID ),
		enabled: isEligibleSoFar,
	} );
	const isEligible = isEligibleSoFar && isBlockTheme;
	const isForced = isEligible && isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );

	// Always call the hook. Keep ineligible sites and forced testers out of the experiment.
	const [ , assignment ] = useExperiment( AGENT_DISCOVERY_EXPERIMENT, {
		isEligible: isEligible && ! isForced,
	} );

	return isEligible && ( isForced || assignment?.variationName === AGENT_DISCOVERY_TREATMENT );
}

/**
 * Settles the theme and the assignment before the AI tools page paints, so the agent's callout
 * never replaces the upgrade one. Only eligible users are assigned, as the hook does. A failed
 * request leaves the user out.
 */
export async function ensureAgentDiscoveryData(
	site: Site,
	supportsAgentDiscovery: boolean
): Promise< void > {
	const locale =
		getSessionLocale() ?? getUserLanguage( queryClient.getQueryData< User >( AUTH_QUERY_KEY ) );
	if ( ! supportsAgentDiscovery || ! isEligibleSite( site, locale ) ) {
		return;
	}

	const themes = await queryClient
		.ensureQueryData( siteActiveThemesQuery( site.ID ) )
		.catch( () => [] );
	if ( ! themes[ 0 ]?.is_block_theme || isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG ) ) {
		return;
	}

	await loadExperimentAssignment( AGENT_DISCOVERY_EXPERIMENT ).catch( () => undefined );
}
