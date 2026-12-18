import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import {
	FEATURE_LEGACY_STORAGE_200GB,
	getIntervalTypeForTerm,
	getPlan,
	is100Year,
	isFreePlanProduct,
	isStudentPlan,
	PLAN_ECOMMERCE,
	PLAN_ECOMMERCE_TRIAL_MONTHLY,
	PLAN_HOSTING_TRIAL_MONTHLY,
	PLAN_MIGRATION_TRIAL_MONTHLY,
	PLAN_WOOEXPRESS_MEDIUM,
	PLAN_WOOEXPRESS_MEDIUM_MONTHLY,
	PLAN_WOOEXPRESS_SMALL,
	PLAN_WOOEXPRESS_SMALL_MONTHLY,
	TYPE_BUSINESS,
	TYPE_ECOMMERCE,
	TYPE_FREE,
	TYPE_PERSONAL,
	TYPE_PREMIUM,
} from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { Plans } from '@automattic/data-stores';
import { withShoppingCart } from '@automattic/shopping-cart';
import { useQuery } from '@tanstack/react-query';
import { addQueryArgs } from '@wordpress/url';
import { localize } from 'i18n-calypso';
import { Component, type ComponentProps } from 'react';
import { connect } from 'react-redux';
import DocumentHead from 'calypso/components/data/document-head';
import QueryProducts from 'calypso/components/data/query-products-list';
import QuerySitePurchases from 'calypso/components/data/query-site-purchases';
import EmptyContent from 'calypso/components/empty-content';
import Main from 'calypso/components/main';
import { isPartnerPurchase } from 'calypso/dashboard/utils/purchase';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import TrackComponentView from 'calypso/lib/analytics/track-component-view';
import { PerformanceTrackerStop } from 'calypso/lib/performance-tracking';
import { isPlansPageUntangled } from 'calypso/lib/plans/untangling-plans-experiment';
import { getLaunchDestination } from 'calypso/lib/site-launch/destination';
import PlansNavigation from 'calypso/my-sites/plans/navigation';
import P2PlansMain from 'calypso/my-sites/plans/p2-plans-main';
import PlansFeaturesMain from 'calypso/my-sites/plans-features-main';
import {
	getCheckoutAttributionTracksProps,
	type CheckoutAttribution,
} from 'calypso/my-sites/plans-features-main/hooks/use-generate-action-callback';
import { getScheduledTermChangeMonths } from 'calypso/my-sites/plans-features-main/scheduled-term-change';
import { FeatureBreadcrumb } from 'calypso/sites/hooks/breadcrumbs/use-set-feature-breadcrumb';
import CurrentPlanPanel from 'calypso/sites/plan/components/current-plan-panel';
import { useSelector } from 'calypso/state';
import { getRawByPurchaseId } from 'calypso/state/purchases/selectors';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getCurrentLocaleSlug from 'calypso/state/selectors/get-current-locale-slug';
import getCurrentPlanTerm from 'calypso/state/selectors/get-current-plan-term';
import getDomainFromHomeUpsellInQuery from 'calypso/state/selectors/get-domain-from-home-upsell-in-query';
import isEligibleForWpComMonthlyPlan from 'calypso/state/selectors/is-eligible-for-wpcom-monthly-plan';
import isSiteWpcomAtomic from 'calypso/state/selectors/is-site-wpcom-atomic';
import isSiteWPForTeams from 'calypso/state/selectors/is-site-wpforteams';
import siteHasFeature from 'calypso/state/selectors/site-has-feature';
import { fetchSitePlans } from 'calypso/state/sites/plans/actions';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import { isJetpackSite } from 'calypso/state/sites/selectors';
import { getSelectedSite, getSelectedSiteId } from 'calypso/state/ui/selectors';
import CalypsoShoppingCartProvider from '../checkout/calypso-shopping-cart-provider';
import withCartKey from '../checkout/with-cart-key';
import DomainUpsellDialog from './components/domain-upsell-dialog';
import PlansHeader from './components/plans-header';
import ECommerceTrialPlansPage from './ecommerce-trial';
import ModernizedLayout from './modernized-layout';
import StudentPlansPage from './student-plans-page';
import BusinessTrialPlansPage from './trials/business-trial-plans-page';
import WooExpressPlansPage from './woo-express-plans-page';
import type { Purchase } from '@automattic/api-core';
import type { PlanSlug } from '@automattic/calypso-products';
import type { Context } from '@automattic/calypso-router';
import type { SiteDetails } from '@automattic/data-stores';
import type { WithShoppingCartProps } from '@automattic/shopping-cart';
import type { AppState } from 'calypso/types';
import type { LocalizeProps } from 'i18n-calypso';

import './style.scss';

// Plan tiers from lowest to highest, used to filter the visible plans list
const PLAN_TIERS = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];

type CurrentPlan = ReturnType< typeof Plans.useCurrentPlan >;
type IntervalType = ComponentProps< typeof PlansFeaturesMain >[ 'intervalType' ];

// The terms the plans grid can be shown in. `getIntervalTypeForTerm` can also
// report '100yearly', which the grid has no column for.
const SUPPORTED_INTERVAL_TYPES = [ 'monthly', 'yearly', '2yearly', '3yearly' ] as const;

const isSupportedIntervalType = ( interval: string | null | undefined ): interval is IntervalType =>
	SUPPORTED_INTERVAL_TYPES.some( ( supported ) => supported === interval );

interface OwnProps {
	checkoutAttribution?: CheckoutAttribution;
	context: Context;
	coupon?: string;
	currentPlan: CurrentPlan;
	customerType?: string;
	discountEndDate?: Date;
	intervalType?: IntervalType;
	isPreviewSite?: boolean;
	jetpackAppPlans?: boolean;
	pluginSlug?: string;
	redirectTo?: string;
	redirectToAddDomainFlow?: boolean;
	selectedFeature?: string;
	selectedPlan?: PlanSlug;
	selectedSiteId: number | null;
}

interface ConnectedProps {
	canAccessPlans: boolean;
	domainFromHomeUpsellFlow: string | null;
	fetchSitePlans: ( siteId: number ) => void;
	isFreePlan: boolean;
	isJetpackNotAtomic: boolean | null;
	isSiteEligibleForMonthlyPlan: boolean;
	canScheduleMonthlyPlan: boolean;
	isUntangled: boolean;
	isWPForTeamsSite: boolean | null;
	locale: string;
	purchase: Purchase | null | undefined;
	selectedSite: SiteDetails | null | undefined;
	siteHasLegacyStorage: boolean;
}

type Props = OwnProps & ConnectedProps & LocalizeProps & WithShoppingCartProps;

class PlansComponent extends Component< Props > {
	static defaultProps = {
		intervalType: 'yearly',
	};

	componentDidMount() {
		const { currentPlan, selectedSite } = this.props;
		this.redirectIfInvalidPlanInterval();
		if ( ! currentPlan && selectedSite ) {
			this.props.fetchSitePlans( selectedSite.ID );
		}

		// Scroll to the top
		if ( typeof window !== 'undefined' ) {
			window.scrollTo( 0, 0 );
		}
	}

	componentDidUpdate() {
		this.redirectIfInvalidPlanInterval();
	}

	isInvalidPlanInterval() {
		const { canScheduleMonthlyPlan, isSiteEligibleForMonthlyPlan, intervalType, selectedSite } =
			this.props;

		if ( 'monthly' === intervalType && selectedSite ) {
			// This is the reason isInvalidPlanInterval even exists and the redirection isn't handled at controller level
			return ! isSiteEligibleForMonthlyPlan && ! canScheduleMonthlyPlan;
		}
	}

	redirectIfInvalidPlanInterval() {
		const { selectedSite, context } = this.props;

		if ( this.isInvalidPlanInterval() ) {
			// Keep the query, e.g. the source of an agent's upgrade link.
			const query = context.querystring ? `?${ context.querystring }` : '';
			page.redirect( `/plans/yearly/${ selectedSite?.slug }${ query }` );
		}
	}

	onSelectPlan = ( item: { product_slug: string } ) => {
		const {
			selectedSite,
			context: {
				query: { discount },
			},
		} = this.props;
		const checkoutPath = `/checkout/${ selectedSite?.slug }/${ item.product_slug }/`;

		page(
			discount
				? addQueryArgs( checkoutPath, {
						coupon: discount,
					} )
				: checkoutPath
		);
	};

	renderPlaceholder = () => {
		return (
			<div>
				<Main wideLayout>
					<div id="plans" className="plans plans__has-sidebar" />
				</Main>
			</div>
		);
	};

	renderPlansMain() {
		const { selectedSite, isUntangled, isWPForTeamsSite, isFreePlan, currentPlan } = this.props;

		if ( isEnabled( 'p2/p2-plus' ) && isWPForTeamsSite ) {
			return (
				<P2PlansMain
					// None of these props appear to be used by the P2PlansMain component.
					// We should consider removing them.
					selectedPlan={ this.props.selectedPlan }
					redirectTo={ this.props.redirectTo }
					site={ selectedSite }
					coupon={ this.props.coupon }
					discountEndDate={ this.props.discountEndDate }
				/>
			);
		}

		// The Jetpack mobile app wants to display a specific selection of plans
		const plansIntent = this.props.jetpackAppPlans ? 'plans-jetpack-app' : null;

		// De-emphasize the current plan card: relabel it instead of spotlighting it.
		const highlightLabelOverrides = currentPlan?.productSlug
			? { [ currentPlan.productSlug ]: this.props.translate( 'Current plan' ) }
			: undefined;

		// Filter the visible plan tiers to those at or above the current plan.
		const currentTier = getPlan( currentPlan?.productSlug ?? '' )?.type;
		const visiblePlanTiers =
			currentTier && PLAN_TIERS.includes( currentTier )
				? PLAN_TIERS.slice( PLAN_TIERS.indexOf( currentTier ) )
				: PLAN_TIERS;

		return (
			<PlansFeaturesMain
				isInSiteDashboard={ isUntangled }
				redirectToAddDomainFlow={ this.props.redirectToAddDomainFlow }
				customerType={ this.props.customerType }
				intervalType={ this.props.intervalType }
				selectedFeature={ this.props.selectedFeature }
				selectedPlan={ this.props.selectedPlan }
				redirectTo={ this.props.redirectTo }
				pluginSlug={ this.props.pluginSlug }
				checkoutAttribution={ this.props.checkoutAttribution }
				coupon={ this.props.coupon }
				discountEndDate={ this.props.discountEndDate }
				siteId={ selectedSite?.ID }
				plansWithScroll={ false }
				showLegacyStorageFeature={ this.props.siteHasLegacyStorage }
				intent={ plansIntent }
				highlightLabelOverrides={ highlightLabelOverrides }
				hideFreePlan={
					this.props.isPreviewSite || ! visiblePlanTiers.includes( TYPE_FREE ) || undefined
				}
				hidePersonalPlan={ ! visiblePlanTiers.includes( TYPE_PERSONAL ) || undefined }
				hidePremiumPlan={ ! visiblePlanTiers.includes( TYPE_PREMIUM ) || undefined }
				hideBusinessPlan={ ! visiblePlanTiers.includes( TYPE_BUSINESS ) || undefined }
				hideEnterprisePlan={ !! isFreePlan }
				hideEcommercePlan={ !! isFreePlan }
				showPlanTypeSelectorDropdown={ isEnabled( 'onboarding/interval-dropdown' ) }
			/>
		);
	}

	getIntervalForWooExpressPlans() {
		const { intervalType } = this.props;

		// Only accept monthly or yearly for the interval; otherwise let the component provide a default.
		const interval =
			intervalType === 'monthly' || intervalType === 'yearly' ? intervalType : undefined;

		return interval;
	}

	renderEcommerceTrialPage() {
		const { selectedSite, purchase } = this.props;

		if ( ! selectedSite || ! purchase ) {
			return this.renderPlaceholder();
		}

		const interval = this.getIntervalForWooExpressPlans();

		return (
			<ECommerceTrialPlansPage
				isWooExpressTrial={ !! purchase?.is_woo_express_trial }
				interval={ interval }
				site={ selectedSite }
			/>
		);
	}

	renderBusinessTrialPage() {
		const { selectedSite } = this.props;

		if ( ! selectedSite ) {
			return this.renderPlaceholder();
		}

		return <BusinessTrialPlansPage selectedSite={ selectedSite } />;
	}

	renderWooExpressPlansPage() {
		const { currentPlan, selectedSite, isSiteEligibleForMonthlyPlan } = this.props;

		if ( ! selectedSite || ! currentPlan ) {
			return this.renderPlaceholder();
		}

		const interval = this.getIntervalForWooExpressPlans();

		return (
			<WooExpressPlansPage
				currentPlan={ currentPlan }
				interval={ interval }
				selectedSite={ selectedSite }
				showIntervalToggle={ isSiteEligibleForMonthlyPlan }
			/>
		);
	}

	renderStudentPlansPage() {
		const { currentPlan, selectedSite, intervalType } = this.props;

		if ( ! selectedSite || ! currentPlan ) {
			return this.renderPlaceholder();
		}

		return (
			<StudentPlansPage
				currentPlan={ currentPlan }
				selectedSite={ selectedSite }
				intervalType={ intervalType }
				isOwner={ selectedSite.plan?.user_is_owner }
				coupon={ this.props.coupon }
				redirectTo={ this.props.redirectTo }
				pluginSlug={ this.props.pluginSlug }
				checkoutAttribution={ this.props.checkoutAttribution }
				discountEndDate={ this.props.discountEndDate }
			/>
		);
	}

	renderMainContent( {
		isEcommerceTrial,
		isBusinessTrial,
		isWooExpressPlan,
		isStudent,
		isA4APlan,
		is100YearPlan,
	}: Record< string, boolean | null | undefined > ) {
		if ( isEcommerceTrial ) {
			return this.renderEcommerceTrialPage();
		}
		if ( isWooExpressPlan ) {
			return this.renderWooExpressPlansPage();
		}
		if ( isBusinessTrial ) {
			return this.renderBusinessTrialPage();
		}
		if ( isStudent ) {
			return this.renderStudentPlansPage();
		}
		if ( isA4APlan || is100YearPlan ) {
			return null;
		}

		return this.renderPlansMain();
	}

	render() {
		const { isUntangled, selectedSite, translate } = this.props;
		return (
			<>
				<DocumentHead title={ translate( 'Plans', { textOnly: true } ) } />
				{ isUntangled && selectedSite && (
					<FeatureBreadcrumb siteId={ selectedSite.ID } title={ translate( 'Plan' ) } />
				) }
				{ this.renderContent() }
			</>
		);
	}

	renderContent() {
		const {
			selectedSite,
			translate,
			canAccessPlans,
			isUntangled,
			currentPlan,
			isJetpackNotAtomic,
			isFreePlan,
			domainFromHomeUpsellFlow,
			purchase,
		} = this.props;

		if ( ! selectedSite || this.isInvalidPlanInterval() || ! currentPlan ) {
			return this.renderPlaceholder();
		}

		const currentPlanSlug = selectedSite?.plan?.product_slug;
		const isEcommerceTrial = currentPlanSlug === PLAN_ECOMMERCE_TRIAL_MONTHLY;
		const isBusinessTrial =
			currentPlanSlug === PLAN_MIGRATION_TRIAL_MONTHLY ||
			currentPlanSlug === PLAN_HOSTING_TRIAL_MONTHLY;
		const isWooExpressPlan = [
			PLAN_WOOEXPRESS_MEDIUM,
			PLAN_WOOEXPRESS_MEDIUM_MONTHLY,
			PLAN_WOOEXPRESS_SMALL,
			PLAN_WOOEXPRESS_SMALL_MONTHLY,
		].includes( currentPlanSlug ?? '' );
		const isStudent = isStudentPlan( currentPlan.productSlug ?? '' );
		const wooExpressSubHeaderText = translate(
			"Discover what's available in your Woo Express plan."
		);
		const entrepreneurTrialSubHeaderText =
			// translators: %(planName)s is a plan name. E.g. Commerce plan.
			translate( "Discover what's available in your %(planName)s plan.", {
				args: {
					planName: getPlan( PLAN_ECOMMERCE )?.getTitle() ?? '',
				},
			} );

		const isWooExpressTrial = purchase?.is_woo_express_trial;
		const isA4APlan = purchase && isPartnerPurchase( purchase );
		const is100YearPlan = purchase && is100Year( purchase );

		// Use the Woo Express subheader text if the current plan has the Performance or trial plans or fallback to the default subheader text.
		let subHeaderText = null;
		if ( isWooExpressPlan || isEcommerceTrial ) {
			subHeaderText = isWooExpressTrial ? wooExpressSubHeaderText : entrepreneurTrialSubHeaderText;
		}

		// Hide for WooExpress plans and Entrepreneur trials that are not WooExpress trials
		const isEntrepreneurTrial = isEcommerceTrial && ! purchase?.is_woo_express_trial;
		const showPlansNavigation = ! isUntangled && ! ( isWooExpressPlan || isEntrepreneurTrial );

		return (
			<div>
				{ ! isUntangled && ! isJetpackNotAtomic && <ModernizedLayout /> }
				{ selectedSite.ID && <QuerySitePurchases siteId={ selectedSite.ID } /> }
				<PageViewTracker path="/plans/:site" title="Plans" />
				{ /** QueryProducts added to ensure currency-code state gets populated for usages of getCurrentUserCurrencyCode */ }
				<QueryProducts />
				<TrackComponentView
					eventName="calypso_plans_view"
					eventProperties={ {
						current_plan_slug: currentPlanSlug || null,
						is_site_on_paid_plan: !! ( currentPlanSlug && ! isFreePlan ),
						...getCheckoutAttributionTracksProps( this.props.checkoutAttribution ),
					} }
				/>
				{ domainFromHomeUpsellFlow && <DomainUpsellDialog domain={ selectedSite.slug } /> }
				{ canAccessPlans && (
					<div>
						{ isUntangled && <CurrentPlanPanel /> }
						{ ! isUntangled && (
							<PlansHeader
								domainFromHomeUpsellFlow={ domainFromHomeUpsellFlow ?? undefined }
								subHeaderText={ subHeaderText ?? undefined }
							/>
						) }
						<div
							id={ isUntangled ? 'site-plans' : 'plans' }
							className="plans plans__has-sidebar is-de-emphasized-current-plan"
						>
							{ showPlansNavigation && <PlansNavigation path={ this.props.context.path } /> }
							<Main fullWidthLayout={ ! isWooExpressTrial } wideLayout={ !! isWooExpressTrial }>
								{ this.renderMainContent( {
									isEcommerceTrial,
									isBusinessTrial,
									isWooExpressPlan,
									isStudent,
									isA4APlan,
									is100YearPlan,
								} ) }
								<PerformanceTrackerStop />
							</Main>
						</div>
					</div>
				) }
				{ ! canAccessPlans && (
					<EmptyContent title={ translate( 'You are not authorized to view this page' ) } />
				) }
			</div>
		);
	}
}

const ConnectedPlans = connect(
	( state: AppState, props: OwnProps ) => {
		const { currentPlan, selectedSiteId } = props;

		return {
			currentPlan,
			purchase: currentPlan?.purchaseId
				? getRawByPurchaseId( state, currentPlan.purchaseId )
				: null,
			selectedSite: getSelectedSite( state ),
			canAccessPlans: canCurrentUser( state, getSelectedSiteId( state ), 'manage_options' ),
			isUntangled: isPlansPageUntangled( state ),
			isWPForTeamsSite: isSiteWPForTeams( state, selectedSiteId ),
			isSiteEligibleForMonthlyPlan: isEligibleForWpComMonthlyPlan( state, selectedSiteId ),
			// The billing dropdown offers monthly to a site that can switch to it at renewal.
			canScheduleMonthlyPlan:
				!! selectedSiteId &&
				getScheduledTermChangeMonths( getPlansBySiteId( state, selectedSiteId )?.data ).has( 1 ),
			isJetpackNotAtomic: isJetpackSite( state, selectedSiteId, {
				treatAtomicAsJetpackSite: false,
			} ),
			isFreePlan: !! currentPlan && isFreePlanProduct( currentPlan ),
			domainFromHomeUpsellFlow: getDomainFromHomeUpsellInQuery( state ),
			siteHasLegacyStorage: siteHasFeature( state, selectedSiteId, FEATURE_LEGACY_STORAGE_200GB ),
			locale: getCurrentLocaleSlug( state ),
		};
	},
	{ fetchSitePlans }
)( withCartKey( withShoppingCart( localize( PlansComponent ) ) ) );

export default function PlansWrapper( props: Omit< OwnProps, 'currentPlan' | 'selectedSiteId' > ) {
	const { intervalType: intervalTypeFromProps } = props;
	const selectedSiteId = useSelector( getSelectedSiteId );
	const currentPlan = Plans.useCurrentPlan( { siteId: selectedSiteId } );

	/**
	 * For WP.com plans page, if intervalType is not explicitly specified in the URL,
	 * we want to show plans of the same term as plan that is currently active
	 * We want to show the highest term between the current plan and the longer plan term default experiment
	 */
	const intervalTypeForCurrentPlanTerm = useSelector( ( state ) =>
		getIntervalTypeForTerm( getCurrentPlanTerm( state, selectedSiteId ) )
	);
	const intervalType = intervalTypeFromProps ?? intervalTypeForCurrentPlanTerm;

	/**
	 * A preview site reads as Free, but it is already built and any paid plan keeps it. So it is
	 * offered only paid plans, and buying one ends where the launch flow does: My Home, celebrating
	 * the launch, rather than the generic thank-you page. Only an Atomic site on Free can be a
	 * preview, so only one asks.
	 */
	const site = useSelector( getSelectedSite );
	const isAtomic = useSelector( ( state ) => isSiteWpcomAtomic( state, selectedSiteId ) );
	const couldBePreview = isAtomic && !! currentPlan && isFreePlanProduct( currentPlan );
	const { data: wowFunnelPending } = useQuery( {
		...wowFunnelPendingQuery(),
		enabled: couldBePreview,
	} );
	const isPreviewSite =
		couldBePreview &&
		!! wowFunnelPending?.preview_sites?.some( ( preview ) => preview.blog_id === selectedSiteId );

	return (
		<CalypsoShoppingCartProvider>
			<ConnectedPlans
				{ ...props }
				currentPlan={ currentPlan }
				isPreviewSite={ isPreviewSite }
				redirectTo={
					props.redirectTo ??
					( isPreviewSite && site?.slug
						? getLaunchDestination( { siteSlug: site.slug } )
						: undefined )
				}
				selectedSiteId={ selectedSiteId }
				intervalType={ isSupportedIntervalType( intervalType ) ? intervalType : undefined }
			/>
		</CalypsoShoppingCartProvider>
	);
}
