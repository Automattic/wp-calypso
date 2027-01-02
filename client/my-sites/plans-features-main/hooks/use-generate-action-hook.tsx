import {
	type PlanSlug,
	isFreePlan,
	isBusinessPlan,
	isWpcomEnterpriseGridPlan,
	getPlanClass,
	planMatches,
	TERM_TRIENNIALLY,
	TERM_BIENNIALLY,
	TERM_ANNUALLY,
	PLAN_ECOMMERCE_TRIAL_MONTHLY,
	PLAN_MIGRATION_TRIAL_MONTHLY,
	PLAN_HOSTING_TRIAL_MONTHLY,
	PLAN_WOO_HOSTED_FREE_TRIAL_MONTHLY,
	isWooExpressMediumPlan,
	isWooExpressSmallPlan,
	isWooHostedPlan,
	isBusinessTrial,
	getPlan,
} from '@automattic/calypso-products';
import { AddOns, PlanPricing, Plans } from '@automattic/data-stores';
import { useState } from '@wordpress/element';
import { type LocalizeProps, type TranslateResult, useTranslate } from 'i18n-calypso';
import { useSelector } from 'calypso/state';
import getDomainFromHomeUpsellInQuery from 'calypso/state/selectors/get-domain-from-home-upsell-in-query';
import {
	FREE_HOSTING_TRIAL_ENABLED,
	isUserEligibleForFreeHostingTrial,
} from 'calypso/state/selectors/is-user-eligible-for-free-hosting-trial';
import { getSitePlan } from 'calypso/state/sites/plans/selectors';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import { isCurrentUserCurrentPlanOwner } from 'calypso/state/sites/plans/selectors/is-current-user-current-plan-owner';
import isCurrentPlanPaid from 'calypso/state/sites/selectors/is-current-plan-paid';
import { IAppState } from 'calypso/state/types';
import {
	isInstantPlanChange,
	isScheduledOnlyPlanChange,
	isScheduledTermChangeEnabled,
	isShorterTermPlanChange,
	isTermChangeLimitedPlanChange,
} from '../scheduled-term-change';
import useGenerateActionCallback, {
	type CheckoutAttribution,
} from './use-generate-action-callback';
import useRenewalPricingPostButtonText from './use-renewal-pricing-post-button-text';
import type {
	GridAction,
	PlansIntent,
	UseAction,
	UseActionCallback,
} from '@automattic/plans-grid-next';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

type UseActionHookProps = {
	availableForPurchase?: boolean;
	cartItemForPlan?: MinimalRequestCartProduct | null;
	isFreeTrialAction?: boolean;
	isLargeCurrency?: boolean;
	isStuck?: boolean;
	planSlug: PlanSlug;
	priceString?: string;
	selectedStorageAddOn?: AddOns.AddOnMeta | null;
	/**
	 * We could derive `billingPeriod` directly from here (via `usePricingMetaForGridPlans`),
	 * although it will be ambiguous since we can't know how it was called from consuming end (what props were passed in).
	 */
	billingPeriod?: PlanPricing[ 'billPeriod' ];
	currentPlanBillingPeriod?: PlanPricing[ 'billPeriod' ];
	/**
	 * We can safely derive `planTitle` from one of the data-store or calypso-products hooks/selectors.
	 */
	planTitle?: TranslateResult;
	pricing?: Plans.PricingMetaForGridPlan | null;
};

export default function useGenerateActionHook( {
	siteId,
	cartHandler,
	flowName,
	plansIntent,
	isInSignup,
	isLaunchPage,
	showModalAndExit,
	coupon,
	showBillingDescriptionForIncreasedRenewalPrice,
	enableCategorisedFeatures,
	redirectTo,
	pluginSlug,
	checkoutAttribution,
	isDelayedDowngradePending,
	delayedDowngradeToProductSlug,
	onRenewCurrentPlan,
}: {
	siteId?: number | null;
	cartHandler?: ( cartItems?: MinimalRequestCartProduct[] | null ) => void;
	flowName?: string | null;
	plansIntent?: PlansIntent | null;
	isInSignup: boolean;
	isLaunchPage: boolean | null;
	showModalAndExit?: ( planSlug: PlanSlug ) => boolean | Promise< boolean >;
	coupon?: string;
	showBillingDescriptionForIncreasedRenewalPrice?: string | null;
	enableCategorisedFeatures?: boolean;
	redirectTo?: string;
	pluginSlug?: string;
	/** Purchase attribution forwarded to the upgrade checkout. */
	checkoutAttribution?: CheckoutAttribution;
	/** True when a downgrade has been scheduled for the current plan's renewal. */
	isDelayedDowngradePending?: boolean;
	/** The product slug the scheduled downgrade will land on, if any. */
	delayedDowngradeToProductSlug?: string | null;
	/** Routes the current plan's CTA to a renewal checkout when a downgrade is pending. */
	onRenewCurrentPlan?: () => void;
} ): UseAction {
	const translate = useTranslate();
	const currentPlan = Plans.useCurrentPlan( { siteId } );
	const currentPlanExpiryDate = Plans.useCurrentPlanExpiryDate( { siteId } );
	const isPlanExpired = currentPlanExpiryDate
		? currentPlanExpiryDate.getTime() < Date.now()
		: false;

	const sitePlanSlug = currentPlan?.planSlug;
	const domainFromHomeUpsellFlow = useSelector( getDomainFromHomeUpsellInQuery );
	const canUserManageCurrentPlan = useSelector( ( state: IAppState ) =>
		siteId
			? ! isCurrentPlanPaid( state, siteId ) || isCurrentUserCurrentPlanOwner( state, siteId )
			: null
	);
	const eligibleForFreeHostingTrial = useSelector( isUserEligibleForFreeHostingTrial );

	const [ isLoading, setIsLoading ] = useState( false );

	// TODO: Remove this hook call and inline the logic into respective functions
	const getActionCallback = useGenerateActionCallback( {
		currentPlan,
		eligibleForFreeHostingTrial,
		cartHandler,
		flowName,
		intent: plansIntent,
		showModalAndExit,
		sitePlanSlug,
		siteId,
		coupon,
		redirectTo,
		pluginSlug,
		checkoutAttribution,
	} );

	const useActionHook = ( {
		availableForPurchase,
		cartItemForPlan,
		isFreeTrialAction,
		isLargeCurrency,
		isStuck,
		planSlug,
		priceString,
		selectedStorageAddOn,
		billingPeriod,
		currentPlanBillingPeriod,
		planTitle,
		pricing,
	}: UseActionHookProps ): GridAction => {
		const availableForDowngrade = useSelector( ( state: IAppState ) =>
			siteId
				? ( getSitePlan( state, siteId, planSlug ) as { availableForDowngrade?: boolean } | null )
						?.availableForDowngrade
				: undefined
		);
		const getScheduledChangeSitePlans = ( state: IAppState ) =>
			siteId && isScheduledTermChangeEnabled() ? getPlansBySiteId( state, siteId ).data : null;
		const isScheduledOnlyTarget = useSelector( ( state: IAppState ) =>
			isScheduledOnlyPlanChange(
				getScheduledChangeSitePlans( state )?.find( ( p ) => p.productSlug === planSlug )
			)
		);
		const isInstantPlanChangeTarget = useSelector( ( state: IAppState ) =>
			isInstantPlanChange(
				getScheduledChangeSitePlans( state )?.find( ( p ) => p.productSlug === planSlug )
			)
		);
		const isTermChangeLimitedTarget = useSelector( ( state: IAppState ) =>
			isTermChangeLimitedPlanChange(
				getScheduledChangeSitePlans( state )?.find( ( p ) => p.productSlug === planSlug )
			)
		);
		const isScheduledTermChange = useSelector( ( state: IAppState ) => {
			const sitePlans = getScheduledChangeSitePlans( state );
			return isShorterTermPlanChange(
				sitePlans?.find( ( p ) => p.currentPlan ),
				sitePlans?.find( ( p ) => p.productSlug === planSlug )
			);
		} );
		// Get renewal pricing text - this will be used as postButtonText if available
		const renewalPricingText = useRenewalPricingPostButtonText( {
			planSlug,
			pricing,
			showBillingDescriptionForIncreasedRenewalPrice,
			enableCategorisedFeatures,
		} );
		/**
		 * 1. Enterprise Plan actions
		 */
		if ( isWpcomEnterpriseGridPlan( planSlug ) ) {
			return {
				primary: {
					callback: getActionCallback( { planSlug, cartItemForPlan, selectedStorageAddOn } ),
					status: 'enabled',
					text: translate( 'Learn more' ),
					ariaLabel: translate( 'Learn more about Enterprise plan' ),
				},
			};
		}

		/**
		 * 2. Launch Page actions
		 */
		if ( isLaunchPage ) {
			return getLaunchPageAction( {
				getActionCallback,
				planSlug,
				cartItemForPlan,
				selectedStorageAddOn,
				translate,
				isLargeCurrency,
				isStuck,
				planTitle,
				priceString,
			} );
		}

		/**
		 * 3. Onboarding actions
		 */
		if ( isInSignup ) {
			const action = getSignupAction( {
				getActionCallback,
				planSlug,
				cartItemForPlan,
				selectedStorageAddOn,
				translate,
				isLargeCurrency,
				isStuck,
				planTitle,
				priceString,
				isFreeTrialAction,
				eligibleForFreeHostingTrial,
				plansIntent,
			} );
			return {
				...action,
				postButtonText: action.postButtonText || renewalPricingText || undefined,
			};
		}

		/**
		 * 4. Logged-In (Admin) Plans actions
		 */
		const action = getLoggedInPlansAction( {
			getActionCallback,
			planSlug,
			cartItemForPlan,
			selectedStorageAddOn,
			translate,
			isLargeCurrency,
			isStuck,
			planTitle,
			priceString,
			sitePlanSlug,
			availableForPurchase,
			availableForDowngrade,
			isScheduledOnlyTarget,
			isInstantPlanChangeTarget,
			isTermChangeLimitedTarget,
			isScheduledTermChange,
			domainFromHomeUpsellFlow,
			canUserManageCurrentPlan,
			isPlanExpired,
			currentPlanBillingPeriod,
			billingPeriod,
			setIsLoading,
			isLoading,
			plansIntent,
			isDelayedDowngradePending,
			delayedDowngradeToProductSlug,
			onRenewCurrentPlan,
		} );
		return {
			...action,
			postButtonText: renewalPricingText || action.postButtonText || undefined,
		};
	};

	return useActionHook;
}

function getLaunchPageAction( {
	getActionCallback,
	planSlug,
	cartItemForPlan,
	selectedStorageAddOn,
	translate,
	isLargeCurrency,
	isStuck,
	planTitle,
	priceString,
}: {
	getActionCallback: UseActionCallback;
	planSlug: PlanSlug;
	translate: LocalizeProps[ 'translate' ];
} & UseActionHookProps ) {
	const createLaunchPageAction = ( text: TranslateResult ) => ( {
		primary: {
			callback: getActionCallback( { planSlug, cartItemForPlan, selectedStorageAddOn } ),
			text,
		},
	} );

	if ( isFreePlan( planSlug ) ) {
		return createLaunchPageAction(
			translate( 'Keep this plan', {
				comment:
					'A selection to keep the current plan. Check screenshot - https://cloudup.com/cb_9FMG_R01',
			} )
		);
	}
	if ( isStuck ) {
		/**
		 * `isStuck` indicates the buttons are fixed/sticky in the grid, and we show the price alongside the plan name.
		 */
		return createLaunchPageAction(
			isLargeCurrency
				? translate( 'Select %(plan)s {{span}}%(priceString)s{{/span}}', {
						args: {
							plan: planTitle ?? '',
							priceString: priceString ?? '',
						},
						comment:
							'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Select Premium $10',
						components: {
							span: <span className="plan-features-2023-grid__actions-signup-plan-text" />,
						},
					} )
				: translate( 'Select %(plan)s ⋅ %(priceString)s', {
						args: {
							plan: planTitle ?? '',
							priceString: priceString ?? '',
						},
						comment:
							'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Select Premium ⋅ $10',
					} )
		);
	}

	return createLaunchPageAction(
		translate( 'Select %(plan)s', {
			args: { plan: planTitle ?? '' },
			context: 'Button to select a paid plan by plan name, e.g., "Select Personal"',
			comment:
				'A button to select a new paid plan. Check screenshot - https://cloudup.com/cb_9FMG_R01',
		} )
	);
}

function getSignupAction( {
	getActionCallback,
	planSlug,
	cartItemForPlan,
	selectedStorageAddOn,
	translate,
	isLargeCurrency,
	isStuck,
	planTitle,
	priceString,
	isFreeTrialAction,
	eligibleForFreeHostingTrial,
	plansIntent,
}: {
	getActionCallback: UseActionCallback;
	planSlug: PlanSlug;
	translate: LocalizeProps[ 'translate' ];
	eligibleForFreeHostingTrial: boolean;
	plansIntent?: PlansIntent | null;
} & UseActionHookProps ): GridAction {
	const createSignupAction = (
		text: TranslateResult,
		postButtonText?: TranslateResult,
		ariaLabel?: TranslateResult
	) => ( {
		primary: {
			callback: getActionCallback( { planSlug, cartItemForPlan, selectedStorageAddOn } ),
			text,
			ariaLabel,
		},
		postButtonText,
	} );

	if ( isFreeTrialAction ) {
		return createSignupAction( translate( 'Try for free' ) );
	}

	if ( isFreePlan( planSlug ) ) {
		return createSignupAction( translate( 'Start with Free' ) );
	}

	if ( isStuck ) {
		/**
		 * `isStuck` indicates the buttons are fixed/sticky in the grid, and we show the price alongside the plan name.
		 */
		return createSignupAction(
			isLargeCurrency
				? translate( 'Get %(plan)s {{span}}%(priceString)s{{/span}}', {
						args: {
							plan: planTitle ?? '',
							priceString: priceString ?? '',
						},
						comment:
							'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Get Premium ⋅ $10',
						components: {
							span: <span className="plan-features-2023-grid__actions-signup-plan-text" />,
						},
					} )
				: translate( 'Get %(plan)s ⋅ %(priceString)s', {
						args: {
							plan: planTitle ?? '',
							priceString: priceString ?? '',
						},
						comment:
							'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Get Premium ⋅ $10',
					} ),
			undefined,
			translate( 'Get %(plan)s plan %(priceString)s', {
				args: {
					plan: planTitle ?? '',
					priceString: priceString ?? '',
				},
				comment:
					'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Get Premium $10',
			} )
		);
	}

	if (
		isBusinessPlan( planSlug ) &&
		! eligibleForFreeHostingTrial &&
		plansIntent === 'plans-new-hosted-site' &&
		FREE_HOSTING_TRIAL_ENABLED
	) {
		return createSignupAction(
			translate( 'Get %(plan)s', {
				args: {
					plan: planTitle ?? '',
				},
			} ),
			translate( "You've already used your free trial! Thanks!" ),
			translate( 'Get %(plan)s plan', {
				args: {
					plan: planTitle ?? '',
				},
			} )
		);
	}

	return createSignupAction(
		translate( 'Get %(plan)s', {
			args: {
				plan: planTitle ?? '',
			},
		} ),
		undefined,
		translate( 'Get %(plan)s plan', {
			args: {
				plan: planTitle ?? '',
			},
		} )
	);
}

function getLoggedInPlansAction( {
	getActionCallback,
	planSlug,
	cartItemForPlan,
	selectedStorageAddOn,
	translate,
	isLargeCurrency,
	isStuck,
	planTitle,
	priceString,
	sitePlanSlug,
	availableForPurchase,
	availableForDowngrade,
	isScheduledOnlyTarget,
	isInstantPlanChangeTarget,
	isTermChangeLimitedTarget,
	isScheduledTermChange,
	domainFromHomeUpsellFlow,
	canUserManageCurrentPlan,
	isPlanExpired,
	currentPlanBillingPeriod,
	billingPeriod,
	isLoading,
	setIsLoading,
	plansIntent,
	isDelayedDowngradePending,
	delayedDowngradeToProductSlug,
	onRenewCurrentPlan,
}: {
	getActionCallback: UseActionCallback;
	planSlug: PlanSlug;
	translate: LocalizeProps[ 'translate' ];
	sitePlanSlug: PlanSlug | undefined;
	domainFromHomeUpsellFlow: string | null;
	isPlanExpired: boolean;
	canUserManageCurrentPlan: boolean | null;
	isLoading: boolean;
	setIsLoading: ( value: boolean ) => void;
	plansIntent?: PlansIntent | null;
	availableForDowngrade?: boolean;
	/** Whether the server only allows moving to this plan at the current plan's renewal. */
	isScheduledOnlyTarget?: boolean;
	/** Whether the server allows moving to this plan now, with a refund. */
	isInstantPlanChangeTarget?: boolean;
	/**
	 * Whether only a Happiness Engineer may move to this plan, because the billing
	 * term was already changed in the last 12 months.
	 */
	isTermChangeLimitedTarget?: boolean;
	/**
	 * Whether this plan bills on a shorter term than the current one, such as
	 * monthly from annual.
	 */
	isScheduledTermChange?: boolean;
	isDelayedDowngradePending?: boolean;
	delayedDowngradeToProductSlug?: string | null;
	onRenewCurrentPlan?: () => void;
} & UseActionHookProps ): GridAction {
	const isUpgradeFlow =
		plansIntent &&
		[ 'plans-upgrade', 'plans-upgrade-or-downgrade', 'plans-woo-hosted' ].includes( plansIntent );
	// Term matters: a longer-term card of the tier the user already owns is a term upgrade, not
	// the plan they're on, so it has to stay purchasable.
	const current = sitePlanSlug === planSlug;
	const isTrialPlan =
		sitePlanSlug === PLAN_ECOMMERCE_TRIAL_MONTHLY ||
		sitePlanSlug === PLAN_MIGRATION_TRIAL_MONTHLY ||
		sitePlanSlug === PLAN_HOSTING_TRIAL_MONTHLY ||
		sitePlanSlug === PLAN_WOO_HOSTED_FREE_TRIAL_MONTHLY;

	const createLoggedInPlansAction = (
		text: TranslateResult,
		variant: GridAction[ 'primary' ][ 'variant' ] = 'primary',
		ariaLabel?: TranslateResult,
		status?: GridAction[ 'primary' ][ 'status' ]
	) => ( {
		primary: {
			callback: async () => {
				// FIXME:
				// This callback is utilizing the implict knowledge that we know the only true async
				// action happening in the logged-in plans grid. Once `useGenerateActionHook` and `UseGenerateActionCallback` are merged
				// as described by Automattic/martech#3170, we will be able to clean this up.
				setIsLoading( true );
				await getActionCallback( {
					planSlug,
					cartItemForPlan,
					selectedStorageAddOn,
					availableForPurchase,
				} )();
				setIsLoading( false );
				return;
			},
			status:
				status ?? ( ( isLoading ? 'blocked' : 'enabled' ) as GridAction[ 'primary' ][ 'status' ] ),
			text,
			ariaLabel,
			variant,
		},
	} );

	// All actions for the current plan
	if ( current ) {
		// For the plans-upgrade intent, show "Your plan" as a non-clickable indicator,
		// unless a downgrade is scheduled — then offer to renew the current plan so
		// the user is reminded they can keep it instead of letting the downgrade apply.
		if ( isUpgradeFlow ) {
			if ( isDelayedDowngradePending && onRenewCurrentPlan ) {
				return {
					primary: {
						callback: onRenewCurrentPlan,
						status: 'enabled',
						text: translate( 'Renew %(plan)s', {
							args: { plan: planTitle ?? '' },
							comment: '%(plan)s is the name of the current plan, e.g. "Renew Premium"',
						} ),
						variant: 'primary',
					},
				};
			}
			return {
				primary: {
					callback: () => {},
					status: 'disabled',
					text: translate( 'Your plan' ),
					variant: 'secondary',
				},
			};
		}

		if ( isFreePlan( planSlug ) ) {
			return createLoggedInPlansAction(
				translate( 'Manage add-ons', { context: 'verb' } ),
				'secondary'
			);
		}
		if ( domainFromHomeUpsellFlow ) {
			return createLoggedInPlansAction(
				translate( 'Keep my plan', { context: 'verb' } ),
				'secondary'
			);
		}
		if ( canUserManageCurrentPlan && isPlanExpired ) {
			return createLoggedInPlansAction( translate( 'Renew plan' ), 'secondary' );
		}

		if ( canUserManageCurrentPlan ) {
			return createLoggedInPlansAction( translate( 'Manage plan' ), 'secondary' );
		}

		return createLoggedInPlansAction( translate( 'View plan' ), 'secondary' );
	}

	if ( isTermChangeLimitedTarget ) {
		return createLoggedInPlansAction(
			translate( 'Contact support', { context: 'verb' } ),
			'secondary',
			undefined,
			canUserManageCurrentPlan ? undefined : 'disabled'
		);
	}

	// Downgrade action if the plan is not available for purchase and is available for downgrade
	if ( ! availableForPurchase ) {
		if ( availableForDowngrade ) {
			// When this is the plan a scheduled downgrade will land on, surface that it
			// is already queued rather than offering to downgrade again.
			// Once terms can differ, only the exact product is the target: a scheduled
			// Premium monthly must not also mark the Premium annual card.
			const isDelayedDowngradeTarget = isScheduledTermChangeEnabled()
				? isDelayedDowngradePending && planSlug === delayedDowngradeToProductSlug
				: isUpgradeFlow &&
					isDelayedDowngradePending &&
					delayedDowngradeToProductSlug &&
					getPlanClass( planSlug ) === getPlanClass( delayedDowngradeToProductSlug as PlanSlug );
			if ( isDelayedDowngradeTarget ) {
				return createLoggedInPlansAction(
					isScheduledTermChange
						? translate( 'Changing at renewal' )
						: translate( 'Downgrade at renewal' ),
					'secondary',
					undefined,
					'disabled'
				);
			}
			if ( isScheduledTermChange && isScheduledOnlyTarget ) {
				return createLoggedInPlansAction(
					translate( 'Switch at renewal', { context: 'verb' } ),
					'secondary',
					undefined,
					canUserManageCurrentPlan ? undefined : 'disabled'
				);
			}
			return createLoggedInPlansAction(
				translate( 'Downgrade', { context: 'verb' } ),
				'secondary',
				undefined,
				canUserManageCurrentPlan ? undefined : 'disabled'
			);
		}
		// Not purchasable and not downgradeable — return a disabled no-op to avoid
		// falling through to the upgrade button path.
		return createLoggedInPlansAction( '', 'secondary', undefined, 'disabled' );
	}

	/**
	 * This action would be shown if the selected billing period is
	 * less than the billing period of the current plan.
	 * TODO: investigate since we already hide lower terms in the interval dropdown.
	 */
	if (
		sitePlanSlug &&
		! current &&
		! isTrialPlan &&
		currentPlanBillingPeriod &&
		billingPeriod &&
		currentPlanBillingPeriod > billingPeriod
	) {
		if ( isScheduledOnlyTarget ) {
			return createLoggedInPlansAction(
				translate( 'Switch at renewal', { context: 'verb' } ),
				'secondary',
				undefined,
				canUserManageCurrentPlan ? undefined : 'disabled'
			);
		}
		if ( isInstantPlanChangeTarget ) {
			return createLoggedInPlansAction(
				translate( 'Switch now', { context: 'verb' } ),
				'secondary',
				undefined,
				canUserManageCurrentPlan ? undefined : 'disabled'
			);
		}
		return createLoggedInPlansAction(
			translate( 'Contact support', { context: 'verb' } ),
			'secondary'
		);
	}

	/**
	 * `isStuck` indicates the buttons are fixed/sticky in the grid, and we show the price alongside the plan name.
	 */
	if ( isStuck ) {
		return createLoggedInPlansAction(
			isLargeCurrency
				? translate( 'Get %(plan)s {{span}}%(priceString)s{{/span}}', {
						args: {
							plan: planTitle ?? '',
							priceString: priceString ?? '',
						},
						comment:
							'%(plan)s is the name of the plan and %(priceString)s is the full price including the currency. Eg: Get Premium ⋅ $10',
						components: {
							span: <span className="plan-features-2023-grid__actions-signup-plan-text" />,
						},
					} )
				: translate( 'Upgrade ⋅ %(priceString)s', {
						context: 'verb',
						args: { priceString: priceString ?? '' },
						comment:
							'%(priceString)s is the full price including the currency. Eg: Get Upgrade ⋅ $10',
					} ),
			'primary',
			translate( 'Upgrade to %(plan)s plan, %(priceString)s', {
				context: 'verb',
				args: {
					plan: planTitle ?? '',
					priceString: priceString ?? '',
				},
			} )
		);
	}

	// If the current plan matches on a lower-term, then show an "Upgrade to..." button.
	if (
		sitePlanSlug &&
		getPlanClass( planSlug ) === getPlanClass( sitePlanSlug ) &&
		! isTrialPlan
	) {
		if ( planMatches( planSlug, { term: TERM_TRIENNIALLY } ) ) {
			return createLoggedInPlansAction( translate( 'Upgrade to Triennial' ) );
		}

		if ( planMatches( planSlug, { term: TERM_BIENNIALLY } ) ) {
			return createLoggedInPlansAction( translate( 'Upgrade to Biennial' ) );
		}

		if ( planMatches( planSlug, { term: TERM_ANNUALLY } ) ) {
			return createLoggedInPlansAction( translate( 'Upgrade to Yearly' ) );
		}
	}

	// Some flows prefer to have the CTA read "Get {plan name} plan".
	if (
		isBusinessTrial( sitePlanSlug || '' ) ||
		isWooHostedPlan( sitePlanSlug || '' ) ||
		isWooExpressMediumPlan( sitePlanSlug || '' ) ||
		isWooExpressSmallPlan( sitePlanSlug || '' )
	) {
		return createLoggedInPlansAction(
			translate( 'Get %(plan)s', {
				textOnly: true,
				args: {
					plan: getPlan( planSlug )?.getTitle() || '',
				},
			} ),
			'primary',
			translate( 'Get %(plan)s plan', {
				textOnly: true,
				args: {
					plan: getPlan( planSlug )?.getTitle() || '',
				},
			} )
		);
	}

	return createLoggedInPlansAction(
		translate( 'Upgrade', { context: 'verb' } ),
		'primary',
		undefined,
		canUserManageCurrentPlan ? undefined : 'disabled'
	);
}
