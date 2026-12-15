import { addQueryArgs } from '@wordpress/url';
import { getCurrentDashboard } from '../../../app/routing';
import { redirectToDashboardLink, wpcomLink } from '../../../utils/link';

/**
 * Where "Start free trial" goes: the plans step with only the plans a trial
 * covers, then checkout. Leaving the plans step or finishing checkout returns
 * to `returnTo`, by default the page that offered the trial. `surface` names
 * that page and is recorded as the purchase's source.
 */
export function getFreePlanTrialUrl( {
	siteSlug,
	surface,
	returnTo = redirectToDashboardLink(),
}: {
	siteSlug: string;
	surface: string;
	returnTo?: string;
} ): string {
	return addQueryArgs( wpcomLink( '/setup/plan-upgrade' ), {
		siteSlug,
		hide_free_plan: '1',
		hide_enterprise_plan: '1',
		source: `free-plan-trial-${ surface }`,
		cancel_to: returnTo,
		redirect_to: returnTo,
		dashboard: getCurrentDashboard(),
	} );
}
