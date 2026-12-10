import { addQueryArgs } from '@wordpress/url';
import { dashboardLink, redirectToDashboardLink, wpcomLink } from '../../utils/link';
import { isWordPressMigration } from '../../utils/site-status';
import type { Site, WowFunnelPendingSite } from '@automattic/api-core';

/**
 * Funnels whose entry URL this link knows how to rebuild, and the one run argument that URL can
 * carry. Both mirror the onboarding flow (WOW_FUNNEL_CONFIG and getWowFunnelEntryQueryArgs() in
 * client/landing/stepper/utils/wow-funnel.ts), which the dashboard cannot import.
 *
 * They are a guard, not just a convenience. The flow resumes a run only when the entry URL names
 * that same run; a funnel it does not know starts ordinary onboarding, and an argument the URL
 * cannot express reads as a different run, whose only way forward is to discard the site. So a run
 * this cannot express gets no link at all, and the row stays as it was.
 */
const RESUMABLE_FUNNELS = [ 'default', 'blueprint' ];
const ENTRY_URL_ARGS: Record< string, string > = { blueprint_slug: 'blueprint' };

/**
 * Whether a site could be one a funnel built before its owner paid: on Atomic and on the Free plan.
 * Only those sites ask the server, which for nearly every user is none.
 * @param site The site to check.
 * @returns Whether the site is worth asking about.
 */
export function couldBeUnpaidFunnelSite( site: Site ): boolean {
	return !! site.is_wpcom_atomic && !! site.plan?.is_free;
}

export function canResumeFromEntryUrl( pending: WowFunnelPendingSite ): boolean {
	return (
		RESUMABLE_FUNNELS.includes( pending.funnel_slug ) &&
		Object.keys( pending.funnel_args ).every( ( arg ) => arg in ENTRY_URL_ARGS )
	);
}

/**
 * Where the owner of a preview site buys it: the launch flow, which picks a domain and a paid plan
 * and goes on to checkout, where buying the plan launches the site. It offers only paid plans.
 * @param site The preview.
 * @returns The URL to send the owner to.
 */
export function getPreviewLaunchUrl( site: Site ): string {
	return addQueryArgs( wpcomLink( '/setup/launch-site' ), {
		siteSlug: site.slug,
		hide_free_plan: 1,
	} );
}

/**
 * Where the owner of a preview site buys it: the plan upgrade flow, offering only the paid plans
 * that keep it, and coming back here when they leave.
 * @param site The preview.
 * @returns The URL to send the owner to.
 */
export function getPreviewPlansUrl( site: Site ): string {
	return addQueryArgs( wpcomLink( '/setup/plan-upgrade/plans' ), {
		siteSlug: site.slug,
		hide_free_plan: 1,
		hide_enterprise_plan: 1,
		back_to: redirectToDashboardLink(),
		redirect_to: dashboardLink( `/sites/${ site.slug }` ),
	} );
}

/**
 * Where the owner of a preview site buys it from the dashboard. A migrated site typically keeps
 * the domain it came with, so it skips the launch flow's domain step and goes straight to plans.
 * @param site The preview.
 * @returns The URL to send the owner to.
 */
export function getPreviewBuyUrl( site: Site ): string {
	return isWordPressMigration( site ) ? getPreviewPlansUrl( site ) : getPreviewLaunchUrl( site );
}

/**
 * Where the owner of a held site finishes buying it.
 *
 * The funnel's own entry URL, with the run's identity: entering it again resumes that run, at
 * checkout when the plan is still in the cart and at the plans step when it is not.
 * @param pending The held site's funnel run.
 * @returns The URL to send the owner to.
 */
export function getFinishSetupUrl( pending: WowFunnelPendingSite ): string {
	const query: Record< string, string > = { wow_funnel: pending.funnel_slug };

	for ( const [ arg, param ] of Object.entries( ENTRY_URL_ARGS ) ) {
		if ( pending.funnel_args[ arg ] ) {
			query[ param ] = pending.funnel_args[ arg ];
		}
	}

	return wpcomLink( addQueryArgs( '/setup/onboarding', query ) );
}
