import { userPurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Link } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import ComponentViewTracker from '../../../../components/component-view-tracker';
import { getPlanExpiryStatus } from './get-plan-expiry-status';
import type { PlanExpiryStatus as Status } from './get-plan-expiry-status';
import type { Purchase, Site } from '@automattic/api-core';

/**
 * The site's plan subscription, if the current user is the one paying for it.
 *
 * `/me/purchases` only carries the viewer's own subscriptions, so a plan
 * somebody else owns resolves to `undefined` here even though the sites list
 * shows its name.
 */
function useSitePlanPurchase( site: Site ): Purchase | undefined {
	const { data: purchases } = useQuery( userPurchasesQuery() );
	const productSlug = site.plan?.product_slug;

	return purchases?.find(
		( purchase ) => purchase.blog_id === site.ID && purchase.product_slug === productSlug
	);
}

/**
 * How the site's plan stands on expiry, or null for a plan renewing normally.
 * Lives above the plan cell's markup so that it can decide whether the plan's
 * name still needs a line of its own.
 */
export function usePlanExpiryStatus( site: Site, planName: string ): Status | null {
	const locale = useLocale();
	const purchase = useSitePlanPurchase( site );

	return getPlanExpiryStatus( site, purchase, locale, planName );
}

/**
 * A colored pill for a plan that is close to expiring or has already expired,
 * followed by a link to renewal checkout for the subscriber who can do
 * something about it.
 */
export function PlanExpiryStatus( { site, status }: { site: Site; status: Status } ) {
	const { recordTracksEvent } = useAnalytics();

	// The event names and first two properties match the existing
	// `calypso_dashboard_sites_plan_renew_nag_*` events. The rest follow the
	// wp-admin banner's naming (`wpcom_expiry_notices_track_props`), so a
	// funnel can follow the same plan across both surfaces — hence `surface`
	// beside the older `source`, which says much the same thing under the name
	// each side already uses. `urgency` is the one property the wp-admin banner
	// does not carry: it derives color from the day count rather than choosing it.
	const eventProperties = {
		site_id: site.ID,
		product_slug: site.plan?.product_slug,
		source: 'plan',
		surface: 'dashboard-sites-list',
		state: status.state,
		urgency: status.intent,
		is_plan_owner: !! site.plan?.user_is_owner,
		...( status.daysRemaining !== undefined && { days_remaining: status.daysRemaining } ),
	};

	return (
		<>
			<ComponentViewTracker
				eventName="calypso_dashboard_sites_plan_renew_nag_impression"
				properties={ eventProperties }
			/>
			<HStack spacing={ 2 } justify="flex-start" wrap>
				<Badge
					intent={ status.intent === 'error' ? 'high' : 'medium' }
					// The pill leaves out the date, which the tooltip names.
					title={ status.title }
				>
					{ status.text }
				</Badge>
				{ status.href && (
					<Link
						openInNewTab
						href={ status.href }
						onClick={ () =>
							recordTracksEvent( 'calypso_dashboard_sites_plan_renew_nag_click', {
								...eventProperties,
								cta: status.cta,
							} )
						}
					>
						{ status.cta === 'upgrade' ? __( 'Upgrade' ) : __( 'Renew' ) }
					</Link>
				) }
			</HStack>
		</>
	);
}
