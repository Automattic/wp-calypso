import { FeatureList, PlanSlug, TERMS_LIST } from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import { TranslateResult } from 'i18n-calypso';
import { GridPlan, HiddenPlans, PlansIntent } from '../../types';
import { UseFreeTrialPlanSlugs } from './use-grid-plans';

export interface UseGridPlansParams {
	allFeaturesList: FeatureList; // Temporary until feature definitions are ported to calypso-products package
	coupon?: string;
	eligibleForFreeHostingTrial?: boolean;
	hasRedeemedDomainCredit?: boolean;
	hiddenPlans?: HiddenPlans;
	hideCurrentPlan?: boolean;
	intent?: PlansIntent;
	isDisplayingPlansNeededForFeature?: boolean;
	isInSignup?: boolean;
	isSubdomainNotGenerated?: boolean; // If the subdomain generation is unsuccessful we do not show the free plan
	selectedFeature?: string | null;
	/**
	 * The plans that include `selectedFeature`, from the site's feature data. When set, it decides
	 * which plans show for the feature in place of the plan definitions.
	 */
	plansWithSelectedFeature?: string[];
	selectedPlan?: PlanSlug;
	showLegacyStorageFeature?: boolean;
	siteId?: number | null;
	term?: ( typeof TERMS_LIST )[ number ]; // defaults to monthly
	useCheckPlanAvailabilityForPurchase: Plans.UseCheckPlanAvailabilityForPurchase;
	useFreeTrialPlanSlugs?: UseFreeTrialPlanSlugs;
	/**
	 * Provide a map of plan slug keyed strings to display as the highlight label on top of each plan.
	 */
	highlightLabelOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	/**
	 * Provide a map of plan slug keyed strings to override the title badge (the pill next to the plan
	 * title). Only rendered by the features grid.
	 */
	titleBadgeOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	/**
	 * Provide a map of plan slug keyed strings to override the plan tagline (the line under the plan
	 * title), winning over the computed and experiment copy. Only rendered by the features grid.
	 */
	taglineOverrides?: { [ K in PlanSlug ]?: TranslateResult };
	/**
	 * Used to hide the "Your Plan" label for domain-only sites
	 */
	isDomainOnlySite?: boolean;
	/**
	 * Determine if storage add-on products should be combined with plan costs when
	 * calculating prices.
	 */
	reflectStorageSelectionInPlanPrices?: boolean;
	/**
	 * When true, use the pricing-grid redesign feature set for plan cards.
	 */
	usePlansGridRedesignFeatures?: boolean;
	/**
	 * When true, show the AI agents (MCP) feature on the plan cards, in place of premium themes.
	 */
	useMcpFeature?: boolean;
	/**
	 * When true, promote the Woo extensions bundled with the Business plan in its tagline, its
	 * payments and bookings feature lines, and the Commerce plan's matching lines.
	 */
	showWooBundle?: boolean;
	/**
	 * When true, hide the "Free" badge on the Personal plan's custom domain feature.
	 */
	hideFreeDomainBadge?: boolean;
	/**
	 * When true, use the pricing grid redesign taglines for plan headers.
	 */
	usePlansGridRedesignNewDescription?: boolean;
	/**
	 * Renewal-pricing experiment flag, threaded to the pricing hook so the current
	 * plan's headline matches the renewal-vs-intro treatment.
	 */
	showBillingDescriptionForIncreasedRenewalPrice?: string | null;
	/**
	 * When true, show each plan's monthly AI credits in place of the guided website builder.
	 */
	showAiCredits?: boolean;
}

export type UseGridPlansType = (
	params: UseGridPlansParams
) => Omit< GridPlan, 'features' >[] | null;
