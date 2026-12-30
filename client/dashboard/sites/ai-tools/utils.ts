import { DotcomPlans, HostingFeatures } from '@automattic/api-core';
import { queryClient } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { englishLocales } from '@automattic/i18n-utils';
import { addQueryArgs } from '@wordpress/url';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { AUTH_QUERY_KEY } from '../../app/auth';
import { getCurrentDashboard } from '../../app/routing';
import { redirectToDashboardLink, wpcomLink } from '../../utils/link';
import { isP2, isSimple } from '../../utils/site-types';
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
 * Whether the experiment is for this user on this site, in an app that runs it. Only then may
 * the user be assigned.
 *
 * The language is the one saved on the account, as WP Admin and the experiment's audience read
 * it, not the one the Dashboard is shown in: the copy is in English only. A user who is not
 * loaded is left out.
 */
export function isEligibleForAgentDiscovery(
	site: Site,
	user: User | null | undefined,
	supportsAgentDiscovery: boolean
): boolean {
	const accountLanguage =
		user?.localeVariant || user?.localeSlug || user?.locale_variant || user?.language || '';

	return (
		supportsAgentDiscovery &&
		englishLocales.includes( accountLanguage ) &&
		site.plan?.product_slug === DotcomPlans.FREE_PLAN &&
		isSimple( site ) &&
		! isP2( site ) &&
		// A site whose agent state is unknown is left out, as one that has the agent is.
		site.big_sky_enabled === false &&
		!! site.capabilities?.manage_options
	);
}

/**
 * Settles the assignment before the AI tools page paints, so the agent's callout never replaces
 * the upgrade one. Only eligible users are assigned, as the hook does. A failed request leaves
 * the user out.
 */
export async function ensureAgentDiscoveryData(
	site: Site,
	supportsAgentDiscovery: boolean
): Promise< void > {
	const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
	if (
		! isEligibleForAgentDiscovery( site, user, supportsAgentDiscovery ) ||
		isEnabled( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG )
	) {
		return;
	}

	await loadExperimentAssignment( AGENT_DISCOVERY_EXPERIMENT ).catch( () => undefined );
}
