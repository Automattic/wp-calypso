import {
	activeAgencyQuery,
	agencyDevLicensesQuery,
	agencyProductsQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useViewportMatch } from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import PressableUsageLimitNotice, {
	usePressableUsageLimit,
} from '../../../agency/components/pressable-usage-limit-notice';
import HostCards from '../../../agency/marketplace/hosting/host-cards';
import { getHost } from '../../../agency/marketplace/hosting/hosts';
import { getPressablePlanName } from '../../../agency/marketplace/hosting/lib/pressable-plans';
import { getEffectivePressableOwnership } from '../../../agency/marketplace/hosting/lib/pressable-products';
import PressableSection from '../../../agency/marketplace/hosting/pressable-section';
import VipSection from '../../../agency/marketplace/hosting/vip-section';
import WpcomSection from '../../../agency/marketplace/hosting/wpcom-section';
import { isAgencyApproved } from '../../../agency/marketplace/is-agency-approved';
import {
	WPCOM_BUSINESS_PLAN_SLUG,
	getWpcomPlans,
} from '../../../agency/marketplace/lib/wpcom-hosting';
import MarketplacePromos from '../../../agency/marketplace/marketplace-promos';
import CartMenu from '../../../agency/marketplace/products/cart-menu';
import {
	useCartOpen,
	useShoppingCart,
} from '../../../agency/marketplace/products/use-shopping-cart';
import ReferralModeBand from '../../../agency/marketplace/referral-mode-band';
import ReferralToggle from '../../../agency/marketplace/referral-toggle';
import TermPricingToggle from '../../../agency/marketplace/term-pricing-toggle';
import { useAgencyPressablePlan } from '../../../agency/marketplace/use-agency-pressable-plan';
import { useMarketplaceType } from '../../../agency/marketplace/use-marketplace-type';
import { useOwnedWpcomSites } from '../../../agency/marketplace/use-owned-wpcom-sites';
import { useTermPricing } from '../../../agency/marketplace/use-term-pricing';
import { useAnalytics } from '../../../app/analytics';
import Breadcrumbs from '../../../app/breadcrumbs';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import type { HostingSection } from '../../../agency/marketplace/paths';
import type { AgencyAnnouncementLogo, AgencyProduct } from '@automattic/api-core';

import '../../../agency/marketplace/hosting/style.scss';

// The promos each page shows: both hosts on `/hosting`, and only its own on a host's page.
const PROMO_LOGOS: Record< HostingSection | 'all', readonly AgencyAnnouncementLogo[] > = {
	all: [ 'wordpress_com', 'pressable' ],
	wpcom: [ 'wordpress_com' ],
	pressable: [ 'pressable' ],
	vip: [],
};

/**
 * `/hosting` shows the hosts side by side; `section` is the page of one host.
 *
 * TODO: Still missing from the classic Hosting page:
 * - the guided tour
 */
export default function HostingScreen( { section }: { section?: HostingSection } ) {
	const { recordTracksEvent } = useAnalytics();
	const { marketplaceType } = useMarketplaceType();
	const { termPricing } = useTermPricing();
	const isReferralMode = marketplaceType === 'referral';
	const host = section ? getHost( section ) : undefined;
	const isSmallScreen = useViewportMatch( 'small', '<' );
	const isBelowLarge = useViewportMatch( 'large', '<' );

	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;
	const pressableUsageLimit = usePressableUsageLimit( agency );
	const agencyApproved = isAgencyApproved( agency );

	const { data: allProducts } = useQuery( agencyProductsQuery( agencyId ) );
	const { data: devLicenses } = useQuery( {
		...agencyDevLicensesQuery( agencyId ),
		enabled: agencyId > 0,
	} );
	const { ownedSites: ownedWpcomSites, isReady: isOwnedSitesReady } = useOwnedWpcomSites();
	// The host cards show what the agency owns in either mode.
	const { ownedSites: agencyOwnedWpcomSites } = useOwnedWpcomSites( 'regular' );

	const wpcomPlans = useMemo( () => {
		const plans = getWpcomPlans( allProducts ?? [] );
		return isEnabled( 'a4a/wpcom-plan-choice' )
			? plans
			: plans.filter( ( plan ) => plan.slug === WPCOM_BUSINESS_PLAN_SLUG );
	}, [ allProducts ] );

	const {
		plan: agencyPressablePlan,
		products: pressableProducts,
		ownership: pressableOwnership,
		isReady: isPressableReady,
	} = useAgencyPressablePlan();
	const effectivePressableOwnership = getEffectivePressableOwnership(
		pressableOwnership,
		agencyPressablePlan,
		isReferralMode
	);

	const { items: cartItems, swapItems, removeItem, setItemQuantity } = useShoppingCart();
	const [ isCartOpen, setIsCartOpen ] = useCartOpen();

	// A hosting plan replaces the plan of the same family already in the cart.
	const addToCart = ( plan: AgencyProduct, quantity: number ) => {
		const sameFamilySlugs = cartItems
			.map( ( item ) => allProducts?.find( ( product ) => product.slug === item.slug ) )
			.filter( ( product ): product is AgencyProduct => !! product )
			.filter( ( product ) => product.family_slug === plan.family_slug )
			.map( ( product ) => product.slug );
		swapItems( sameFamilySlugs, { slug: plan.slug, quantity } );
		setIsCartOpen( true );
		recordTracksEvent( 'calypso_a4a_marketplace_hosting_add_to_cart', {
			quantity,
			item: plan.family_slug,
			slug: plan.slug,
			purchase_mode: marketplaceType,
			term_pricing: termPricing,
		} );
	};

	const getCartQuantity = ( plan: AgencyProduct ) =>
		cartItems.find( ( item ) => item.slug === plan.slug && ! item.siteDomain )?.quantity;
	const openCart = () => setIsCartOpen( true );

	const ownedHosting: Partial< Record< HostingSection, string > > = {};
	if ( agencyOwnedWpcomSites > 0 ) {
		ownedHosting.wpcom = sprintf(
			/* translators: %d is the number of WordPress.com sites the agency owns. */
			_n( 'You own %d site', 'You own %d sites', agencyOwnedWpcomSites ),
			agencyOwnedWpcomSites
		);
	}
	if ( agencyPressablePlan ) {
		ownedHosting.pressable = sprintf(
			/* translators: %s is the name of the agency's Pressable plan, e.g. "Signature 3". */
			__( 'Your plan: %s' ),
			getPressablePlanName( agencyPressablePlan.name )
		);
	}

	const handleHostPick = ( picked: HostingSection ) => {
		recordTracksEvent( 'calypso_a4a_marketplace_hosting_host_click', { host: picked } );
	};

	const renderSection = ( brand: HostingSection ) => {
		if ( brand === 'wpcom' ) {
			if ( wpcomPlans.length === 0 ) {
				return null;
			}
			return (
				<WpcomSection
					plans={ wpcomPlans }
					term={ termPricing }
					isReferralMode={ isReferralMode }
					ownedSites={ ownedWpcomSites }
					isOwnedSitesReady={ isOwnedSitesReady }
					isAgencyApproved={ agencyApproved }
					availableDevSites={ devLicenses?.available }
					getCartQuantity={ getCartQuantity }
					onAddToCart={ addToCart }
					onOpenCart={ openCart }
				/>
			);
		}
		if ( brand === 'pressable' ) {
			if ( ! isPressableReady ) {
				return null;
			}
			return (
				<PressableSection
					products={ pressableProducts }
					existingPlan={ agencyPressablePlan }
					ownership={ effectivePressableOwnership }
					term={ termPricing }
					isReferralMode={ isReferralMode }
					getCartQuantity={ getCartQuantity }
					onAddToCart={ addToCart }
					onOpenCart={ openCart }
				/>
			);
		}
		return <VipSection isReferralMode={ isReferralMode } />;
	};

	return (
		<PageLayout
			header={
				<PageHeader
					prefix={ host ? <Breadcrumbs length={ 2 } /> : undefined }
					title={ host ? host.name : __( 'Hosting' ) }
					description={
						host
							? host.bestFor
							: __(
									'Buy hosting for your clients’ sites directly, or refer it to clients and earn commission.'
								)
					}
					actions={
						// Below large the controls can wrap under the title, so they line up with it.
						<Stack
							gap="lg"
							align="center"
							justify={ isBelowLarge ? 'flex-start' : 'flex-end' }
							wrap="wrap"
						>
							{ /* Only the WordPress.com and Pressable pages show prices. */ }
							{ section && section !== 'vip' && <TermPricingToggle short={ isSmallScreen } /> }
							<Stack gap="lg" align="center" justify="space-between">
								<ReferralToggle kind="hosting" />
								<CartMenu
									items={ cartItems }
									products={ allProducts ?? [] }
									term={ termPricing }
									isReferralMode={ isReferralMode }
									isAgencyApproved={ agencyApproved }
									isLegacyBilling={ agency?.billing_system === 'legacy' }
									open={ isCartOpen }
									onToggle={ setIsCartOpen }
									onRemove={ removeItem }
									onSetQuantity={ setItemQuantity }
								/>
							</Stack>
						</Stack>
					}
				/>
			}
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'pressable-usage-limit',
							...pressableUsageLimit,
							notice: <PressableUsageLimitNotice agency={ agency } />,
						},
					] }
				/>
			}
		>
			{ isReferralMode && section !== 'vip' && (
				<ReferralModeBand kind={ section === 'pressable' ? 'pressable' : 'hosting' } />
			) }
			{ /* A host's own page lists its plans right below, so its promos leave out the primary CTA. */ }
			<MarketplacePromos
				agencyId={ agencyId }
				logos={ PROMO_LOGOS[ section ?? 'all' ] }
				placement="hosting"
				hidePrimaryCta={ !! section }
			/>
			{ section ? (
				renderSection( section )
			) : (
				<HostCards
					owned={ ownedHosting }
					isReferralMode={ isReferralMode }
					onPick={ handleHostPick }
				/>
			) }
		</PageLayout>
	);
}
