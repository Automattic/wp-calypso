import {
	cancelAndRefundPurchaseMutation,
	downgradeInfoQuery,
	purchaseCancelFeaturesQuery,
	purchaseQuery,
	setDelayedDowngradeMutation,
	siteFeaturesQuery,
	sitePlanChangeFeaturesQuery,
	userPurchasesQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import {
	chooseDefaultCustomerType,
	getPlan,
	isFreePlan,
	isPersonalPlan,
	isPremiumPlan,
	PLAN_PERSONAL,
	PLAN_FREE,
	type PlanSlug,
	type UrlFriendlyTermType,
	isValidFeatureKey,
	getFeaturesList,
	isWooExpressPlan,
	getPlanFeaturesGroupedForFeaturesGrid,
	getWooExpressFeaturesGroupedForComparisonGrid,
	getPlanFeaturesGroupedForComparisonGrid,
	getWooExpressFeaturesGroupedForFeaturesGrid,
	getWooHostedFeaturesGroupedForFeaturesGrid,
	getWooHostedFeaturesGroupedForComparisonGrid,
	getSimplifiedPlanFeaturesGroupedForFeaturesGrid,
	getWordPressHostingFeaturesGroupedForFeaturesGrid,
	isWooHostedPlan,
	isWooHostedFreePlan,
	isWpcomEnterpriseGridPlan,
	isEcommercePlan,
	planHasFeature,
} from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { Button, Spinner } from '@automattic/components';
import { WpcomPlansUI, AddOns, Plans } from '@automattic/data-stores';
import { formatCurrency } from '@automattic/number-formatters';
import { DOMAIN_FLOW, isAnyHostingFlow, ONBOARDING_FLOW } from '@automattic/onboarding';
import {
	FeaturesGrid,
	ComparisonGrid,
	PlanTypeSelector,
	useGridPlansForFeaturesGrid,
	useGridPlansForComparisonGrid,
	useGridPlanForSpotlight,
	usePlanBillingPeriod,
	hasTailoredFeatureList,
} from '@automattic/plans-grid-next';
import { useMobileBreakpoint } from '@automattic/viewport-react';
import styled from '@emotion/styled';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { getQueryArg, hasQueryArg } from '@wordpress/url';
import clsx from 'clsx';
import { localize, useTranslate, type TranslateResult } from 'i18n-calypso';
import { memo, ReactNode, type ComponentProps } from 'react';
import { useSelector, useDispatch as useReduxDispatch } from 'react-redux';
import AsyncLoad from 'calypso/components/async-load';
import QueryActivePromotions from 'calypso/components/data/query-active-promotions';
import QueryProductsList from 'calypso/components/data/query-products-list';
import QuerySitePlans from 'calypso/components/data/query-site-plans';
import QuerySites from 'calypso/components/data/query-sites';
import { useLocalizedMoment } from 'calypso/components/localized-moment';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { retargetViewPlans } from 'calypso/lib/analytics/ad-tracking';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { planItem as getCartItemForPlan } from 'calypso/lib/cart-values/cart-items';
import {
	BLACK_FRIDAY_2026_COUPON,
	isBlackFriday2026Active,
} from 'calypso/lib/promotions/black-friday-2026';
import scrollIntoViewport from 'calypso/lib/scroll-into-viewport';
import { getSafeUrl } from 'calypso/lib/site-launch/destination';
import { addQueryArgs } from 'calypso/lib/url';
import { managePurchase } from 'calypso/me/purchases/paths';
import PlanNotice from 'calypso/my-sites/plans-features-main/components/plan-notice';
import {
	shouldForceDefaultPlansBasedOnIntent,
	hideEscapeHatchForIntent,
	ensureCompatibleIntervalType,
	reverseGridPlanOrder,
} from 'calypso/my-sites/plans-features-main/components/utils/utils';
import { useFreeTrialPlanSlugs } from 'calypso/my-sites/plans-features-main/hooks/use-free-trial-plan-slugs';
import usePlanDifferentiatorsExperiment from 'calypso/my-sites/plans-features-main/hooks/use-plan-differentiators-experiment';
import usePlanTypeDestinationCallback from 'calypso/my-sites/plans-features-main/hooks/use-plan-type-destination-callback';
import usePlansGridRedesignExperiment from 'calypso/my-sites/plans-features-main/hooks/use-plans-grid-redesign-experiment';
import useWooBundleExperiment from 'calypso/my-sites/plans-features-main/hooks/use-woo-bundle-experiment';
import { getCurrentUserName } from 'calypso/state/current-user/selectors';
import { errorNotice } from 'calypso/state/notices/actions';
import canUpgradeToPlan from 'calypso/state/selectors/can-upgrade-to-plan';
import getDomainFromHomeUpsellInQuery from 'calypso/state/selectors/get-domain-from-home-upsell-in-query';
import getPreviousRoute from 'calypso/state/selectors/get-previous-route';
import isDomainOnlySiteSelector from 'calypso/state/selectors/is-domain-only-site';
import isEligibleForWpComMonthlyPlan from 'calypso/state/selectors/is-eligible-for-wpcom-monthly-plan';
import { isUserEligibleForFreeHostingTrial } from 'calypso/state/selectors/is-user-eligible-for-free-hosting-trial';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import { getSiteOption, getSiteSlug } from 'calypso/state/sites/selectors';
import ComparisonGridToggle from './components/comparison-grid-toggle';
import DowngradeConfirmationModal from './components/downgrade-confirmation-modal';
import FeatureLossConfirmationModal from './components/feature-loss-confirmation-modal';
import PlanUpsellModal from './components/plan-upsell-modal';
import { useModalResolutionCallback } from './components/plan-upsell-modal/hooks/use-modal-resolution-callback';
import PlansPageSubheader from './components/plans-page-subheader';
import useCheckPlanAvailabilityForPurchase from './hooks/use-check-plan-availability-for-purchase';
import useDefaultWpcomPlansIntent from './hooks/use-default-wpcom-plans-intent';
import useFilteredDisplayedIntervals from './hooks/use-filtered-displayed-intervals';
import useGenerateActionHook from './hooks/use-generate-action-hook';
import usePlanFromUpsells from './hooks/use-plan-from-upsells';
import usePlanIntentFromSiteMeta from './hooks/use-plan-intent-from-site-meta';
import { useRenewalPricingExperiment } from './hooks/use-renewal-price-experiment';
import useSelectedFeature from './hooks/use-selected-feature';
import useGetFreeSubdomainSuggestion from './hooks/use-suggested-free-domain-from-paid-domain';
import {
	getSitePlanNameWithTerm,
	getSitePlanRenewalPriceWithTerm,
	isScheduledOnlyPlanChange,
	isScheduledTermChangeEnabled,
	isShorterTermPlanChange,
} from './scheduled-term-change';
import type { CheckoutAttribution } from './hooks/use-generate-action-callback';
import type { PlanChangeLostFeature } from '@automattic/api-core';
import type {
	PlansIntent,
	DataResponse,
	SupportedUrlFriendlyTermType,
	GridPlan,
} from '@automattic/plans-grid-next';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import type { IAppState } from 'calypso/state/types';
import './style.scss';

// Matches `CREDITS_UPGRADE_SOURCE` in `@automattic/agents-manager`.
const AI_CREDITS_UPGRADE_SOURCE = 'wp_ai_credits';

const loadBlackFriday2026Banner = () =>
	import(
		/* webpackChunkName: "async-load-calypso-blocks-black-friday-2026-banner" */ 'calypso/blocks/black-friday-2026-banner'
	);

const PlanComparisonHeader = styled.h1`
	.plans .step-container .step-container__content &&,
	&& {
		font-size: 2rem;
		text-align: center;
		margin: 48px 0;
	}
`;
export interface PlansFeaturesMainProps {
	highlightLabelOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	titleBadgeOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	taglineOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	siteId?: number | null;
	intent?: PlansIntent | null;
	isInSiteDashboard?: boolean;
	isInSignup?: boolean;
	isCustomDomainAllowedOnFreePlan?: boolean;
	plansWithScroll?: boolean;
	customerType?: string;
	basePlansPath?: string;
	selectedPlan?: PlanSlug;
	selectedFeature?: string;
	onUpgradeClick?: ( cartItems?: MinimalRequestCartProduct[] | null ) => void;
	redirectTo?: string;
	pluginSlug?: string;
	/** Purchase attribution (`source`, `ai_session_id`) forwarded to the upgrade checkout. */
	checkoutAttribution?: CheckoutAttribution;
	redirectToAddDomainFlow?: boolean;
	hidePlanTypeSelector?: boolean;
	paidDomainName?: string;
	freeSubdomain?: string;
	siteTitle?: string;
	signupFlowUserName?: string;
	flowName?: string | null;
	removePaidDomain?: () => void;
	setSiteUrlAsFreeDomainSuggestion?: ( freeDomainSuggestion: { domain_name: string } ) => void;
	isDomainTransfer?: boolean;
	isDomainMove?: boolean;
	isConnectedDomainMove?: boolean;
	intervalType?: Extract< UrlFriendlyTermType, 'monthly' | 'yearly' | '2yearly' | '3yearly' >;
	/**
	 * An array of intervals to be displayed in the plan type selector. Defaults to [ 'yearly', '2yearly', '3yearly', 'monthly' ]
	 */
	displayedIntervals?: Array<
		Extract< UrlFriendlyTermType, 'monthly' | 'yearly' | '2yearly' | '3yearly' >
	>;
	planTypeSelector?: 'interval';
	discountEndDate?: Date;
	hidePlansFeatureComparison?: boolean;
	coupon?: string;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hideFreePlan?: boolean;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hidePersonalPlan?: boolean;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hidePremiumPlan?: boolean;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hideBusinessPlan?: boolean;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hideEcommercePlan?: boolean;

	/**
	 * @deprecated use intent mechanism instead
	 */
	hideEnterprisePlan?: boolean;
	isStepperUpgradeFlow?: boolean;
	isLaunchPage?: boolean | null;
	hideUnavailableFeatures?: boolean; // used to hide features that are not available, instead of strike-through as explained in #76206
	showLegacyStorageFeature?: boolean;
	isSpotlightOnCurrentPlan?: boolean;
	renderSiblingWhenLoaded?: () => ReactNode; // renders additional components as last dom node when plans grid dependecies are fully loaded
	/**
	 * Shows the plan type selector dropdown instead of the default toggle
	 */
	showPlanTypeSelectorDropdown?: boolean;
	onPlanIntervalUpdate?: ( path: string ) => void;
	onReady?: () => void;
	/**
	 * Called with the resolved plans intent (props, site metadata, upsell and the escape hatch
	 * applied) once it is known, and again whenever it changes.
	 */
	onIntentResolved?: ( intent: PlansIntent ) => void;

	/*
	 * Shows the free plan as a plain text anchor instead of a plan card.
	 * It's outside of the intent system since it is about the way the Free plan is presented, not the plan mix available to choose.
	 */
	deemphasizeFreePlan?: boolean;
	renderFreePlanCtaInStepContainerV2?: boolean;

	selectedThemeType?: string;
}

type CollapsibleComparisonGridProps = ComponentProps< typeof ComparisonGrid > & {
	isCollapsed: boolean;
};

// While collapsed, the grid stays mounted so that it opens fast, but skips most updates: re-rendering
// it would delay the response to every click on the page. It can't skip a change of site or plans,
// because its storage dropdowns set the default storage that the plan prices and the cart include.
const CollapsibleComparisonGrid = memo(
	function CollapsibleComparisonGrid( { isCollapsed, ...props }: CollapsibleComparisonGridProps ) {
		return <ComparisonGrid { ...props } />;
	},
	( previous, next ) =>
		next.isCollapsed &&
		previous.siteId === next.siteId &&
		previous.gridPlans.length === next.gridPlans.length &&
		previous.gridPlans.every( ( plan, index ) => {
			const nextPlan = next.gridPlans[ index ];
			return (
				plan.planSlug === nextPlan.planSlug &&
				plan.current === nextPlan.current &&
				plan.availableForPurchase === nextPlan.availableForPurchase &&
				plan.features.storageFeature?.getSlug() === nextPlan.features.storageFeature?.getSlug()
			);
		} )
);

const PlansFeaturesMain = ( {
	paidDomainName,
	freeSubdomain: signupFlowSubdomain,
	siteTitle,
	signupFlowUserName,
	flowName,
	removePaidDomain,
	setSiteUrlAsFreeDomainSuggestion,
	isDomainTransfer,
	isDomainMove,
	isConnectedDomainMove,
	onUpgradeClick,
	hidePlanTypeSelector,
	redirectTo,
	pluginSlug,
	checkoutAttribution,
	redirectToAddDomainFlow,
	siteId,
	selectedPlan,
	basePlansPath,
	selectedFeature,
	plansWithScroll,
	discountEndDate,
	highlightLabelOverrides,
	titleBadgeOverrides,
	taglineOverrides,
	hideFreePlan,
	hidePersonalPlan,
	hidePremiumPlan,
	hideBusinessPlan,
	hideEcommercePlan,
	hideEnterprisePlan,
	intent: intentFromProps, // do not set a default value for this prop here
	displayedIntervals = [ 'yearly', '2yearly', '3yearly', 'monthly' ],
	customerType = 'personal',
	planTypeSelector = 'interval',
	intervalType = 'yearly',
	hidePlansFeatureComparison = false,
	hideUnavailableFeatures = false,
	isInSiteDashboard = false,
	isInSignup = false,
	isCustomDomainAllowedOnFreePlan = false,
	isStepperUpgradeFlow = false,
	isLaunchPage = false,
	showLegacyStorageFeature = false,
	deemphasizeFreePlan,
	renderFreePlanCtaInStepContainerV2 = false,
	isSpotlightOnCurrentPlan,
	renderSiblingWhenLoaded,
	showPlanTypeSelectorDropdown = false,
	coupon,
	onPlanIntervalUpdate,
	selectedThemeType,
	onReady,
	onIntentResolved,
}: PlansFeaturesMainProps ) => {
	const [ isModalOpen, setIsModalOpen ] = useState( false );
	const [ pendingDowngradePlanSlug, setPendingDowngradePlanSlug ] = useState< PlanSlug | null >(
		null
	);
	/*
	 * An upgrade waiting for the user to acknowledge that it removes a feature their site uses. The
	 * click that opened the modal is parked on `resolveFeatureLoss`: calling it with false lets the
	 * purchase continue, true abandons it. See the feature-loss branch in showModalAndExit().
	 */
	const [ pendingFeatureLossUpgrade, setPendingFeatureLossUpgrade ] = useState< {
		planSlug: PlanSlug;
		lost: PlanChangeLostFeature[];
	} | null >( null );
	const resolveFeatureLoss = useRef< ( ( abandoned: boolean ) => void ) | null >( null );
	// TODO: Remove temporary eslint disable
	// eslint-disable-next-line
	const [ lastClickedPlan, setLastClickedPlan ] = useState< string | null >( null );
	const [ showPlansComparisonGrid, setShowPlansComparisonGrid ] = useState( false );
	const [ comparisonGridVisiblePlansCount, setComparisonGridVisiblePlansCount ] = useState<
		number | null
	>( null );
	const translate = useTranslate();
	const moment = useLocalizedMoment();
	const currentPlan = Plans.useCurrentPlan( { siteId } );

	const [ isRenewalPricingExperimentLoading, renewalPricingVariation ] =
		useRenewalPricingExperiment( flowName );

	const eligibleForWpcomMonthlyPlans = useSelector( ( state: IAppState ) =>
		isEligibleForWpComMonthlyPlan( state, siteId )
	);
	const siteSlug = useSelector( ( state: IAppState ) => getSiteSlug( state, siteId ) );
	// Undefined until the Jetpack release carrying this option is live, and for a site the store has
	// not loaded yet. Only an explicit false proves the site has nothing to lose.
	const isLegacyGatingSite = useSelector( ( state: IAppState ) =>
		siteId ? getSiteOption( state, siteId, 'is_legacy_gating_site' ) : undefined
	);
	const sitePlanSlug = currentPlan?.productSlug;
	const sitePlansData = useSelector( ( state: IAppState ) =>
		siteId ? getPlansBySiteId( state, siteId )?.data : null
	);
	const currentSitePlan = sitePlansData?.find( ( p ) => p.currentPlan );
	const isPlanExpired = !! currentSitePlan?.expired;

	// Refund-window instant downgrade: when the server reports the plan can be
	// downgraded instantly, the downgrade is performed via the cancel endpoint
	// instead of routing the user to checkout. This applies regardless of whether
	// any money would be refunded (e.g. comped plans, 100%-off coupons, or plans
	// paid entirely with credits).
	const reduxDispatch = useReduxDispatch();
	const queryClient = useQueryClient();
	const cancelAndRefundMutation = useMutation( cancelAndRefundPurchaseMutation() );
	const delayedDowngradeMutation = useMutation( setDelayedDowngradeMutation() );
	// Fire-and-forget: cancel any pending delayed downgrade without blocking
	// the main action. Used when the user takes any other plan action.
	const cancelDelayedDowngradeMutation = useMutation( setDelayedDowngradeMutation() );
	// Stays true from the moment the instant downgrade is confirmed until the page
	// navigates away, so the dialog can keep showing a loader across the mutation
	// AND the subsequent purchases refetch (the mutation's own isPending clears
	// before that refetch completes). Only reset on error.
	const [ isDowngrading, setIsDowngrading ] = useState( false );
	const currentPlanPurchaseId = currentPlan?.purchaseId;
	const { data: currentPurchase } = useQuery( {
		...purchaseQuery( currentPlanPurchaseId ?? 0 ),
		enabled: !! currentPlanPurchaseId,
	} );
	const isInstantDowngradeAvailable =
		!! currentPurchase && currentPurchase.is_instant_downgrade_available;
	const getScheduledOnlySitePlan = ( planSlug: PlanSlug | null ) => {
		if ( ! isScheduledTermChangeEnabled() || ! planSlug || isPlanExpired ) {
			return null;
		}
		const sitePlan = sitePlansData?.find( ( p ) => p.productSlug === planSlug );
		return isScheduledOnlyPlanChange( sitePlan ) ? sitePlan : null;
	};
	const pendingDowngradeSitePlan = sitePlansData?.find(
		( p ) => p.productSlug === pendingDowngradePlanSlug
	);
	const isPendingDowngradeScheduledOnly = !! getScheduledOnlySitePlan( pendingDowngradePlanSlug );
	const isPendingDowngradeTermChange =
		isScheduledTermChangeEnabled() &&
		isShorterTermPlanChange( currentSitePlan, pendingDowngradeSitePlan );
	// Three downgrade modes:
	//   'instant'  — server allows it now: cancel+refund via the cancel endpoint
	//   'checkout' — expired plan: route to checkout to purchase the new plan
	//   'delayed'  — active plan, no instant downgrade: schedule downgrade at renewal
	// Some targets, such as a shorter term, can only ever be scheduled for renewal.
	let downgradeMode: 'instant' | 'checkout' | 'delayed';
	if ( isPendingDowngradeScheduledOnly ) {
		downgradeMode = 'delayed';
	} else if ( isInstantDowngradeAvailable ) {
		downgradeMode = 'instant';
	} else if ( ! isPlanExpired ) {
		downgradeMode = 'delayed';
	} else {
		downgradeMode = 'checkout';
	}

	// The product the user is downgrading to, and the refund for changing to it
	// now, which differs from the purchase's full `refund_amount`.
	const downgradeTargetProductId = pendingDowngradePlanSlug
		? getPlan( pendingDowngradePlanSlug )?.getProductId()
		: undefined;
	const { data: downgradeInfo, isLoading: isDowngradeInfoLoading } = useQuery( {
		...downgradeInfoQuery( currentPlanPurchaseId ?? 0, downgradeTargetProductId ?? 0 ),
		enabled: !! currentPlanPurchaseId && !! downgradeTargetProductId && downgradeMode === 'instant',
		// The dialog stays open with its loader until the redirect after the change,
		// when a refetch would quote a change that has already been made.
		refetchOnWindowFocus: false,
		staleTime: Infinity,
	} );
	// The plans list offers a change now without pricing it, so the quote can still
	// refuse it, eg: when the new plan costs more than the refund. Such a change can
	// only be scheduled for the renewal.
	const isChangeNowRefused = downgradeMode === 'instant' && downgradeInfo?.can_change_now === false;
	if ( isChangeNowRefused ) {
		downgradeMode = 'delayed';
	}
	const downgradeRefundText =
		downgradeInfo?.can_change_now && downgradeInfo.refund_integer > 0
			? formatCurrency( downgradeInfo.refund_integer, downgradeInfo.refund_currency, {
					isSmallestUnit: true,
				} )
			: undefined;

	// The date a delayed downgrade will take effect. `renew_date` is the next
	// auto-renewal attempt date, which for annual plans is up to 30 days before
	// expiry; the downgrade happens on that renewal, so it's the accurate date.
	const downgradeRenewalDate = currentPurchase?.renew_date
		? moment( currentPurchase.renew_date ).format( 'LL' )
		: undefined;

	// For a term change, name the terms (two terms of the same plan share a
	// product name) and what the renewal will charge.
	const downgradeRenewalPriceText =
		isPendingDowngradeTermChange && pendingDowngradeSitePlan
			? getSitePlanRenewalPriceWithTerm(
					pendingDowngradeSitePlan,
					( amount, currencyCode ) =>
						formatCurrency( amount, currencyCode, { isSmallestUnit: true, stripZeros: true } ),
					translate
				)
			: null;
	const downgradeCurrentPlanName = String(
		isPendingDowngradeTermChange && currentSitePlan
			? getSitePlanNameWithTerm( currentSitePlan, translate )
			: ( currentSitePlan?.productName ?? '' )
	);
	const downgradeTargetPlanName = String(
		isPendingDowngradeTermChange && pendingDowngradeSitePlan
			? getSitePlanNameWithTerm( pendingDowngradeSitePlan, translate )
			: ( pendingDowngradeSitePlan?.productName ?? '' )
	);

	// Ignore dismiss requests (X/Escape/overlay) while an instant downgrade is in
	// flight so the loader stays visible until the redirect.
	const closeDowngradeModal = () => {
		if ( isDowngrading ) {
			return;
		}
		setPendingDowngradePlanSlug( null );
	};

	// Cancel any pending delayed downgrade before performing a different plan
	// action. Fire-and-forget: the subscription is changing anyway so we don't
	// need to wait for confirmation. Only called when a delayed downgrade is
	// actually pending to avoid unnecessary API calls.
	const cancelPendingDelayedDowngrade = () => {
		if ( currentPlanPurchaseId && currentPurchase?.is_delayed_downgrade_pending ) {
			cancelDelayedDowngradeMutation.mutate( {
				purchaseId: currentPlanPurchaseId,
				enabled: false,
			} );
		}
	};

	const getSafeDowngradeRedirect = () => {
		const redirectTarget = redirectTo ?? getQueryArg( window.location.href, 'redirect_to' );
		if ( typeof redirectTarget !== 'string' ) {
			return null;
		}
		const siteHostname = siteSlug?.split( '::' )[ 0 ];
		return getSafeUrl( redirectTarget, siteHostname && `https://${ siteHostname }` );
	};

	// Refund-window mode: perform the downgrade instantly via the cancel endpoint.
	const confirmInstantDowngrade = () => {
		const toProductId = downgradeTargetProductId;
		if ( ! currentPlanPurchaseId || ! toProductId ) {
			return;
		}
		recordTracksEvent( 'calypso_plan_features_downgrade_click', {
			current_plan: sitePlanSlug,
			downgrading_to: pendingDowngradePlanSlug,
			mode: 'instant',
		} );
		recordTracksEvent( 'calypso_purchases_downgrade_form_submit' );
		cancelPendingDelayedDowngrade();
		const blogId = currentPurchase?.blog_id;
		// Keep the dialog open with its loader until the redirect; only reset on error.
		setIsDowngrading( true );
		cancelAndRefundMutation.mutate(
			{
				purchaseId: currentPlanPurchaseId,
				options: { type: 'downgrade', to_product_id: toProductId },
			},
			{
				onSuccess: async () => {
					// Refetch purchases so we can resolve the newly-provisioned purchase,
					// needed both to substitute the `:purchaseId` placeholder below and to
					// deep-link to its settings page in the fallback. The dialog stays open
					// (showing its loader) throughout; the redirect below unmounts it.
					let newPurchase;
					try {
						const freshPurchases = await queryClient.fetchQuery( userPurchasesQuery() );
						newPurchase = freshPurchases?.find(
							( p ) =>
								String( p.product_id ) === String( toProductId ) &&
								String( p.blog_id ) === String( blogId )
						);
					} catch {
						// Ignore — fall through and navigate without the new purchase id.
					}

					// Honor the `redirect_to` the entry point provided so the user returns
					// to where they came from (e.g. the Dashboard purchase settings) with a
					// success notice. When this grid renders inside the Stepper the value is
					// only on the URL, not the `redirectTo` prop, so check both. The target
					// carries a `:purchaseId` placeholder (as checkout's pending page does),
					// which we substitute with the newly-provisioned purchase.
					const redirectTarget = getSafeDowngradeRedirect();
					if ( redirectTarget && ( newPurchase || ! redirectTarget.includes( ':purchaseId' ) ) ) {
						window.location.href = newPurchase
							? redirectTarget.replaceAll( ':purchaseId', String( newPurchase.ID ) )
							: redirectTarget;
						return;
					}

					// Fallback: deep-link to the new plan's settings page (or the plans
					// page) with a notice. Use `plan_changed` (not `downgraded`) so the
					// accurate "Your plan has been updated to X" notice shows: this is a
					// generic plan downgrade that may stay on annual billing, whereas
					// `downgraded=true` is reserved for the monthly-switch flow and reads
					// "You've switched to monthly billing."
					window.location.href =
						newPurchase && siteSlug
							? `${ managePurchase( siteSlug, newPurchase.ID ) }?plan_changed=true`
							: `/plans/${ siteSlug }?plan_changed=true`;
				},
				onError: ( error: Error ) => {
					setIsDowngrading( false );
					reduxDispatch( errorNotice( error.message ) );
				},
			}
		);
	};

	// Checkout mode: route the user to checkout to purchase the downgrade.
	const confirmCheckoutDowngrade = () => {
		const planPath = pendingDowngradePlanSlug;
		if ( ! planPath || ! siteSlug ) {
			return;
		}
		closeDowngradeModal();
		cancelPendingDelayedDowngrade();
		recordTracksEvent( 'calypso_plan_features_downgrade_click', {
			current_plan: sitePlanSlug,
			downgrading_to: pendingDowngradePlanSlug,
			mode: 'checkout',
		} );
		// Every /checkout link must carry redirect_to and cancel_to (per the links
		// guidelines) so exiting checkout behaves correctly. When this grid renders
		// inside the Stepper these arrive on the URL rather than as props, so read
		// both the prop and the current URL.
		const redirectTarget = redirectTo ?? getQueryArg( window.location.href, 'redirect_to' );
		const cancelTarget = getQueryArg( window.location.href, 'cancel_to' );
		const sourceTarget = getQueryArg( window.location.href, 'source' );
		const checkoutQuery: Record< string, string > = {};
		if ( coupon ) {
			checkoutQuery.coupon = coupon;
		}
		if ( typeof redirectTarget === 'string' ) {
			checkoutQuery.redirect_to = redirectTarget;
		}
		if ( typeof cancelTarget === 'string' ) {
			checkoutQuery.cancel_to = cancelTarget;
		}
		if ( typeof sourceTarget === 'string' && sourceTarget ) {
			checkoutQuery.source = sourceTarget;
		}
		// Use a full navigation rather than `page()` because this grid can be rendered
		// inside the Stepper, where the `page` router is not initialized.
		browserLocation.assign(
			addQueryArgs( checkoutQuery, `/checkout/${ siteSlug }/${ planPath }` )
		);
	};

	// Delayed mode: schedule the downgrade for end-of-term via the API.
	const confirmDelayedDowngrade = () => {
		const toProductId = downgradeTargetProductId;
		if ( ! currentPlanPurchaseId || ! toProductId ) {
			return;
		}
		recordTracksEvent( 'calypso_plan_features_downgrade_click', {
			current_plan: sitePlanSlug,
			downgrading_to: pendingDowngradePlanSlug,
			mode: 'delayed',
		} );
		setIsDowngrading( true );
		delayedDowngradeMutation.mutate(
			{ purchaseId: currentPlanPurchaseId, enabled: true, toProductId },
			{
				onSuccess: () => {
					// Redirect back to the purchase settings page (or the caller's
					// redirect_to) with a param so the notice layer can show a
					// confirmation message.
					const redirectTarget = getSafeDowngradeRedirect();
					if ( redirectTarget ) {
						// :purchaseId is a placeholder normally filled by the checkout
						// pending page; substitute it here since we skip checkout.
						const resolved = redirectTarget.replace(
							':purchaseId',
							String( currentPlanPurchaseId )
						);
						const sep = resolved.includes( '?' ) ? '&' : '?';
						window.location.href = `${ resolved }${ sep }delayed_downgrade_scheduled=true`;
						return;
					}
					window.location.href = siteSlug
						? `${ managePurchase(
								siteSlug,
								currentPlanPurchaseId
							) }?delayed_downgrade_scheduled=true`
						: `/plans/${ siteSlug }?delayed_downgrade_scheduled=true`;
				},
				onError: ( error: Error ) => {
					setIsDowngrading( false );
					reduxDispatch( errorNotice( error.message ) );
				},
			}
		);
	};

	const confirmDowngrade = () => {
		if ( downgradeMode === 'instant' ) {
			return confirmInstantDowngrade();
		}
		if ( downgradeMode === 'delayed' ) {
			return confirmDelayedDowngrade();
		}
		return confirmCheckoutDowngrade();
	};

	const userCanUpgradeToPersonalPlan = useSelector(
		( state: IAppState ) => siteId && canUpgradeToPlan( state, siteId, PLAN_PERSONAL )
	);
	const previousRoute = useSelector( ( state: IAppState ) => getPreviousRoute( state ) );
	const { setShowDomainUpsellDialog } = useDispatch( WpcomPlansUI.store );
	const domainFromHomeUpsellFlow = useSelector( getDomainFromHomeUpsellInQuery );
	const showUpgradeableStorage = config.isEnabled( 'plans/upgradeable-storage' );
	const getPlanTypeDestination = usePlanTypeDestinationCallback();

	// In the domain flow for an existing site, continuing with the free plan keeps the
	// paid domain in the cart — it just can't be used as the site's primary address.
	const isDomainRetainedOnFreePlan = flowName === DOMAIN_FLOW && !! siteId;

	const resolveModal = useModalResolutionCallback( {
		isCustomDomainAllowedOnFreePlan,
		isDomainRetainedOnFreePlan,
		flowName,
		paidDomainName,
		intent: intentFromProps,
		selectedThemeType,
		isDomainMove,
		isConnectedDomainMove,
	} );

	const toggleShowPlansComparisonGrid = () => {
		if ( ! showPlansComparisonGrid ) {
			recordTracksEvent( 'calypso_signup_onboarding_plans_compare_all' );
		}

		setShowPlansComparisonGrid( ! showPlansComparisonGrid );
	};

	const showDomainUpsellDialog = useCallback( () => {
		setShowDomainUpsellDialog( true );
	}, [ setShowDomainUpsellDialog ] );
	const currentUserName = useSelector( getCurrentUserName );
	const { wpcomFreeDomainSuggestion, invalidateDomainSuggestionCache } =
		useGetFreeSubdomainSuggestion(
			paidDomainName || siteTitle || signupFlowUserName || currentUserName
		);

	const resolvedSubdomainName: DataResponse< { domain_name: string } > = useMemo( () => {
		if ( isDomainRetainedOnFreePlan && siteSlug ) {
			return { isLoading: false, result: { domain_name: siteSlug } };
		}
		return {
			isLoading: signupFlowSubdomain ? false : wpcomFreeDomainSuggestion.isLoading,
			result: signupFlowSubdomain
				? { domain_name: signupFlowSubdomain }
				: wpcomFreeDomainSuggestion.result,
		};
	}, [ signupFlowSubdomain, wpcomFreeDomainSuggestion, isDomainRetainedOnFreePlan, siteSlug ] );

	const filteredDisplayedIntervals = useFilteredDisplayedIntervals( {
		productSlug: currentPlan?.productSlug,
		displayedIntervals,
		flowName,
		paidDomainName,
		sitePlans: sitePlansData,
	} );

	// Ensure intervalType is compatible with the current plan's term
	// Users can only select interval types that are equal to or longer than their current plan's interval,
	// or a shorter one the interval filter kept because its plans can be scheduled for renewal.
	// Only apply this fix in the plan-upgrade flow to avoid breaking other flows
	const currentPlanTerm =
		isStepperUpgradeFlow &&
		sitePlanSlug &&
		! isFreePlan( sitePlanSlug ) &&
		! isWooHostedFreePlan( sitePlanSlug )
			? getPlan( sitePlanSlug )?.term
			: null;
	const compatibleIntervalType = useMemo(
		() =>
			isScheduledTermChangeEnabled() && filteredDisplayedIntervals.includes( intervalType )
				? intervalType
				: ensureCompatibleIntervalType( currentPlanTerm, intervalType ),
		[ currentPlanTerm, intervalType, filteredDisplayedIntervals ]
	);

	const term = usePlanBillingPeriod( {
		intervalType: compatibleIntervalType,
		...( selectedPlan ? { defaultValue: getPlan( selectedPlan )?.term } : {} ),
	} );

	const intentFromSiteMeta = usePlanIntentFromSiteMeta();
	const planFromQuery = usePlanFromUpsells();
	// Onboarding uses Free as a preselection, not an upsell that overrides the grid.
	const planFromUpsells =
		flowName === ONBOARDING_FLOW && planFromQuery === PLAN_FREE ? undefined : planFromQuery;
	const defaultWpcomPlansIntent = useDefaultWpcomPlansIntent();
	const [ forceDefaultPlans, setForceDefaultPlans ] = useState( false );
	const [ intent, setIntent ] = useState< PlansIntent | undefined >( undefined );
	/**
	 * Keep the `useEffect` here strictly about intent resolution.
	 * This is fairly critical logic and may generate side effects if not handled properly.
	 * Let's be especially deliberate about making changes.
	 */
	useEffect( () => {
		if ( intentFromSiteMeta.processing ) {
			return;
		}

		// TODO: plans from upsell takes precedence for setting intent right now
		// - this is currently set to the default wpcom set until we have updated tailored features for all plans
		// - at which point, we'll inject the upsell plan to the tailored plans mix instead
		if ( defaultWpcomPlansIntent !== intent && forceDefaultPlans ) {
			setIntent( defaultWpcomPlansIntent );
		} else {
			const resolvedIntent = planFromUpsells
				? defaultWpcomPlansIntent
				: intentFromProps || intentFromSiteMeta.intent || defaultWpcomPlansIntent;

			// Always update intent when intent is not set.
			// When the escape hatch is used (forceDefaultPlans), do not override with intentFromProps.
			if ( ! intent || ( ! forceDefaultPlans && intentFromProps !== intent ) ) {
				setIntent( resolvedIntent );
			}
		}
	}, [
		intent,
		intentFromProps,
		intentFromSiteMeta.intent,
		planFromUpsells,
		forceDefaultPlans,
		intentFromSiteMeta.processing,
		defaultWpcomPlansIntent,
	] );

	useEffect( () => {
		if ( intent ) {
			onIntentResolved?.( intent );
		}
	}, [ intent, onIntentResolved ] );

	const [ isFeatureFilterDropped, setIsFeatureFilterDropped ] = useState( false );
	const isDisplayingPlansNeededForFeature =
		!! selectedFeature &&
		! isFeatureFilterDropped &&
		// For plans-upgrade intent, skip isValidFeatureKey check since we want to check against "included" features
		// that may not be in the feature key list (e.g. because they're grouped into a broader feature).
		( intent === 'plans-upgrade' ||
			intent === 'plans-upgrade-or-downgrade' ||
			( isValidFeatureKey( selectedFeature ) &&
				!! selectedPlan &&
				!! getPlan( selectedPlan ) &&
				! isPersonalPlan( selectedPlan ) &&
				( 'interval' === planTypeSelector || ! previousRoute.startsWith( '/plans/' ) ) ) );

	// The server knows which plans include features the plan definitions here don't list.
	const isFilteringByFeature = isDisplayingPlansNeededForFeature && ! selectedPlan && !! siteId;
	const {
		data: siteFeatures,
		isLoading: isSiteFeaturesLoading,
		isError: isSiteFeaturesError,
		isRefetching: isSiteFeaturesRefetching,
		refetch: refetchSiteFeatures,
	} = useQuery( {
		...siteFeaturesQuery( siteId ?? 0 ),
		enabled: isFilteringByFeature,
		// The grid waits for this, and falls back to the plan definitions without it.
		retry: 1,
	} );
	const plansWithSelectedFeature =
		isFilteringByFeature && selectedFeature
			? siteFeatures?.available?.[ selectedFeature ]
			: undefined;

	const showEscapeHatch =
		intentFromSiteMeta.intent &&
		! isInSignup &&
		defaultWpcomPlansIntent !== intent &&
		! hideEscapeHatchForIntent( intentFromSiteMeta.intent );

	/**
	 * showSimplifiedFeatures should be true always and this variable should be removed.
	 * It exists temporarily till the flows with the following intents are removed.
	 */
	const showSimplifiedFeatures = ! ( intent && [ 'plans-newsletter' ].includes( intent ) );

	const {
		isLoading: isPlansGridRedesignExperimentLoading,
		showDifferentiatorHeader: showPlansGridRedesignDifferentiatorHeader,
		showEnterpriseBottomCard,
		showWooCommerceBottomCard,
		usePlansGridRedesignFeatures,
		usePlansGridRedesign,
		usePlansGridRedesignNewDescription,
	} = usePlansGridRedesignExperiment( { isInSignup, intent } );

	const {
		isLoading: isPlanDifferentiatorsExperimentLoading,
		useReversedPlanOrder,
		useMcpFeature,
	} = usePlanDifferentiatorsExperiment( { flowName, intent, isInSignup, siteId } );

	const { isLoading: isWooBundleExperimentLoading, showWooBundle } = useWooBundleExperiment( {
		flowName,
		intent,
		isInSignup,
		siteId,
	} );

	const eligibleForFreeHostingTrial = useSelector( isUserEligibleForFreeHostingTrial );

	// The WordPress Agent's Upgrade button opens the plans page with this source when the site runs
	// out of AI credits, so the grid shows what each plan includes.
	const showAiCredits = checkoutAttribution?.source === AI_CREDITS_UPGRADE_SOURCE;

	// Prefetch the list of features lost in the downgrade before opening the
	// confirmation modal. The downgrade button stays in its busy state (the action
	// callback awaits this) until the data is ready, so the modal opens already
	// populated instead of revealing a spinner.
	const openDowngradeModal = async ( planSlug: PlanSlug ) => {
		if ( currentPlanPurchaseId ) {
			try {
				await queryClient.ensureQueryData(
					purchaseCancelFeaturesQuery( currentPlanPurchaseId, 'control', planSlug )
				);
			} catch {
				// Open the modal regardless; its own query will retry and show a spinner.
			}
		}
		setPendingDowngradePlanSlug( planSlug );
	};

	const canLoseFeaturesOnUpgradeTo = ( planSlug: PlanSlug ) => {
		if ( ! sitePlanSlug || false === isLegacyGatingSite ) {
			return false;
		}

		return (
			( isFreePlan( sitePlanSlug ) && isPersonalPlan( planSlug ) ) ||
			( isPersonalPlan( sitePlanSlug ) && isPremiumPlan( planSlug ) )
		);
	};

	// TODO: We should move the modal logic into a data store
	const showModalAndExit = async ( planSlug: PlanSlug ): Promise< boolean > => {
		if (
			sitePlanSlug &&
			isFreePlan( sitePlanSlug ) &&
			domainFromHomeUpsellFlow &&
			intentFromProps !== 'plans-p2'
		) {
			showDomainUpsellDialog();
			return true;
		}

		// For expired plans, intercept paid-plan downgrades to show a confirmation modal.
		// Free-plan downgrades are handled separately (they route to the cancel flow).
		if (
			isPlanExpired &&
			! isFreePlan( planSlug ) &&
			sitePlansData?.find( ( p ) => p.productSlug === planSlug )?.availableForDowngrade
		) {
			await openDowngradeModal( planSlug );
			return true;
		}

		// Targets the server only allows at renewal, such as a shorter term, are
		// always scheduled, even while the current plan could be downgraded now.
		if ( getScheduledOnlySitePlan( planSlug ) ) {
			await openDowngradeModal( planSlug );
			return true;
		}

		// For plans the server will downgrade instantly, intercept paid-plan
		// downgrades to show a confirmation modal that performs the downgrade now
		// (paid out of the refund, if any) instead of routing to checkout.
		if (
			isInstantDowngradeAvailable &&
			! isFreePlan( planSlug ) &&
			sitePlansData?.find( ( p ) => p.productSlug === planSlug )?.availableForDowngrade
		) {
			await openDowngradeModal( planSlug );
			return true;
		}

		// For active paid plans (not expired, no instant downgrade available),
		// intercept paid-plan downgrades to schedule the downgrade at end-of-term.
		if (
			! isPlanExpired &&
			! isInstantDowngradeAvailable &&
			currentPurchase?.is_plan_type_downgradable &&
			! isFreePlan( planSlug ) &&
			sitePlansData?.find( ( p ) => p.productSlug === planSlug )?.availableForDowngrade
		) {
			setPendingDowngradePlanSlug( planSlug );
			return true;
		}

		// The user is selecting an upgrade (or a lateral plan change). Cancel any
		// pending delayed downgrade since they've expressed intent to change plans.
		cancelPendingDelayedDowngrade();

		const displayedModal = resolveModal( planSlug );
		if ( displayedModal ) {
			setLastClickedPlan( planSlug );
			setIsModalOpen( true );
			return true;
		}

		/*
		 * A site still on the pre-2026 feature gating holds the union of the old and new feature sets
		 * and graduates when it changes plan, so an upgrade can take a feature away. Warn first, and
		 * only when the site actually uses one of them -- `needs_warning` is the server's verdict on
		 * that, and is false for the overwhelming majority of upgrades.
		 *
		 * Deliberately after resolveModal: that modal can move the user to a different plan, which
		 * would make this warning about a plan they never buy.
		 */
		if ( siteId && ! isInSignup && canLoseFeaturesOnUpgradeTo( planSlug ) ) {
			const startedAt = Date.now();
			try {
				const planChange = await queryClient.ensureQueryData(
					sitePlanChangeFeaturesQuery( siteId, planSlug )
				);

				recordTracksEvent( 'calypso_plans_legacy_feature_check', {
					current_plan: sitePlanSlug,
					target_plan: planSlug,
					result: planChange.needs_warning ? 'warned' : 'no_warning',
					is_legacy_gating_site: planChange.is_legacy_gating_site,
					lost_features: planChange.lost.map( ( { feature } ) => feature ).join( ',' ),
					duration_ms: Date.now() - startedAt,
				} );

				if ( planChange.needs_warning ) {
					setPendingFeatureLossUpgrade( { planSlug, lost: planChange.lost } );

					// Park the click until the modal answers, then continue or abandon accordingly.
					return await new Promise< boolean >( ( resolve ) => {
						resolveFeatureLoss.current = resolve;
					} );
				}
			} catch {
				// Never block a purchase because the check failed -- but do count it, since a check that
				// silently fails looks exactly like a site with nothing to lose.
				recordTracksEvent( 'calypso_plans_legacy_feature_check', {
					current_plan: sitePlanSlug,
					target_plan: planSlug,
					result: 'error',
					duration_ms: Date.now() - startedAt,
				} );
			}
		}

		return false;
	};

	const closeFeatureLossModal = ( abandoned: boolean ) => {
		if ( pendingFeatureLossUpgrade ) {
			recordTracksEvent(
				abandoned
					? 'calypso_plans_legacy_feature_modal_cancel'
					: 'calypso_plans_legacy_feature_modal_continue',
				{
					current_plan: sitePlanSlug,
					target_plan: pendingFeatureLossUpgrade.planSlug,
					lost_features: pendingFeatureLossUpgrade.lost
						.map( ( { feature } ) => feature )
						.join( ',' ),
				}
			);
		}

		resolveFeatureLoss.current?.( abandoned );
		resolveFeatureLoss.current = null;
		setPendingFeatureLossUpgrade( null );
	};

	const isUpgradeOrDowngradeFlow =
		intent === 'plans-upgrade' || intent === 'plans-upgrade-or-downgrade';
	const isDelayedDowngradePending =
		( isUpgradeOrDowngradeFlow || isScheduledTermChangeEnabled() ) &&
		!! currentPurchase?.is_delayed_downgrade_pending;
	const delayedDowngradeToProductSlug = isDelayedDowngradePending
		? ( currentPurchase?.delayed_downgrade_to_product_slug ?? null )
		: null;

	// When a delayed downgrade is scheduled, the current plan's CTA renews the
	// existing plan (rather than passively reading "Your plan") so the user is
	// reminded they can keep their plan instead of letting the downgrade apply.
	const renewCurrentPlanWithPendingDowngrade = () => {
		if ( ! currentPlanPurchaseId ) {
			return;
		}
		recordTracksEvent( 'calypso_plan_features_renew_pending_downgrade_click', {
			current_plan: sitePlanSlug,
		} );
		const redirectTarget = redirectTo ?? getQueryArg( window.location.href, 'redirect_to' );
		const cancelTarget = getQueryArg( window.location.href, 'cancel_to' );
		const sourceTarget = getQueryArg( window.location.href, 'source' );
		const checkoutQuery: Record< string, string > = {};
		if ( typeof redirectTarget === 'string' ) {
			checkoutQuery.redirect_to = redirectTarget;
		}
		if ( typeof cancelTarget === 'string' ) {
			checkoutQuery.cancel_to = cancelTarget;
		}
		if ( typeof sourceTarget === 'string' && sourceTarget ) {
			checkoutQuery.source = sourceTarget;
		}
		browserLocation.assign(
			addQueryArgs( checkoutQuery, `/checkout/renew/${ currentPlanPurchaseId }` )
		);
	};

	const useAction = useGenerateActionHook( {
		siteId,
		cartHandler: onUpgradeClick,
		flowName,
		plansIntent: intent,
		isInSignup,
		isLaunchPage,
		showModalAndExit,
		coupon,
		showBillingDescriptionForIncreasedRenewalPrice: renewalPricingVariation,
		enableCategorisedFeatures: showSimplifiedFeatures,
		redirectTo,
		pluginSlug,
		checkoutAttribution,
		isDelayedDowngradePending,
		delayedDowngradeToProductSlug,
		onRenewCurrentPlan: renewCurrentPlanWithPendingDowngrade,
	} );

	const isDomainOnlySite = useSelector( ( state: IAppState ) =>
		siteId ? !! isDomainOnlySiteSelector( state, siteId ) : false
	);

	const hiddenPlans = {
		hideFreePlan,
		hidePersonalPlan,
		hidePremiumPlan,
		hideBusinessPlan,
		hideEcommercePlan,
		hideEnterprisePlan,
	};

	// Badge the plan a scheduled downgrade will land on so the user remembers it
	// is queued. Keyed by exact product slug, so the badge only shows while the grid
	// is displaying the downgrade target's term.
	const highlightLabelOverridesWithDowngrade = useMemo( () => {
		if ( ! delayedDowngradeToProductSlug ) {
			return highlightLabelOverrides;
		}
		return {
			...highlightLabelOverrides,
			[ delayedDowngradeToProductSlug as PlanSlug ]:
				isScheduledTermChangeEnabled() &&
				isShorterTermPlanChange(
					currentSitePlan,
					sitePlansData?.find( ( p ) => p.productSlug === delayedDowngradeToProductSlug )
				)
					? translate( 'Change scheduled' )
					: translate( 'Downgrade scheduled' ),
		};
	}, [
		highlightLabelOverrides,
		delayedDowngradeToProductSlug,
		currentSitePlan,
		sitePlansData,
		translate,
	] );

	// we need all the plans that are available to pick for comparison grid (these should extend into plans-ui data store selectors)
	const gridPlansForComparisonGridRaw = useGridPlansForComparisonGrid( {
		allFeaturesList: getFeaturesList(),
		coupon,
		eligibleForFreeHostingTrial,
		hasRedeemedDomainCredit: currentPlan?.hasRedeemedDomainCredit,
		hiddenPlans,
		highlightLabelOverrides: highlightLabelOverridesWithDowngrade,
		intent: shouldForceDefaultPlansBasedOnIntent( intent ) ? defaultWpcomPlansIntent : intent,
		isDisplayingPlansNeededForFeature,
		isSubdomainNotGenerated: ! resolvedSubdomainName.result,
		selectedFeature,
		plansWithSelectedFeature,
		selectedPlan,
		showLegacyStorageFeature,
		siteId,
		term,
		useCheckPlanAvailabilityForPurchase,
		useFreeTrialPlanSlugs,
		isDomainOnlySite,
		reflectStorageSelectionInPlanPrices: true,
		isInSignup,
		usePlansGridRedesignNewDescription,
		showBillingDescriptionForIncreasedRenewalPrice: renewalPricingVariation,
		showAiCredits,
	} );

	const gridPlansForComparisonGrid = useMemo(
		() =>
			useReversedPlanOrder && gridPlansForComparisonGridRaw
				? reverseGridPlanOrder( gridPlansForComparisonGridRaw )
				: gridPlansForComparisonGridRaw,
		[ gridPlansForComparisonGridRaw, useReversedPlanOrder ]
	);

	// we need only the visible ones for features grid (these should extend into plans-ui data store selectors)
	const gridPlansForFeaturesGridRaw = useGridPlansForFeaturesGrid( {
		allFeaturesList: getFeaturesList(),
		coupon,
		eligibleForFreeHostingTrial,
		hasRedeemedDomainCredit: currentPlan?.hasRedeemedDomainCredit,
		highlightLabelOverrides: highlightLabelOverridesWithDowngrade,
		titleBadgeOverrides,
		taglineOverrides,
		hiddenPlans,
		hideCurrentPlan: isInSiteDashboard,
		intent,
		isDisplayingPlansNeededForFeature,
		isInSignup,
		isSubdomainNotGenerated: ! resolvedSubdomainName.result,
		selectedFeature,
		plansWithSelectedFeature,
		selectedPlan,
		showLegacyStorageFeature,
		siteId,
		useCheckPlanAvailabilityForPurchase,
		useFreeTrialPlanSlugs,
		isDomainOnlySite,
		term,
		reflectStorageSelectionInPlanPrices: true,
		usePlansGridRedesignFeatures,
		usePlansGridRedesignNewDescription,
		useMcpFeature,
		showWooBundle,
		showBillingDescriptionForIncreasedRenewalPrice: renewalPricingVariation,
		hideFreeDomainBadge: isDomainMove,
		showAiCredits,
	} );

	// A site-meta intent (e.g. newsletter) can leave nothing to upgrade to once the
	// plans page hides the tiers below the current plan. Fall back to the default
	// grid, the same way the "View all plans" escape hatch does.
	useEffect( () => {
		if (
			! forceDefaultPlans &&
			! isInSignup &&
			! isDisplayingPlansNeededForFeature &&
			intentFromSiteMeta.intent &&
			! hideEscapeHatchForIntent( intentFromSiteMeta.intent ) &&
			intent === intentFromSiteMeta.intent &&
			gridPlansForFeaturesGridRaw &&
			gridPlansForFeaturesGridRaw.length <= 1
		) {
			setForceDefaultPlans( true );
		}
	}, [
		forceDefaultPlans,
		isInSignup,
		isDisplayingPlansNeededForFeature,
		intent,
		intentFromSiteMeta.intent,
		gridPlansForFeaturesGridRaw,
	] );

	const bottomGridPlanForFeaturesGrid = useMemo( () => {
		if ( ! gridPlansForFeaturesGridRaw ) {
			return undefined;
		}

		let bottomGridPlan: GridPlan | undefined;

		if ( showEnterpriseBottomCard ) {
			bottomGridPlan = gridPlansForFeaturesGridRaw.find( ( { planSlug } ) =>
				isWpcomEnterpriseGridPlan( planSlug )
			);
		} else if ( showWooCommerceBottomCard ) {
			bottomGridPlan = gridPlansForFeaturesGridRaw.find( ( { planSlug } ) =>
				isEcommercePlan( planSlug )
			);
		}

		return bottomGridPlan;
	}, [ gridPlansForFeaturesGridRaw, showEnterpriseBottomCard, showWooCommerceBottomCard ] );

	// when `deemphasizeFreePlan` is enabled, the Free plan will be presented as a CTA link instead of a plan card in the features grid.
	const gridPlansForFeaturesGrid = useMemo( () => {
		const bottomGridPlanSlug = bottomGridPlanForFeaturesGrid?.planSlug;

		const gridPlans =
			gridPlansForFeaturesGridRaw?.filter( ( { planSlug } ) => {
				if ( planSlug === bottomGridPlanSlug ) {
					return false;
				}

				if ( showWooCommerceBottomCard && isWpcomEnterpriseGridPlan( planSlug ) ) {
					return false;
				}

				if ( deemphasizeFreePlan ) {
					return planSlug !== PLAN_FREE;
				}

				return true;
			} ) ?? null;

		return useReversedPlanOrder && gridPlans ? reverseGridPlanOrder( gridPlans ) : gridPlans;
	}, [
		bottomGridPlanForFeaturesGrid,
		gridPlansForFeaturesGridRaw,
		deemphasizeFreePlan,
		showWooCommerceBottomCard,
		useReversedPlanOrder,
	] );

	const isVisualSplitEnabled =
		intent === 'plans-website-builder' || intent === 'plans-wordpress-hosting';
	// In some cases, the free plan is not an option at all. Make sure not to offer it in the subheader.
	// For website builder and wordpress hosting intents, we always want to offer the free plan even if it's not in the grid
	const offeringFreePlan =
		isVisualSplitEnabled ||
		gridPlansForFeaturesGridRaw?.some( ( { planSlug } ) => planSlug === PLAN_FREE );

	let hidePlanSelector = false;
	let enableTermSavingsPriceDisplay = true;
	// The redesigned standard feature list is annual-only in signup. Intents that curate their
	// own feature list keep the selector, as does Woo hosting solutions: it borrows the standard
	// list but is a curated grid whose money-back guarantee copy depends on the monthly term.
	const keepsPlanTypeSelector =
		hasTailoredFeatureList( intent ) || intent === 'plans-woo-hosting-solutions';
	// In the "purchase a plan and free domain" flow we do not want to show
	// monthly plans because monthly plans do not come with a free domain.
	if (
		redirectToAddDomainFlow !== undefined ||
		hidePlanTypeSelector ||
		isVisualSplitEnabled ||
		( usePlansGridRedesignFeatures && isInSignup && ! keepsPlanTypeSelector )
	) {
		hidePlanSelector = true;
	}
	if ( ! isInSignup ) {
		enableTermSavingsPriceDisplay = false;
	}

	let _customerType = chooseDefaultCustomerType( {
		currentCustomerType: customerType,
		selectedPlan,
		currentPlan: { productSlug: currentPlan?.productSlug },
	} );
	// Make sure the plans for the default customer type can be purchased.
	if ( _customerType === 'personal' && userCanUpgradeToPersonalPlan ) {
		_customerType = 'business';
	}

	const planTypeSelectorProps = useMemo( () => {
		const props = {
			basePlansPath,
			isStepperUpgradeFlow,
			isInSignup,
			eligibleForWpcomMonthlyPlans,
			intervalType: compatibleIntervalType,
			customerType: _customerType,
			siteSlug,
			selectedPlan,
			selectedFeature,
			displayedIntervals: filteredDisplayedIntervals,
			showPlanTypeSelectorDropdown,
			kind: planTypeSelector,
			currentSitePlanSlug: sitePlanSlug,
			useCheckPlanAvailabilityForPurchase,
			recordTracksEvent,
			coupon,
			selectedSiteId: siteId,
			intent,
		};

		const handlePlanIntervalUpdate = ( interval: SupportedUrlFriendlyTermType ) => {
			let isJetpackAppFlow: string | null = '';

			if ( typeof window !== 'undefined' ) {
				isJetpackAppFlow = new URLSearchParams( window.location.search ).get( 'jetpackAppPlans' );
			}

			const pathOrQueryParam = getPlanTypeDestination( props, {
				intervalType: interval,
				jetpackAppPlans: isJetpackAppFlow,
			} );

			if ( onPlanIntervalUpdate ) {
				return onPlanIntervalUpdate( pathOrQueryParam );
			}

			if ( hasQueryArg( pathOrQueryParam, 'intervalType' ) ) {
				const currentPath = window.location.pathname;
				return page( currentPath + pathOrQueryParam );
			}

			page( pathOrQueryParam );
		};

		return {
			...props,
			onPlanIntervalUpdate: handlePlanIntervalUpdate,
		};
	}, [
		basePlansPath,
		isStepperUpgradeFlow,
		isInSignup,
		eligibleForWpcomMonthlyPlans,
		compatibleIntervalType,
		_customerType,
		siteSlug,
		selectedPlan,
		selectedFeature,
		filteredDisplayedIntervals,
		showPlanTypeSelectorDropdown,
		planTypeSelector,
		sitePlanSlug,
		coupon,
		siteId,
		getPlanTypeDestination,
		onPlanIntervalUpdate,
		intent,
	] );

	const gridPlansForPlanTypeSelector = gridPlansForFeaturesGrid?.map(
		( gridPlan ) => gridPlan.planSlug
	);

	const gridPlanForSpotlight = useGridPlanForSpotlight( {
		intent,
		isSpotlightOnCurrentPlan,
		gridPlans: gridPlansForFeaturesGrid,
		siteId,
	} );

	const [ masterbarHeight, setMasterbarHeight ] = useState( 0 );

	/**
	 * Calculates the height of the masterbar if it overlaps, and passes it to the component as an offset
	 * for the sticky CTA bar.
	 */
	useLayoutEffect( () => {
		if ( isInSiteDashboard ) {
			// The masterbar does not overlap with the site dashboard's scrollable content.
			return;
		}

		const findMasterbar = () =>
			document.querySelector< HTMLElement >( 'header.masterbar, #wpcom-omnibar' );

		let masterbarElement = findMasterbar();

		if ( ! masterbarElement ) {
			return;
		}

		if ( ! window.ResizeObserver ) {
			setMasterbarHeight( masterbarElement.offsetHeight );
			return;
		}

		const observer = new ResizeObserver( () => {
			if ( masterbarElement && ! masterbarElement.isConnected ) {
				observer.unobserve( masterbarElement );
				masterbarElement = findMasterbar();

				if ( masterbarElement ) {
					observer.observe( masterbarElement );
					return;
				}
			}

			setMasterbarHeight( masterbarElement?.offsetHeight ?? 0 );
		} );

		observer.observe( masterbarElement );

		return () => {
			observer.disconnect();
		};
	}, [] );

	const plansComparisonGridRef = useRef< HTMLDivElement >( null );
	/**
	 * Scrolls the comparison grid smoothly into view when rendered.
	 */
	useLayoutEffect( () => {
		if ( showPlansComparisonGrid ) {
			setTimeout( () => {
				if ( plansComparisonGridRef.current ) {
					scrollIntoViewport( plansComparisonGridRef.current, {
						behavior: 'smooth',
						scrollMode: 'if-needed',
						block: 'nearest',
						inline: 'nearest',
					} );
				}
			} );
		}
	}, [ showPlansComparisonGrid ] );

	useEffect( () => {
		recordTracksEvent( 'calypso_wp_plans_test_view' );
		retargetViewPlans();
	}, [] );

	/**
	 * TODO: `handleStorageAddOnClick` no longer necessary. Tracking can be done from the grid components directly.
	 */
	const handleStorageAddOnClick = useCallback(
		( addOnSlug: AddOns.StorageAddOnSlug ) =>
			recordTracksEvent( 'calypso_signup_storage_add_on_dropdown_option_click', {
				add_on_slug: addOnSlug,
			} ),
		[]
	);

	const comparisonGridContainerClasses = clsx( 'plans-features-main__comparison-grid-container', {
		'is-hidden': ! showPlansComparisonGrid,
	} );

	// Match comparison grid width constants: feature column 450px + 290px per plan column
	const comparisonGridContainerStyle = useMemo( () => {
		if (
			comparisonGridVisiblePlansCount !== null &&
			comparisonGridVisiblePlansCount >= 1 &&
			comparisonGridVisiblePlansCount <= 3
		) {
			return { maxWidth: 450 + 290 * comparisonGridVisiblePlansCount };
		}
		return undefined;
	}, [ comparisonGridVisiblePlansCount ] );

	const isLoadingGridPlans = Boolean(
		! intent ||
		! defaultWpcomPlansIntent || // this may be unnecessary, but just in case
		! gridPlansForFeaturesGrid ||
		! gridPlansForComparisonGrid
	);

	const isPlansGridReady =
		! isLoadingGridPlans &&
		! resolvedSubdomainName.isLoading &&
		! isRenewalPricingExperimentLoading &&
		! isPlansGridRedesignExperimentLoading &&
		! isPlanDifferentiatorsExperimentLoading &&
		! isWooBundleExperimentLoading &&
		! isSiteFeaturesLoading;

	useEffect( () => {
		if ( isPlansGridReady ) {
			onReady?.();
		}
	}, [ isPlansGridReady, onReady ] );

	const isMobile = useMobileBreakpoint();
	const enablePlanTypeSelectorStickyBehavior = isMobile && showPlanTypeSelectorDropdown;
	const stickyPlanTypeSelectorHeight = isMobile ? 54 : 48;
	const comparisonGridStickyRowOffset = enablePlanTypeSelectorStickyBehavior
		? stickyPlanTypeSelectorHeight + masterbarHeight
		: masterbarHeight;

	const {
		primary: { callback: onFreePlanCTAClick },
	} = useAction( {
		planSlug: PLAN_FREE,
	} );

	// Check to see if we have at least one Woo Express plan we're comparing.
	const hasWooExpressFeatures = useMemo( () => {
		return gridPlansForComparisonGrid?.some(
			( { planSlug, isVisible } ) => isVisible && isWooExpressPlan( planSlug )
		);
	}, [ gridPlansForComparisonGrid ] );

	// Check to see if we have at least one Woo Hosted plan we're comparing.
	const hasWooHostedFeatures = useMemo( () => {
		return gridPlansForComparisonGrid?.some(
			( { planSlug, isVisible } ) => isVisible && isWooHostedPlan( planSlug )
		);
	}, [ gridPlansForComparisonGrid ] );

	// Determine feature groups for comparison grid
	let featureGroupMapForComparisonGrid;
	if ( hasWooHostedFeatures ) {
		featureGroupMapForComparisonGrid = getWooHostedFeaturesGroupedForComparisonGrid();
	} else if ( hasWooExpressFeatures ) {
		featureGroupMapForComparisonGrid = getWooExpressFeaturesGroupedForComparisonGrid();
	} else {
		featureGroupMapForComparisonGrid = getPlanFeaturesGroupedForComparisonGrid( {
			// The row set has to match the feature lists the comparison grid is built from, which a
			// curated intent keeps for itself. Leaving this un-gated pairs experiment rows and group
			// titles with a control list.
			isExperimentVariant: ! hasTailoredFeatureList( intent ),
			useMcpFeature,
			showWooBundle,
		} );
	}

	let featureGroupMapForFeaturesGrid;
	if ( hasWooHostedFeatures ) {
		featureGroupMapForFeaturesGrid = getWooHostedFeaturesGroupedForFeaturesGrid();
	} else if ( hasWooExpressFeatures ) {
		featureGroupMapForFeaturesGrid = getWooExpressFeaturesGroupedForFeaturesGrid();
	} else if ( intent === 'plans-wordpress-hosting' ) {
		featureGroupMapForFeaturesGrid = getWordPressHostingFeaturesGroupedForFeaturesGrid();
	} else if ( usePlansGridRedesignFeatures && ! hasTailoredFeatureList( intent ) ) {
		// Stacked rollout variant should render a single, ordered list (no grouping),
		// otherwise features get scattered across groups causing gaps and can be filtered out.
		// Skipped for intents that curate their own feature list, whose grouping is theirs too.
		const featureGroups = getPlanFeaturesGroupedForFeaturesGrid();
		featureGroupMapForFeaturesGrid = Object.fromEntries(
			Object.entries( featureGroups ).reverse()
		);
	} else if ( showSimplifiedFeatures ) {
		featureGroupMapForFeaturesGrid = getSimplifiedPlanFeaturesGroupedForFeaturesGrid();
	} else {
		featureGroupMapForFeaturesGrid = getPlanFeaturesGroupedForFeaturesGrid();
	}

	const getComparisonGridToggleLabel = () => {
		if ( showPlansComparisonGrid ) {
			return translate( 'Hide comparison' );
		}
		return translate( 'Compare plans' );
	};

	const enterpriseFeaturesList = useMemo(
		() => [
			translate( 'Multifaceted security' ),
			translate( 'Generative AI' ),
			translate( 'Integrated content analytics' ),
			translate( '24/7 support' ),
			translate( 'FedRAMP certification' ),
			translate( 'API mesh and node hosting' ),
			translate( 'Containerized environment' ),
			translate( 'Global infrastructure' ),
			translate( 'Dynamic autoscaling' ),
			translate( 'Integrated CDN' ),
			translate( 'Integrated code repository' ),
			translate( 'Staging environments' ),
			translate( 'Management dashboard' ),
			translate( 'Command line interface (CLI)' ),
			translate( 'Efficient multi-site management' ),
			translate( 'Advanced access controls' ),
			translate( 'Single sign-on (SSO)' ),
			translate( 'DDoS protection and mitigation' ),
			translate( 'Plugin and theme vulnerability scanning' ),
			translate( 'Automated plugin upgrade' ),
			translate( 'Integrated enterprise search' ),
		],
		[ translate ]
	);

	// Neither the server nor the plan definitions say which plans have the feature, so don't sell one.
	const isFeatureUnresolved =
		isFilteringByFeature &&
		isPlansGridReady &&
		! plansWithSelectedFeature?.length &&
		! gridPlansForFeaturesGrid?.some( ( { planSlug } ) =>
			planHasFeature( planSlug, selectedFeature ?? '' )
		);

	const viewAllPlansButton = (
		<div className="plans-features-main__escape-hatch">
			<Button
				borderless
				onClick={ () => {
					setForceDefaultPlans( true );
				} }
			>
				{ translate( 'View all plans' ) }
			</Button>
		</div>
	);

	const selectedFeatureData = useSelectedFeature( {
		gridPlans: gridPlansForFeaturesGrid,
		selectedPlan,
		selectedFeature,
	} );

	return (
		<>
			<div className={ clsx( 'plans-features-main', 'is-pricing-grid-2023-plans-features-main' ) }>
				<QuerySites siteId={ siteId } />
				<QuerySitePlans siteId={ siteId } />
				<QueryActivePromotions />
				<QueryProductsList />
				<PlanUpsellModal
					isModalOpen={ isModalOpen }
					paidDomainName={ paidDomainName }
					modalType={ resolveModal( lastClickedPlan ) }
					generatedWPComSubdomain={ resolvedSubdomainName }
					selectedThemeType={ selectedThemeType }
					isDomainTransfer={ isDomainTransfer || false }
					isConnectedDomainMove={ isConnectedDomainMove || false }
					onClose={ () => setIsModalOpen( false ) }
					onFreePlanSelected={ ( isDomainRetained ) => {
						if ( ! isDomainRetained ) {
							removePaidDomain?.();
						}
						// Since this domain will not be available after it is selected, invalidate the cache.
						invalidateDomainSuggestionCache();
						if ( resolvedSubdomainName.result?.domain_name ) {
							setSiteUrlAsFreeDomainSuggestion?.( resolvedSubdomainName.result );
						}
						onUpgradeClick?.( null );
					} }
					onPlanSelected={ ( planSlug ) => {
						if ( resolvedSubdomainName.result?.domain_name ) {
							setSiteUrlAsFreeDomainSuggestion?.( resolvedSubdomainName.result );
						}
						invalidateDomainSuggestionCache();
						const cartItemForPlan = getCartItemForPlan( planSlug );
						const cartItems = cartItemForPlan ? [ cartItemForPlan ] : null;
						onUpgradeClick?.( cartItems );
					} }
				/>
				<FeatureLossConfirmationModal
					isOpen={ !! pendingFeatureLossUpgrade }
					currentPlanSlug={ sitePlanSlug }
					targetPlanSlug={ pendingFeatureLossUpgrade?.planSlug }
					currentPlanName={
						// The modal opens off the data-store currentPlan query, which can resolve before
						// the legacy sitePlansData request behind productName; fall back to the slug's
						// title so the copy never reads "on an older  plan".
						sitePlansData?.find( ( plan ) => plan.currentPlan )?.productName ??
						( sitePlanSlug ? String( getPlan( sitePlanSlug )?.getTitle() ?? '' ) : '' )
					}
					targetPlanName={
						// getTitle() is a TranslateResult, which is a ReactNode as far as the built package
						// types are concerned; plan titles are plain strings at runtime, so coerce rather
						// than widen the prop, which is interpolated into translate() args.
						pendingFeatureLossUpgrade
							? String( getPlan( pendingFeatureLossUpgrade.planSlug )?.getTitle() ?? '' )
							: ''
					}
					lostFeatures={ pendingFeatureLossUpgrade?.lost ?? [] }
					onClose={ () => closeFeatureLossModal( true ) }
					onConfirm={ () => closeFeatureLossModal( false ) }
				/>
				<DowngradeConfirmationModal
					isOpen={ !! pendingDowngradePlanSlug }
					currentPlanName={ downgradeCurrentPlanName }
					targetPlanName={ downgradeTargetPlanName }
					targetPlanSlug={ pendingDowngradePlanSlug }
					purchaseId={ currentPlan?.purchaseId }
					isInstantDowngrade={ downgradeMode === 'instant' }
					isDelayedDowngrade={ downgradeMode === 'delayed' }
					isChangeNowRefused={ isChangeNowRefused }
					renewalDate={ downgradeRenewalDate }
					isTermChange={ isPendingDowngradeTermChange }
					renewalPriceText={
						downgradeRenewalPriceText ? String( downgradeRenewalPriceText ) : undefined
					}
					refundText={ downgradeRefundText }
					isRefundLoading={ isDowngradeInfoLoading }
					isConfirming={ cancelAndRefundMutation.isPending || isDowngrading }
					isRechargeable={ currentPurchase?.is_rechargeable ?? false }
					changePaymentMethodUrl={
						currentPlanPurchaseId
							? dashboardLink(
									`/me/billing/purchases/${ currentPlanPurchaseId }/payment-method/change`
								)
							: undefined
					}
					onClose={ closeDowngradeModal }
					onConfirm={ confirmDowngrade }
				/>
				{ siteId && gridPlansForFeaturesGrid && (
					<PlanNotice
						visiblePlans={ gridPlansForFeaturesGrid.map( ( gridPlan ) => gridPlan.planSlug ) }
						siteId={ siteId }
						isInSignup={ isInSignup }
						intent={ intent }
						currentPurchase={ currentPurchase }
						{ ...( coupon &&
							discountEndDate && {
								discountInformation: {
									coupon,
									discountEndDate,
								},
							} ) }
					/>
				) }
				<PlansPageSubheader
					siteSlug={ siteSlug }
					isDisplayingPlansNeededForFeature={ isDisplayingPlansNeededForFeature }
					selectedFeature={ selectedFeatureData }
					offeringFreePlan={ offeringFreePlan }
					flowName={ flowName }
					deemphasizeFreePlan={ deemphasizeFreePlan }
					renderFreePlanCtaInStepContainerV2={ renderFreePlanCtaInStepContainerV2 }
					onFreePlanCTAClick={ onFreePlanCTAClick }
					intent={ intent }
					isPlansGridRedesign={ usePlansGridRedesign }
					showDifferentiatorHeader={ showPlansGridRedesignDifferentiatorHeader }
				/>
				{ ! isPlansGridReady && <Spinner size={ 30 } /> }
				{ isFeatureUnresolved && (
					<div className="plans-features-main__feature-unresolved">
						<p>{ translate( 'We couldn’t load the plans that include this feature.' ) }</p>
						{ isSiteFeaturesError && (
							<Button
								primary
								busy={ isSiteFeaturesRefetching }
								disabled={ isSiteFeaturesRefetching }
								onClick={ () => refetchSiteFeatures() }
							>
								{ translate( 'Try again' ) }
							</Button>
						) }
						<Button borderless onClick={ () => setIsFeatureFilterDropped( true ) }>
							{ translate( 'View all plans' ) }
						</Button>
					</div>
				) }
				{ isPlansGridReady && ! isFeatureUnresolved && (
					<>
						{ ! hidePlanSelector && gridPlansForPlanTypeSelector && (
							<PlanTypeSelector
								{ ...planTypeSelectorProps }
								plans={ gridPlansForPlanTypeSelector }
								layoutClassName="plans-features-main__plan-type-selector-layout"
								enableStickyBehavior={ enablePlanTypeSelectorStickyBehavior }
								stickyPlanTypeSelectorOffset={ masterbarHeight - 1 }
								coupon={ coupon }
							/>
						) }
						{ intent === 'plans-woo-hosting-solutions' && (
							<p className="plans-features-main__money-back-guarantee">
								{ translate( 'Every plan is backed by our %(days)d-day money-back guarantee.', {
									args: {
										days: compatibleIntervalType === 'monthly' ? 7 : 14,
									},
								} ) }
							</p>
						) }
						<div
							className={ clsx( 'plans-features-main__group', 'is-wpcom', 'is-2023-pricing-grid', {
								'is-scrollable': plansWithScroll,
								'is-plan-type-selector-visible': ! hidePlanSelector,
								'is-visual-split-layout':
									intent === 'plans-website-builder' || intent === 'plans-wordpress-hosting',
							} ) }
							data-e2e-plans="wpcom"
						>
							<div className="plans-wrapper">
								{ gridPlansForFeaturesGrid && (
									<FeaturesGrid
										allFeaturesList={ getFeaturesList() }
										bottomGridPlan={ bottomGridPlanForFeaturesGrid }
										className={ clsx( 'plans-features-main__features-grid', {
											'is-plans-grid-redesign-experiment': usePlansGridRedesign,
										} ) }
										coupon={ coupon }
										currentSitePlanSlug={ sitePlanSlug }
										generatedWPComSubdomain={ resolvedSubdomainName }
										gridPlanForSpotlight={ gridPlanForSpotlight }
										gridPlans={ gridPlansForFeaturesGrid }
										hideUnavailableFeatures={ hideUnavailableFeatures }
										intent={ intent }
										isCustomDomainAllowedOnFreePlan={ isCustomDomainAllowedOnFreePlan }
										isInAdmin={ ! isInSignup }
										isInSiteDashboard={ isInSiteDashboard }
										isInSignup={ isInSignup }
										onStorageAddOnClick={ handleStorageAddOnClick }
										paidDomainName={ paidDomainName }
										recordTracksEvent={ recordTracksEvent }
										reflectStorageSelectionInPlanPrices
										selectedFeature={ selectedFeature }
										showLegacyStorageFeature={ showLegacyStorageFeature }
										showRefundPeriod={ isAnyHostingFlow( flowName ) }
										showUpgradeableStorage={ showUpgradeableStorage }
										siteId={ siteId }
										stickyRowOffset={ masterbarHeight }
										useCheckPlanAvailabilityForPurchase={ useCheckPlanAvailabilityForPurchase }
										useAction={ useAction }
										enableFeatureTooltips
										featureGroupMap={ featureGroupMapForFeaturesGrid }
										enterpriseFeaturesList={ enterpriseFeaturesList }
										enableShowAllFeaturesButton={ ! showSimplifiedFeatures }
										enableCategorisedFeatures={ showSimplifiedFeatures }
										enableStorageAsBadge={ ! showSimplifiedFeatures }
										enableReducedFeatureGroupSpacing={ showSimplifiedFeatures }
										enableLogosOnlyForEnterprisePlan={ showSimplifiedFeatures }
										hideFeatureGroupTitles={
											showSimplifiedFeatures && intent !== 'plans-wordpress-hosting'
										}
										enableTermSavingsPriceDisplay={ enableTermSavingsPriceDisplay }
										showSimplifiedBillingDescription={ isInSignup }
										showBillingDescriptionForIncreasedRenewalPrice={ renewalPricingVariation }
										showFeatureCheckmarks={ usePlansGridRedesign }
									/>
								) }
								{ showEscapeHatch && hidePlansFeatureComparison && viewAllPlansButton }
								{ ! hidePlansFeatureComparison && (
									<>
										<ComparisonGridToggle
											onClick={ toggleShowPlansComparisonGrid }
											label={ getComparisonGridToggleLabel() }
										/>
										{ showEscapeHatch && viewAllPlansButton }
										<div
											ref={ plansComparisonGridRef }
											className={ comparisonGridContainerClasses }
											style={ comparisonGridContainerStyle }
										>
											<PlanComparisonHeader className="wp-brand-font">
												{ translate( 'Compare our plans and find yours' ) }
											</PlanComparisonHeader>
											{ ! hidePlanSelector &&
												showPlansComparisonGrid &&
												gridPlansForPlanTypeSelector &&
												! isMobile && (
													<PlanTypeSelector
														{ ...planTypeSelectorProps }
														plans={ gridPlansForPlanTypeSelector }
														layoutClassName="plans-features-main__plan-type-selector-layout"
														coupon={ coupon }
													/>
												) }
											{ gridPlansForComparisonGrid && gridPlansForPlanTypeSelector && (
												<CollapsibleComparisonGrid
													isCollapsed={ ! showPlansComparisonGrid }
													allFeaturesList={ getFeaturesList() }
													className={ clsx( 'plans-features-main__comparison-grid', {
														'is-plans-grid-redesign-experiment': usePlansGridRedesign,
													} ) }
													coupon={ coupon }
													currentSitePlanSlug={ sitePlanSlug }
													gridPlans={ gridPlansForComparisonGrid }
													hideUnavailableFeatures={ hideUnavailableFeatures }
													intent={ intent }
													intervalType={ compatibleIntervalType }
													isInAdmin={ ! isInSignup }
													isInSiteDashboard={ isInSiteDashboard }
													isInSignup={ isInSignup }
													onVisiblePlansCountChange={ setComparisonGridVisiblePlansCount }
													onStorageAddOnClick={ handleStorageAddOnClick }
													planTypeSelectorProps={
														! hidePlanSelector
															? { ...planTypeSelectorProps, plans: gridPlansForPlanTypeSelector }
															: undefined
													}
													recordTracksEvent={ recordTracksEvent }
													reflectStorageSelectionInPlanPrices
													selectedFeature={ selectedFeature }
													selectedPlan={ selectedPlan }
													showUpgradeableStorage={ showUpgradeableStorage }
													siteId={ siteId }
													stickyRowOffset={ comparisonGridStickyRowOffset }
													showRefundPeriod={ isAnyHostingFlow( flowName ) }
													useAction={ useAction }
													useCheckPlanAvailabilityForPurchase={
														useCheckPlanAvailabilityForPurchase
													}
													showBillingDescriptionForIncreasedRenewalPrice={ renewalPricingVariation }
													enableFeatureTooltips
													featureGroupMap={ featureGroupMapForComparisonGrid }
													enableTermSavingsPriceDisplay={ enableTermSavingsPriceDisplay }
													showSimplifiedBillingDescription={ isInSignup }
													showAiCredits={ showAiCredits }
												/>
											) }
											<ComparisonGridToggle
												onClick={ toggleShowPlansComparisonGrid }
												label={ translate( 'Hide comparison' ) }
											/>
											{ showEscapeHatch && viewAllPlansButton }
										</div>
									</>
								) }
							</div>
						</div>
					</>
				) }
			</div>
			{ /* Only where the grid prices the sale coupon, so the bar never promises a discount it doesn't show. */ }
			{ isPlansGridReady && isBlackFriday2026Active() && coupon === BLACK_FRIDAY_2026_COUPON && (
				<AsyncLoad require={ loadBlackFriday2026Banner } placeholder={ null } />
			) }
			{ isPlansGridReady && renderSiblingWhenLoaded?.() }
		</>
	);
};

export default localize( PlansFeaturesMain );
