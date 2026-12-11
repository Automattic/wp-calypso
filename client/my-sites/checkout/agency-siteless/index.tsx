import { useTranslate } from 'i18n-calypso';
import { useMemo } from 'react';
import EmptyContent from 'calypso/components/empty-content';
import { buildA4ADashboardLink } from 'calypso/dashboard/app-a4a/routing';
import useCartKey from 'calypso/my-sites/checkout/use-cart-key';
import { useSelector } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { getAgencyCheckoutParams } from '../agency-checkout/lib/agency-checkout-params';
import { AgencyCheckoutPlaceholder, AgencyCheckoutShell } from '../agency-checkout/shell';
import CalypsoCheckoutMain from '../calypso-checkout-main';
import {
	getCalypsoCheckoutUrl,
	getCalypsoPendingPageOrigin,
} from '../calypso-checkout-return-urls';
import {
	useCalypsoCheckoutSignupFlow,
	useCalypsoIsGravatarDomain,
} from '../calypso-checkout-signup-flow';
import useAgencyCart from './use-agency-cart';

/**
 * An agency's own purchases from the Automattic for Agencies dashboard, paid
 * on WordPress.com without a site the way the client referral checkout is.
 * The cart, the page to return to after payment and the page the Back link
 * leads to arrive in the query string. The agency is the one of the user who is
 * logged in.
 */
function AgencySitelessCheckoutContent() {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const user = useSelector( getCurrentUser );
	const translate = useTranslate();
	const { entries, term, redirectTo, cancelTo } = useMemo(
		() => getAgencyCheckoutParams( window.location.search ),
		[]
	);
	const { isReady, error } = useAgencyCart(
		entries,
		term,
		cancelTo ?? buildA4ADashboardLink( '/marketplace' )
	);

	if ( error ) {
		return <EmptyContent title={ translate( 'Error' ) } line={ error } />;
	}

	if ( ! isReady ) {
		return <AgencyCheckoutPlaceholder />;
	}

	return (
		<CalypsoCheckoutMain
			cartKey={ cartKey }
			user={ user }
			sitelessCheckoutType="a4a"
			isAgencyPurchase
			getCheckoutUrl={ getCalypsoCheckoutUrl }
			pendingPageOrigin={ getCalypsoPendingPageOrigin( 'a4a' ) }
			signupFlow={ signupFlow }
			isGravatarDomain={ isGravatarDomain }
			redirectTo={ redirectTo }
			previousPath={ cancelTo }
			siteSlug=""
			siteId={ 0 }
		/>
	);
}

export default function AgencySitelessCheckout() {
	return (
		<AgencyCheckoutShell>
			<AgencySitelessCheckoutContent />
		</AgencyCheckoutShell>
	);
}
