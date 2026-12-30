import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import {
	ApprovalGate,
	useIsApprovalGated,
} from '../../../agency/approval/components/approval-gate';
import PartnerOffers from '../../../agency/exclusive-offers/components/partner-offers';
import { useMarketplaceType } from '../../../agency/referral-mode/hooks/use-marketplace-type';
import {
	MARKETPLACE_PRODUCTS_ROUTE,
	getMarketplaceHostingSectionRoute,
	getMarketplaceReferHostingRoute,
} from '../../../agency/utils/marketplace-paths';
import { useAnalytics } from '../../../app/analytics';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import type { PartnerOffer, PartnerOfferLinks } from '../../../agency/exclusive-offers/types';

const LINKS: PartnerOfferLinks = {
	hostingWpcom: getMarketplaceHostingSectionRoute( 'wpcom' ),
	hostingPressable: getMarketplaceHostingSectionRoute( 'pressable' ),
	referPressablePremium: getMarketplaceReferHostingRoute( 'premium' ),
	referEnterprise: getMarketplaceReferHostingRoute( 'enterprise' ),
	products: MARKETPLACE_PRODUCTS_ROUTE,
	woopayments: '/payment-gateways',
	stripe: '/payment-gateways',
};

export default function ExclusiveOffersScreen() {
	const { recordTracksEvent } = useAnalytics();
	const { updateMarketplaceType } = useMarketplaceType();
	const isGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );

	const handleCtaClick = ( offer: PartnerOffer, event: React.MouseEvent ) => {
		const purchaseType = offer.cta.purchase_type;
		// Partner programs outside Automattic link out and stay open.
		if ( isGated && offer.offerType === 'refer' && ! offer.cta.external ) {
			event.preventDefault();
			setIsGateOpen( true );
			return;
		}
		if ( purchaseType === 'referral' || purchaseType === 'regular' ) {
			updateMarketplaceType( purchaseType );
		}
	};

	return (
		<PageLayout header={ <PageHeader title={ __( 'Exclusive offers' ) } /> }>
			{ isGateOpen && <ApprovalGate kind="referral" onClose={ () => setIsGateOpen( false ) } /> }
			<PartnerOffers
				links={ LINKS }
				recordTracksEvent={ recordTracksEvent }
				onCtaClick={ handleCtaClick }
			/>
		</PageLayout>
	);
}
