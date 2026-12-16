import {
	TYPE_BLOGGER,
	TYPE_BUSINESS,
	TYPE_ECOMMERCE,
	TYPE_ENTERPRISE_GRID_WPCOM,
	TYPE_FREE,
	TYPE_PERSONAL,
	TYPE_PREMIUM,
	TYPE_WOOEXPRESS_MEDIUM,
	TYPE_WOOEXPRESS_SMALL,
	TYPE_WOO_HOSTED_BASIC,
	TYPE_WOO_HOSTED_PRO,
	getPlan,
	isBloggerPlan,
	applyTestFiltersToPlansList,
	isMonthly,
	isWpcomEnterpriseGridPlan,
	TERM_MONTHLY,
	isWpComFreePlan,
	type PlanSlug,
	type PlanType,
	isBusinessPlan,
	isEcommercePlan,
	TYPE_P2_PLUS,
	isPremiumPlan,
	isFreePlan,
	isPersonalPlan,
	isWpComPlan,
	planHasFeature,
	getPlanClass,
} from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import i18n, { useTranslate } from 'i18n-calypso';
import { isSamePlan } from '../../lib/is-same-plan';
import { UseGridPlansParams, UseGridPlansType } from './types';
import useHighlightLabels from './use-highlight-labels';
import usePlansFromTypes from './use-plans-from-types';
import useTitleBadges from './use-title-badges';
import type { HiddenPlans, PlansIntent } from '../../types';
import type { TranslateResult } from 'i18n-calypso';

export type UseFreeTrialPlanSlugs = ( {
	intent,
	eligibleForFreeHostingTrial,
}: {
	intent: PlansIntent;
	eligibleForFreeHostingTrial?: boolean;
} ) => {
	[ Type in PlanType ]?: PlanSlug;
};

export const isGridPlanVisible = ( {
	hiddenPlans: {
		hideFreePlan,
		hidePersonalPlan,
		hidePremiumPlan,
		hideBusinessPlan,
		hideEcommercePlan,
	} = {},
	isDisplayingPlansNeededForFeature,
	gridPlanSlug,
	planSlugsForIntent,
	selectedPlan,
	selectedFeature,
	plansWithSelectedFeature,
	currentPlanSlug,
}: {
	hiddenPlans?: HiddenPlans;
	isDisplayingPlansNeededForFeature?: boolean;
	gridPlanSlug: PlanSlug;
	planSlugsForIntent: PlanSlug[];
	selectedPlan?: PlanSlug;
	selectedFeature?: string | null;
	plansWithSelectedFeature?: string[];
	currentPlanSlug?: PlanSlug;
} ): boolean => {
	let isVisible = planSlugsForIntent.includes( gridPlanSlug );

	if ( isDisplayingPlansNeededForFeature ) {
		// Feature-based filtering: Show the plan being evaluated if it includes the selected feature,
		// or if it's the user's current plan. On another billing term that plan can be bought, so it needs the feature too.
		if ( selectedFeature && ! selectedPlan ) {
			const hasFeature = plansWithSelectedFeature
				? plansWithSelectedFeature.some(
						( planSlug ) => getPlanClass( planSlug ) === getPlanClass( gridPlanSlug )
					)
				: planHasFeature( gridPlanSlug, selectedFeature );
			isVisible = isVisible && ( currentPlanSlug === gridPlanSlug || hasFeature );
		}
		// Plan-tier-based filtering: When a specific plan is pre-selected,
		// show that plan tier and all higher tiers (e.g., if Premium is selected, show Premium + Business + Commerce)
		else if ( selectedPlan ) {
			if ( isEcommercePlan( selectedPlan ) ) {
				isVisible = isEcommercePlan( gridPlanSlug );
			}

			if ( isBusinessPlan( selectedPlan ) ) {
				isVisible = isBusinessPlan( gridPlanSlug ) || isEcommercePlan( gridPlanSlug );
			}

			if ( isPremiumPlan( selectedPlan ) ) {
				isVisible =
					isPremiumPlan( gridPlanSlug ) ||
					isBusinessPlan( gridPlanSlug ) ||
					isEcommercePlan( gridPlanSlug );
			}
		}
	}

	if (
		( hideFreePlan && isFreePlan( gridPlanSlug ) ) ||
		( hidePersonalPlan && isPersonalPlan( gridPlanSlug ) ) ||
		( hidePremiumPlan && isPremiumPlan( gridPlanSlug ) ) ||
		( hideBusinessPlan && isBusinessPlan( gridPlanSlug ) ) ||
		( hideEcommercePlan && isEcommercePlan( gridPlanSlug ) )
	) {
		isVisible = false;
	}

	return isVisible;
};

/**
 * The plans to show on the grid. A feature filter that no plan passes is dropped, so the grid is never empty:
 * the site features request can fail, and a link can carry a feature that no plan lists.
 */
export const getVisibleGridPlanSlugs = ( {
	planSlugs,
	...visibility
}: { planSlugs: PlanSlug[] } & Omit<
	Parameters< typeof isGridPlanVisible >[ 0 ],
	'gridPlanSlug'
> ): PlanSlug[] => {
	const getVisible = ( overrides = {} ) =>
		planSlugs.filter( ( gridPlanSlug ) =>
			isGridPlanVisible( { ...visibility, ...overrides, gridPlanSlug } )
		);
	const { isDisplayingPlansNeededForFeature, selectedFeature, selectedPlan } = visibility;
	const isFilteredByFeature =
		isDisplayingPlansNeededForFeature && selectedFeature && ! selectedPlan;

	// The current plan shows without the feature, so it doesn't count as a match.
	if ( isFilteredByFeature && ! getVisible( { currentPlanSlug: undefined } ).length ) {
		return getVisible( { isDisplayingPlansNeededForFeature: false } );
	}

	return getVisible();
};

export const usePlanTypesWithIntent = ( {
	intent,
	selectedPlan,
	siteId,
	hiddenPlans: { hideEnterprisePlan } = {},
	isSubdomainNotGenerated = false,
}: Pick<
	UseGridPlansParams,
	'intent' | 'selectedPlan' | 'siteId' | 'hiddenPlans' | 'isSubdomainNotGenerated'
> ): string[] => {
	const { planSlug: sitePlanSlug } = Plans.useCurrentPlan( { siteId } ) || {};
	const isEnterpriseAvailable = ! hideEnterprisePlan;
	const isBloggerAvailable =
		( selectedPlan && isBloggerPlan( selectedPlan ) ) ||
		( sitePlanSlug && isBloggerPlan( sitePlanSlug ) );

	let currentSitePlanType = null;
	if ( sitePlanSlug ) {
		currentSitePlanType = getPlan( sitePlanSlug )?.type;
	}

	const availablePlanTypes = [
		TYPE_FREE,
		...( isBloggerAvailable ? [ TYPE_BLOGGER ] : [] ),
		TYPE_PERSONAL,
		TYPE_PREMIUM,
		TYPE_BUSINESS,
		TYPE_ECOMMERCE,
		...( isEnterpriseAvailable ? [ TYPE_ENTERPRISE_GRID_WPCOM ] : [] ),
		TYPE_WOOEXPRESS_SMALL,
		TYPE_WOOEXPRESS_MEDIUM,
		TYPE_WOO_HOSTED_BASIC,
		TYPE_WOO_HOSTED_PRO,
		TYPE_P2_PLUS,
	];

	let planTypes;
	switch ( intent ) {
		/* START: Guided Signup intents. See: pdDR7T-1xi-p2 */
		case 'plans-guided-segment-blogger':
		case 'plans-guided-segment-nonprofit':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-guided-segment-consumer-or-business':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-guided-segment-merchant':
		case 'plans-guided-segment-developer-or-agency':
			planTypes = [ TYPE_BUSINESS, TYPE_ECOMMERCE, TYPE_ENTERPRISE_GRID_WPCOM ];
			break;
		/* END: Guided signup intents. END */
		case 'plans-woocommerce':
			planTypes = [ TYPE_WOOEXPRESS_SMALL, TYPE_WOOEXPRESS_MEDIUM ];
			break;
		case 'plans-blog-onboarding':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-newsletter':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM ];
			break;
		case 'plans-new-hosted-site':
		case 'plans-ai-assembler-paid-only':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-new-hosted-site-business-only':
			planTypes = [ TYPE_BUSINESS ];
			break;
		case 'plans-ai-assembler-free-trial':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-import':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-plugins':
			planTypes = [
				...( currentSitePlanType ? [ currentSitePlanType ] : [] ),
				TYPE_BUSINESS,
				TYPE_ECOMMERCE,
			];
			break;
		case 'plans-upgrade': {
			// Show current plan plus all higher-tier plans (upgrade options only)
			const upgradePlanTypes = [
				TYPE_FREE,
				TYPE_PERSONAL,
				TYPE_PREMIUM,
				TYPE_BUSINESS,
				TYPE_ECOMMERCE,
			];
			if ( isEnterpriseAvailable ) {
				upgradePlanTypes.push( TYPE_ENTERPRISE_GRID_WPCOM );
			}

			// Find the index of the current plan in the hierarchy
			const currentPlanIndex = currentSitePlanType
				? upgradePlanTypes.findIndex( ( planType ) => planType === currentSitePlanType )
				: -1;

			if ( currentPlanIndex >= 0 ) {
				// Show current plan and all plans after it (higher tiers)
				planTypes = upgradePlanTypes.slice( currentPlanIndex );
			} else {
				// If current plan not found or no current plan, show all plans
				planTypes = upgradePlanTypes;
			}
			break;
		}
		case 'plans-upgrade-or-downgrade': {
			// Show all plans — used when the current plan is expired and the user
			// may want to downgrade as well as upgrade.
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			if ( isEnterpriseAvailable ) {
				planTypes.push( TYPE_ENTERPRISE_GRID_WPCOM );
			}
			break;
		}
		case 'plans-jetpack-app':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-jetpack-app-site-creation':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-p2':
			planTypes = [ TYPE_FREE ];

			// 2024-04-02 Disable upgrade to P2+
			// only include P2+ if it is the current plan
			if ( TYPE_P2_PLUS === currentSitePlanType ) {
				planTypes.push( TYPE_P2_PLUS );
			}

			break;
		case 'plans-default-wpcom':
			planTypes = [
				TYPE_FREE,
				...( isBloggerAvailable ? [ TYPE_BLOGGER ] : [] ),
				TYPE_PERSONAL,
				TYPE_PREMIUM,
				TYPE_BUSINESS,
				TYPE_ECOMMERCE,
				...( isEnterpriseAvailable ? [ TYPE_ENTERPRISE_GRID_WPCOM ] : [] ),
			];
			break;
		case 'plans-business-trial':
			planTypes = [ TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-student':
			planTypes = [ TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-videopress':
			planTypes = [ TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-affiliate':
			planTypes = [ TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-site-selected-legacy':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-playground':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-playground-premium':
			// This plan intent is currently not utilized but will be soon
			planTypes = [ TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-wordpress-hosting':
			planTypes = [ TYPE_BUSINESS, TYPE_ECOMMERCE, TYPE_ENTERPRISE_GRID_WPCOM ];
			break;
		case 'plans-website-builder':
			planTypes = [ TYPE_FREE, TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS ];
			break;
		case 'plans-woo-hosted':
			planTypes = [ TYPE_WOO_HOSTED_BASIC, TYPE_WOO_HOSTED_PRO ];
			break;
		// Used by the woo-hosting-solutions-flow ref: only show plans that support
		// post-checkout WooCommerce auto-install.
		case 'plans-woo-hosting-solutions':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		case 'plans-migration':
			planTypes = [ TYPE_PERSONAL, TYPE_PREMIUM, TYPE_BUSINESS, TYPE_ECOMMERCE ];
			break;
		default:
			planTypes = availablePlanTypes;
	}

	// Filters out the free plan  isSubdomainNotGenerated
	// This is because, on a free plan,  a custom domain can only redirect to the hosted site.
	// To effectively communicate this, a valid subdomain is necessary.
	if ( isSubdomainNotGenerated ) {
		planTypes = planTypes.filter( ( planType ) => planType !== TYPE_FREE );
	}

	return planTypes;
};

// TODO clk: move to plans data store
const useGridPlans: UseGridPlansType = ( {
	useCheckPlanAvailabilityForPurchase,
	useFreeTrialPlanSlugs,
	term = TERM_MONTHLY,
	intent,
	selectedPlan,
	selectedFeature,
	plansWithSelectedFeature,
	hiddenPlans,
	isInSignup,
	eligibleForFreeHostingTrial,
	isSubdomainNotGenerated,
	coupon,
	siteId,
	isDisplayingPlansNeededForFeature,
	highlightLabelOverrides,
	titleBadgeOverrides,
	taglineOverrides,
	isDomainOnlySite,
	reflectStorageSelectionInPlanPrices,
	usePlansGridRedesignNewDescription,
	showBillingDescriptionForIncreasedRenewalPrice,
} ) => {
	const translate = useTranslate();
	const freeTrialPlanSlugs = useFreeTrialPlanSlugs?.( {
		intent: intent ?? 'default',
		eligibleForFreeHostingTrial,
	} );
	const availablePlanSlugs = usePlansFromTypes( {
		planTypes: usePlanTypesWithIntent( {
			intent: 'default',
			selectedPlan,
			siteId,
			hiddenPlans,
			isSubdomainNotGenerated,
		} ),
		term,
		intent,
	} );
	const planSlugsForIntent = usePlansFromTypes( {
		planTypes: usePlanTypesWithIntent( {
			intent,
			selectedPlan,
			siteId,
			hiddenPlans,
			isSubdomainNotGenerated,
		} ),
		term,
		intent,
	} );

	const { planSlug: sitePlanSlug, purchaseId } = Plans.useCurrentPlan( { siteId } ) || {};

	const plansAvailabilityForPurchase = useCheckPlanAvailabilityForPurchase( {
		planSlugs: availablePlanSlugs,
		siteId,
		shouldIgnorePlanOwnership: !! purchaseId, // Ignore plan ownership only if the site is on a paid plan
	} );

	// only fetch highlights for the plans that are available for the intent

	const highlightLabels = useHighlightLabels( {
		intent,
		planSlugs: planSlugsForIntent,
		currentSitePlanSlug: sitePlanSlug,
		selectedPlan,
		plansAvailabilityForPurchase,
		highlightLabelOverrides,
		isDomainOnlySite: isDomainOnlySite || false,
	} );

	const titleBadges = useTitleBadges( {
		intent,
		planSlugs: planSlugsForIntent,
		titleBadgeOverrides,
	} );

	// TODO: pricedAPIPlans to be queried from data-store package
	const pricedAPIPlans = Plans.usePlans( { coupon } );
	const pricingMeta = Plans.usePricingMetaForGridPlans( {
		planSlugs: availablePlanSlugs,
		coupon,
		siteId,
		useCheckPlanAvailabilityForPurchase,
		reflectStorageSelectionInPlanPrices,
		showBillingDescriptionForIncreasedRenewalPrice,
	} );

	// Null return would indicate that we are still loading the data. No grid without grid plans.
	if ( ! pricingMeta || pricedAPIPlans.isLoading ) {
		return null;
	}

	const visiblePlanSlugs = getVisibleGridPlanSlugs( {
		planSlugs: availablePlanSlugs,
		planSlugsForIntent,
		selectedPlan,
		selectedFeature,
		plansWithSelectedFeature,
		currentPlanSlug: sitePlanSlug,
		hiddenPlans,
		isDisplayingPlansNeededForFeature,
	} );

	return availablePlanSlugs.map( ( planSlug ) => {
		const planConstantObj = applyTestFiltersToPlansList( planSlug, undefined );
		const planObject = pricedAPIPlans.data?.[ planSlug ];
		const isMonthlyPlan = isMonthly( planSlug );
		/**
		 * TODO: checking isInSignup below seems redundant. We should be able to remove it.
		 * - double check whether Stepper does something else with a site ID and current plan
		 * while still in Signup flow
		 */
		const availableForPurchase = !! ( isInSignup || plansAvailabilityForPurchase?.[ planSlug ] );
		const isCurrentPlan = sitePlanSlug ? isSamePlan( sitePlanSlug, planSlug ) : false;

		let tagline: TranslateResult;
		let hasIntentSpecificTagline = false;
		if ( 'plans-newsletter' === intent ) {
			tagline = planConstantObj.getNewsletterTagLine?.() ?? '';
			hasIntentSpecificTagline = !! tagline;
		} else if ( 'plans-blog-onboarding' === intent ) {
			tagline = planConstantObj.getBlogOnboardingTagLine?.() ?? '';
			hasIntentSpecificTagline = !! tagline;
		} else if ( 'plans-woo-hosting-solutions' === intent ) {
			hasIntentSpecificTagline = true;
			if ( isPersonalPlan( planSlug ) ) {
				tagline = translate(
					'Try out a store idea with low commitment. Custom domain and basic tools.'
				);
			} else if ( isPremiumPlan( planSlug ) ) {
				tagline = translate(
					'A solid foundation for new stores. More design options and faster support when you need help.'
				);
			} else if ( isBusinessPlan( planSlug ) ) {
				tagline = translate(
					'Built for real stores. 24/7 priority support, advanced features, and the performance your customers expect.'
				);
			} else if ( isEcommercePlan( planSlug ) ) {
				tagline = translate(
					'For serious stores. Priority support, advanced extensions, and premium store themes.'
				);
			} else {
				tagline = planConstantObj.getPlanTagline?.() ?? '';
				hasIntentSpecificTagline = false;
			}
		} else {
			tagline = planConstantObj.getPlanTagline?.() ?? '';
		}

		/*
		 * The focused and redesign copy are written for the standard WordPress.com plans, so they
		 * only replace a tagline that is not already specific to this surface: an intent that
		 * supplies its own (newsletter, blog onboarding, Woo hosting solutions), or a plan outside
		 * the wpcom group that overrides getPlanTagline -- P2 Free, which is TYPE_FREE but
		 * GROUP_P2, is the live case.
		 */
		if ( ! hasIntentSpecificTagline && isWpComPlan( planSlug ) ) {
			const existingTagline = tagline;
			if ( isFreePlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Start your WordPress journey.' )
						? translate( 'Start your WordPress journey.' )
						: existingTagline;
			} else if ( isPersonalPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Build your presence with a site you can customize.' )
						? translate( 'Build your presence with a site you can customize.' )
						: existingTagline;
			} else if ( isPremiumPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Accept payments on your site and reach more people.' )
						? translate( 'Accept payments on your site and reach more people.' )
						: existingTagline;
			} else if ( isBusinessPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Grow your business with powerful tools and priority support.' )
						? translate( 'Grow your business with powerful tools and priority support.' )
						: existingTagline;
			} else if ( isEcommercePlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Run an online store and keep more of what you earn.' )
						? translate( 'Run an online store and keep more of what you earn.' )
						: existingTagline;
			} else if ( isWpcomEnterpriseGridPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Publish securely at enterprise scale.' )
						? translate( 'Publish securely at enterprise scale.' )
						: existingTagline;
			}
		}

		if (
			usePlansGridRedesignNewDescription &&
			! hasIntentSpecificTagline &&
			isWpComPlan( planSlug )
		) {
			const existingTagline = tagline;
			if ( isFreePlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'For exploring WordPress.' )
						? translate( 'For exploring WordPress.' )
						: existingTagline;
			} else if ( isPersonalPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'For making a personal site or blog truly yours.' )
						? translate( 'For making a personal site or blog truly yours.' )
						: existingTagline;
			} else if ( isPremiumPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'For creators and professionals building a credible presence.' )
						? translate( 'For creators and professionals building a credible presence.' )
						: existingTagline;
			} else if ( isBusinessPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation(
						'For businesses and developers who need powerful tools and priority support.'
					)
						? translate(
								'For businesses and developers who need powerful tools and priority support.'
							)
						: existingTagline;
			} else if ( isEcommercePlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'For merchants growing an online store.' )
						? translate( 'For merchants growing an online store.' )
						: existingTagline;
			} else if ( isWpcomEnterpriseGridPlan( planSlug ) ) {
				tagline =
					i18n.getLocaleSlug()?.startsWith( 'en' ) ||
					i18n.hasTranslation( 'Publish securely at enterprise scale.' )
						? translate( 'Publish securely at enterprise scale.' )
						: existingTagline;
			}
		}

		// Per-flow tagline override wins over the computed/experiment copy above.
		if ( taglineOverrides?.[ planSlug ] ) {
			tagline = taglineOverrides[ planSlug ];
		}

		// The enterprise plan isn't returned by the plans endpoint, so it has no
		// server-provided product name; fall back to its fixed path slug.
		const productNameShort = isWpcomEnterpriseGridPlan( planSlug )
			? 'enterprise'
			: ( planObject?.productNameShort ?? null );

		// cartItemForPlan done in line here as it's a small piece of logic to pass another selector for
		const cartItemForPlan =
			isWpComFreePlan( planSlug ) || isWpcomEnterpriseGridPlan( planSlug )
				? null
				: {
						product_slug: planSlug,
					};

		const isVisible = visiblePlanSlugs.includes( planSlug );
		const freeTrialPlanSlug = freeTrialPlanSlugs?.[ planConstantObj.type ];

		return {
			planSlug,
			freeTrialPlanSlug,
			isVisible,
			tagline,
			availableForPurchase,
			productNameShort,
			planTitle: planConstantObj.getTitle?.() ?? '',
			billingTimeframe: planConstantObj.getBillingTimeFrame?.(),
			current: isCurrentPlan,
			isMonthlyPlan,
			cartItemForPlan,
			highlightLabel: highlightLabels[ planSlug ],
			titleBadge: titleBadges[ planSlug ],
			pricing: pricingMeta[ planSlug ],
		};
	} );
};

export default useGridPlans;
