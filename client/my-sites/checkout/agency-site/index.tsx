import { useTranslate } from 'i18n-calypso';
import { useMemo } from 'react';
import EmptyContent from 'calypso/components/empty-content';
import useCartKey from 'calypso/my-sites/checkout/use-cart-key';
import { useSelector } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import {
	getAgencySiteCheckoutExitUrl,
	getAgencySiteCheckoutParams,
} from '../agency-checkout/lib/agency-checkout-params';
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
import useSitePlanCart from './use-site-plan-cart';

interface Props {
	siteId: number;
	siteSlug: string;
	productSlug: string;
}

/**
 * Launches one of the agency's development sites from the Automattic for
 * Agencies dashboard: the WordPress.com plan for that site, paid on the site's
 * own cart. The site and the plan come from the path; the page to return to
 * after payment and the page the Back link leads to from the query string.
 */
function AgencySiteCheckoutContent( { siteId, siteSlug, productSlug }: Props ) {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const isGravatarDomain = useCalypsoIsGravatarDomain();
	const user = useSelector( getCurrentUser );
	const translate = useTranslate();
	const { term, redirectTo, cancelTo } = useMemo(
		() => getAgencySiteCheckoutParams( window.location.search, siteSlug ),
		[ siteSlug ]
	);
	const exitUrl = useMemo( () => getAgencySiteCheckoutExitUrl( window.location.search ), [] );
	const { isReady, error } = useSitePlanCart( siteId, productSlug, term, exitUrl );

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
			siteSlug={ siteSlug }
			siteId={ siteId }
		/>
	);
}

export default function AgencySiteCheckout( props: Props ) {
	return (
		<AgencyCheckoutShell>
			<AgencySiteCheckoutContent { ...props } />
		</AgencyCheckoutShell>
	);
}
