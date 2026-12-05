import { DotcomPlans, JetpackPlans, WooHostedPlans } from '@automattic/api-core';
import { siteCurrentPlanQuery, siteByIdQuery, sitePurchasesQuery } from '@automattic/api-queries';
import { JetpackLogo } from '@automattic/components/src/logos/jetpack-logo';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Icon,
	Tooltip,
} from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { wordpress } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Link } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { useAppContext } from '../../../../app/context';
import { useLocale } from '../../../../app/locale';
import { purchasesRoute } from '../../../../app/router/me';
import Grid from '../../../../components/grid';
import OverviewCard from '../../../../components/overview-card';
import { getPurchaseExpiryStatusText } from '../../../../components/purchase-expiry-status';
import RouterLinkButton from '../../../../components/router-link-button';
import { formatDate } from '../../../../utils/datetime';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { wpcomLink } from '../../../../utils/link';
import {
	getJetpackProductsForSite,
	getSitePlanDisplayName,
	JETPACK_PRODUCTS,
} from '../../../../utils/site-plan';
import { isSelfHostedJetpackConnected } from '../../../../utils/site-types';
import { getSitePlanUrl } from '../../../../utils/site-url';
import { getPreviewLaunchUrl, useSiteIsPreview } from '../../../site-fields/plan-awaiting-checkout';
import SiteStorageStat from '../../../storage/components/site-storage-stat';
import SiteBandwidthStat from './site-bandwidth-stat';
import type { Purchase, Site } from '@automattic/api-core';
import type { MouseEvent } from 'react';
import './style.scss';

function getJetpackProductsDescription( products: typeof JETPACK_PRODUCTS ) {
	if ( products.length === JETPACK_PRODUCTS.length ) {
		return __( 'The full Jetpack suite with everything you need to grow your business.' );
	}

	if ( products.length === 0 ) {
		return __( 'Enhance your site with Jetpack security, performance, and growth tools.' );
	}

	if ( products.length === 1 ) {
		return products[ 0 ].description;
	}

	return `${ products.map( ( product ) => product.label ).join( ', ' ) }.`;
}

function SitePlanStats( { site }: { site: Site } ) {
	return (
		<VStack spacing={ 4 }>
			<SiteStorageStat site={ site } />
			<SiteBandwidthStat site={ site } />
		</VStack>
	);
}

function useHasBillingRoutes() {
	const { supports } = useAppContext();
	return !! supports.me && !! supports.me.billing;
}

// Without billing routes, every plan link leaves the app, onboarding ones included,
// so it opens in a new tab.
function usePlanLinkProps( site: Site, purchase?: Purchase ) {
	const hasBillingRoutes = useHasBillingRoutes();
	const url = getSitePlanUrl( site, purchase, { hasBillingRoutes } );
	return hasBillingRoutes ? { link: url } : { externalLink: url };
}

function SeeAllPurchasesLink( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const hasBillingRoutes = useHasBillingRoutes();

	const handleClick = () => {
		recordTracksEvent( 'calypso_dashboard_site_overview_see_all_purchases_click' );
	};

	if ( isDashboardBackport() ) {
		return (
			<Button
				variant="link"
				href={ `/purchases/subscriptions/${ site.slug }` }
				onClick={ handleClick }
			>
				{ __( 'See all purchases' ) }
			</Button>
		);
	}

	if ( ! hasBillingRoutes ) {
		return (
			<Link
				openInNewTab
				href={ wpcomLink( `/purchases/subscriptions/${ site.slug }` ) }
				onClick={ handleClick }
			>
				{ __( 'See all purchases' ) }
			</Link>
		);
	}

	return (
		<RouterLinkButton
			variant="link"
			to={ purchasesRoute.fullPath }
			search={ { site: site.ID } }
			onClick={ handleClick }
		>
			{ __( 'See all purchases' ) }
		</RouterLinkButton>
	);
}

function JetpackPlanCard( {
	site,
	purchase,
	isLoading,
}: {
	site: Site;
	purchase?: Purchase;
	isLoading: boolean;
} ) {
	const locale = useLocale();
	const hasEnTranslation = useHasEnTranslation();
	const products = getJetpackProductsForSite( site );
	const productsToDisplay = products.length > 0 ? products : JETPACK_PRODUCTS;

	return (
		<OverviewCard
			title={ __( 'Subscriptions' ) }
			icon={ <JetpackLogo /> }
			heading={ getSitePlanDisplayName( site ) }
			description={ getCardDescription( site, locale, hasEnTranslation, purchase ) }
			link={ getSitePlanUrl( site ) }
			tracksId="site-overview-plan"
			isLoading={ isLoading }
			bottom={
				<VStack spacing={ 3 }>
					<Grid
						className="jetpack-plan-card__icons"
						columns={ 4 }
						rows={ Math.ceil( productsToDisplay.length / 4 ) }
						gap="sm"
					>
						{ productsToDisplay.map( ( product ) => (
							<Tooltip key={ product.id } text={ product.label } placement="top">
								<div tabIndex={ -1 }>
									<Icon icon={ product.icon } />
								</div>
							</Tooltip>
						) ) }
					</Grid>
					<Text variant="muted" lineHeight="16px" size={ 12 }>
						{ getJetpackProductsDescription( products ) }
					</Text>
				</VStack>
			}
		/>
	);
}

function WpcomPlanCard( {
	site,
	purchase,
	hasPurchases,
	isLoading,
}: {
	site: Site;
	purchase?: Purchase;
	hasPurchases: boolean;
	isLoading: boolean;
} ) {
	const locale = useLocale();
	const hasEnTranslation = useHasEnTranslation();
	const planLinkProps = usePlanLinkProps( site, purchase );

	return (
		<OverviewCard
			title={ __( 'Plan' ) }
			icon={ wordpress }
			heading={ getSitePlanDisplayName( site ) }
			description={ getCardDescription( site, locale, hasEnTranslation, purchase ) }
			{ ...planLinkProps }
			tracksId="site-overview-plan"
			isLoading={ isLoading }
			bottom={
				<VStack spacing={ 3 }>
					<SitePlanStats site={ site } />
					{ hasPurchases && <SeeAllPurchasesLink site={ site } /> }
				</VStack>
			}
		/>
	);
}

function WpcomStagingSitePlanCard( { site }: { site: Site } ) {
	const { data: productionSite, isLoading: isLoadingProductionSite } = useQuery(
		siteByIdQuery( site.options?.wpcom_production_blog_id ?? 0 )
	);

	const description = sprintf(
		/* translators: %s: the site plan name */
		__( 'Included with your %s plan.' ),
		productionSite?.plan?.product_name_short ?? ''
	);

	return (
		<OverviewCard
			title={ __( 'Plan' ) }
			icon={ wordpress }
			heading={ getSitePlanDisplayName( site ) }
			description={ description }
			tracksId="site-overview-plan"
			isLoading={ isLoadingProductionSite }
			bottom={ <SitePlanStats site={ site } /> }
		/>
	);
}

// A preview reads as a Free site, but it is not one to upgrade: it is deleted unless a plan is
// bought for it, on the date the server gives.
function PreviewPlanCard( {
	site,
	expiresAt,
	shareUrl,
}: {
	site: Site;
	expiresAt: Date;
	shareUrl?: string;
} ) {
	const locale = useLocale();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();
	const deletionDate = formatDate( expiresAt, locale, { dateStyle: 'long' } );

	return (
		<OverviewCard
			title={ __( 'Plan' ) }
			icon={ wordpress }
			heading={ __( 'Preview' ) }
			description={
				shareUrl
					? createInterpolateElement(
							sprintf(
								/* translators: %s: the date the preview site is deleted, e.g. "December 16, 2026" */
								__( 'Choose a plan by %s to keep your site. <copyLink>Copy share link</copyLink>' ),
								deletionDate
							),
							{
								copyLink: (
									<Button
										style={ { fontSize: 'inherit' } }
										variant="link"
										onClick={ ( event: MouseEvent< HTMLButtonElement > ) => {
											// The button sits inside the card's link: don't follow it or count a card click.
											event.preventDefault();
											event.stopPropagation();
											navigator.clipboard.writeText( shareUrl );
											recordTracksEvent(
												'calypso_dashboard_site_overview_preview_share_link_copy'
											);
											createSuccessNotice( __( 'Copied the share link to clipboard.' ), {
												type: 'snackbar',
											} );
										} }
									/>
								),
							}
						)
					: sprintf(
							/* translators: %s: the date the preview site is deleted, e.g. "December 16, 2026" */
							__( 'Choose a plan by %s to keep your site.' ),
							deletionDate
						)
			}
			externalLink={ getPreviewLaunchUrl( site ) }
			tracksId="site-overview-plan"
			bottom={ <SitePlanStats site={ site } /> }
		/>
	);
}

function AgencyPlanCard( { site, isLoading }: { site: Site; isLoading: boolean } ) {
	const { supports } = useAppContext();

	return (
		<OverviewCard
			title={ __( 'Development license' ) }
			icon={ wordpress }
			heading={ getSitePlanDisplayName( site ) }
			description={ __( 'Managed by Automattic for Agencies.' ) }
			link={
				supports.agency ? `/sites/${ site.slug }/settings/site-visibility` : getSitePlanUrl( site )
			}
			tracksId="site-overview-plan"
			isLoading={ isLoading }
			bottom={ <SitePlanStats site={ site } /> }
		/>
	);
}

export default function PlanCard( { site }: { site: Site } ) {
	const { data: plan, isLoading: isLoadingPlan } = useQuery( siteCurrentPlanQuery( site.ID ) );
	const { data: purchases, isLoading: isLoadingPurchases } = useQuery(
		sitePurchasesQuery( site.ID )
	);
	const purchase = purchases?.find( ( sitePurchase ) => sitePurchase.ID === plan?.id );

	// Until this answers, a preview would read as a Free site.
	const { isLoading: isLoadingPreview, expiresAt, shareUrl } = useSiteIsPreview( site );

	const isLoading = isLoadingPlan || isLoadingPurchases || isLoadingPreview;

	if ( site.is_a4a_dev_site ) {
		return <AgencyPlanCard site={ site } isLoading={ isLoading } />;
	}

	if ( isSelfHostedJetpackConnected( site ) ) {
		return <JetpackPlanCard site={ site } purchase={ purchase } isLoading={ isLoading } />;
	}

	if ( site.is_wpcom_staging_site ) {
		return <WpcomStagingSitePlanCard site={ site } />;
	}

	if ( expiresAt ) {
		return <PreviewPlanCard site={ site } expiresAt={ expiresAt } shareUrl={ shareUrl } />;
	}

	return (
		<WpcomPlanCard
			site={ site }
			purchase={ purchase }
			hasPurchases={ ( purchases?.length ?? 0 ) > 0 }
			isLoading={ isLoading }
		/>
	);
}

function getCardDescription(
	site: Site,
	locale: string,
	hasEnTranslation: ( single: string ) => boolean,
	purchase?: Purchase
) {
	switch ( site.plan?.product_slug ) {
		case DotcomPlans.FREE_PLAN:
			return __( 'Upgrade to access all hosting features.' );
		case JetpackPlans.PLAN_JETPACK_FREE:
			return getJetpackProductsForSite( site ).length > 0
				? __( 'Manage subscriptions.' )
				: __( 'Upgrade to access more Jetpack tools.' );
		case WooHostedPlans.WOO_HOSTED_FREE_PLAN:
			return __( 'Upgrade to keep your online store.' );
	}

	if ( purchase ) {
		return getPurchaseExpiryStatusText( purchase, locale, hasEnTranslation );
	}

	return undefined;
}
