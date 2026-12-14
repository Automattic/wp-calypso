import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { IneligibleIndicator } from '../../../../components/ineligible-indicator';
import { useSiteAwaitingCheckout } from '../../../hooks/use-site-awaiting-checkout';
import { useSiteIsPreview } from '../../../hooks/use-site-is-preview';
import { PlanAwaitingCheckout } from './plan-awaiting-checkout';
import { PlanExpiryStatus, usePlanExpiryStatus } from './plan-expiry-status';
import { PlanPreview } from './plan-preview';
import type { PlanExpiryStatus as ExpiryStatus } from './get-plan-expiry-status';
import type { Site, WowFunnelPendingSite } from '@automattic/api-core';

/**
 * The line under the plan name: where to finish buying a site held for checkout or a
 * preview site, or else how the plan's expiry stands. One place that decides which, so the plan cell
 * does not.
 *
 * This does not keep the page's own elements stable when the held-site lookup answers: one of the
 * two is still unmounted for the other, as the expiry status already mounts once its purchase
 * loads. The span above is what stays put.
 */
function PlanSubStatus( {
	site,
	awaitingCheckout,
	isPreview,
	expiryStatus,
}: {
	site: Site;
	awaitingCheckout: WowFunnelPendingSite | undefined;
	isPreview: boolean;
	expiryStatus: ExpiryStatus | null;
} ) {
	if ( awaitingCheckout ) {
		return <PlanAwaitingCheckout pending={ awaitingCheckout } />;
	}

	if ( isPreview ) {
		return <PlanPreview site={ site } />;
	}

	return expiryStatus && <PlanExpiryStatus site={ site } status={ expiryStatus } />;
}

function planLabel(
	value: string,
	awaitingCheckout: WowFunnelPendingSite | undefined,
	isPreview: boolean
): string {
	if ( awaitingCheckout ) {
		return __( 'Awaiting checkout' );
	}
	return isPreview ? __( 'Preview' ) : value;
}

export function Plan( {
	site,
	isSelfHostedJetpackConnected,
	isJetpack,
	value,
}: {
	site: Site;
	isSelfHostedJetpackConnected: boolean;
	isJetpack: boolean;
	value: string;
} ) {
	const awaitingCheckout = useSiteAwaitingCheckout( site );
	const { isPreview } = useSiteIsPreview( site );
	const expiryStatus = usePlanExpiryStatus( site, value );

	if ( isSelfHostedJetpackConnected ) {
		if ( ! isJetpack ) {
			return <IneligibleIndicator />;
		}
		return <span>{ value }</span>;
	}

	return (
		<VStack spacing={ 1 }>
			{ /* The same span either way, with only its text changing: the answer arrives after
			     first paint, and swapping elements across that boundary crashes under Google
			     Translate (react/react#11538). Hidden rather than unmounted for the same reason
			     once the expiry pill names the plan itself. */ }
			<span
				hidden={ ! awaitingCheckout && ! isPreview && !! expiryStatus?.namesPlan }
			>
				{ planLabel( value, awaitingCheckout, isPreview ) }
			</span>
			<PlanSubStatus
				site={ site }
				awaitingCheckout={ awaitingCheckout }
				isPreview={ isPreview }
				expiryStatus={ expiryStatus }
			/>
		</VStack>
	);
}
