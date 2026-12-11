import {
	applyTestFiltersToPlansList,
	isMonthly,
	isWooExpressPlan,
	type FeatureList,
	FEATURE_CUSTOM_DOMAIN,
	FEATURE_GUIDED_WEBSITE_BUILDER,
	FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED,
} from '@automattic/calypso-products';
import { useMemo } from '@wordpress/element';
import { useTranslate } from 'i18n-calypso';
import { hasTailoredFeatureList } from '../../constants';
import { getAiCreditsComparisonLabel } from '../../lib/ai-credits';
import getPlanFeaturesObject from '../../lib/get-plan-features-object';
import usePlanFeaturesForGridPlans from './use-plan-features-for-grid-plans';
import type {
	TransformedFeatureObject,
	PlanFeaturesForGridPlan,
	PlansIntent,
	GridPlan,
} from '../../types';

export type UseRestructuredPlanFeaturesForComparisonGrid = ( {
	gridPlans,
	allFeaturesList,
	hasRedeemedDomainCredit,
	intent,
	showLegacyStorageFeature,
	selectedFeature,
	showAiCredits,
}: {
	gridPlans: Omit< GridPlan, 'features' >[];
	allFeaturesList: FeatureList;
	hasRedeemedDomainCredit?: boolean;
	intent?: PlansIntent;
	selectedFeature?: string | null;
	showLegacyStorageFeature?: boolean;
	showAiCredits?: boolean;
} ) => { [ planSlug: string ]: PlanFeaturesForGridPlan };

const useRestructuredPlanFeaturesForComparisonGrid: UseRestructuredPlanFeaturesForComparisonGrid =
	( {
		gridPlans,
		allFeaturesList,
		hasRedeemedDomainCredit,
		intent,
		selectedFeature,
		showLegacyStorageFeature,
		showAiCredits,
	} ) => {
		const translate = useTranslate();
		const planFeaturesForGridPlans = usePlanFeaturesForGridPlans( {
			gridPlans,
			allFeaturesList,
			intent,
			selectedFeature,
			showLegacyStorageFeature,
		} );

		return useMemo( () => {
			// An intent that curates its own comparison list keeps it; see TAILORED_FEATURE_LIST_INTENTS.
			const useDifferentiationFeatures = ! hasTailoredFeatureList( intent );
			let previousPlan = null;
			const planFeatureMap: Record< string, PlanFeaturesForGridPlan > = {};

			for ( const gridPlan of gridPlans ) {
				const planSlug = gridPlan.planSlug;
				const planConstantObj = applyTestFiltersToPlansList( planSlug, undefined );
				const annualPlansOnlyFeatures = planConstantObj.getAnnualPlansOnlyFeatures?.();
				const isMonthlyPlan = isMonthly( planSlug );

				let wpcomFeatures;

				// Use the differentiation comparison override when present.
				if (
					useDifferentiationFeatures &&
					planConstantObj.get2023PlanComparisonFeatureOverrideForExperiment?.()?.length
				) {
					wpcomFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PlanComparisonFeatureOverrideForExperiment().slice(),
						true
					);
				} else if (
					// Check if there's a specific override for comparison
					planConstantObj.get2023PlanComparisonFeatureOverride?.().length
				) {
					wpcomFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PlanComparisonFeatureOverride().slice()
					);
				} else if ( 'plans-wordpress-hosting' === intent ) {
					// Use visual split features for WordPress hosting intent
					if ( planConstantObj?.getVisualSplitBusinessFeatures ) {
						wpcomFeatures = getPlanFeaturesObject(
							allFeaturesList,
							planConstantObj.getVisualSplitBusinessFeatures().slice()
						);
					} else if ( planConstantObj?.getVisualSplitCommerceFeatures ) {
						wpcomFeatures = getPlanFeaturesObject(
							allFeaturesList,
							planConstantObj.getVisualSplitCommerceFeatures().slice()
						);
					} else {
						// Fallback to default features
						wpcomFeatures = getPlanFeaturesObject(
							allFeaturesList,
							planConstantObj.get2023PricingGridSignupWpcomFeatures?.().slice()
						);
					}
				} else {
					// Default case
					wpcomFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PricingGridSignupWpcomFeatures?.().slice()
					);
				}

				// For Jetpack features, use the dedicated differentiation override function.
				// Note: We check if the function exists, not if it returns a non-empty array, because an empty array
				// is a valid return value (meaning "show no Jetpack features").
				let jetpackFeatures;
				if (
					useDifferentiationFeatures &&
					planConstantObj.get2023PlanComparisonJetpackFeatureOverrideForExperiment
				) {
					jetpackFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PlanComparisonJetpackFeatureOverrideForExperiment().slice(),
						true
					);
				} else if ( planConstantObj.get2023PlanComparisonJetpackFeatureOverride?.().length ) {
					jetpackFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PlanComparisonJetpackFeatureOverride().slice()
					);
				} else {
					jetpackFeatures = getPlanFeaturesObject(
						allFeaturesList,
						planConstantObj.get2023PricingGridSignupJetpackFeatures?.().slice()
					);
				}

				const wpcomFeaturesTransformed: TransformedFeatureObject[] | null | undefined =
					annualPlansOnlyFeatures
						? wpcomFeatures?.map( ( feature ) => {
								const availableOnlyForAnnualPlans = annualPlansOnlyFeatures.includes(
									feature.getSlug()
								);

								return {
									...feature,
									availableOnlyForAnnualPlans,
									availableForCurrentPlan: ! isMonthlyPlan || ! availableOnlyForAnnualPlans,
								};
							} )
						: null;

				const jetpackFeaturesTransformed: TransformedFeatureObject[] | null | undefined =
					annualPlansOnlyFeatures
						? jetpackFeatures?.map( ( feature ) => {
								const availableOnlyForAnnualPlans = annualPlansOnlyFeatures.includes(
									feature.getSlug()
								);

								return {
									...feature,
									availableOnlyForAnnualPlans,
									availableForCurrentPlan: ! isMonthlyPlan || ! availableOnlyForAnnualPlans,
								};
							} )
						: null;

				const featuresAvailable = isWooExpressPlan( planSlug )
					? {
							wpcomFeatures: wpcomFeaturesTransformed ?? [],
							jetpackFeatures: [],
						}
					: {
							wpcomFeatures: wpcomFeaturesTransformed ?? [],
							jetpackFeatures: jetpackFeaturesTransformed ?? [],
						};

				const previousPlanFeatures = {
					wpcomFeatures: previousPlan !== null ? planFeatureMap[ previousPlan ].wpcomFeatures : [],
					jetpackFeatures:
						previousPlan !== null ? planFeatureMap[ previousPlan ].jetpackFeatures : [],
				};

				// Labels follow the list: the experiment copy describes features the experiment
				// override lists, so pairing it with a curated list mislabels the rows.
				const featureLabels = planConstantObj.getPlanComparisonFeatureLabels?.( {
					isExperimentVariant: useDifferentiationFeatures,
				} );
				const aiCreditsLabel = showAiCredits
					? getAiCreditsComparisonLabel( planSlug, translate )
					: undefined;

				planFeatureMap[ planSlug ] = {
					wpcomFeatures: [
						...featuresAvailable.wpcomFeatures,
						...previousPlanFeatures.wpcomFeatures,
					].filter( ( feature ) => {
						// Remove the custom domain feature if custom domain has been redeemed or for Woo Express plans with an introductory offer.
						if (
							( ( 'plans-woocommerce' === intent && gridPlan.pricing.introOffer ) ||
								hasRedeemedDomainCredit ) &&
							FEATURE_CUSTOM_DOMAIN === feature.getSlug()
						) {
							return false;
						}
						return true;
					} ),
					jetpackFeatures: [
						...featuresAvailable.jetpackFeatures,
						...previousPlanFeatures.jetpackFeatures,
					],
					storageFeature: planFeaturesForGridPlans[ planSlug ].storageFeature,
					comparisonGridFeatureLabels: aiCreditsLabel
						? {
								...featureLabels,
								[ FEATURE_GUIDED_WEBSITE_BUILDER ]: aiCreditsLabel,
								[ FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED ]: aiCreditsLabel,
							}
						: featureLabels,
				};

				previousPlan = planSlug;
			}

			return planFeatureMap;
		}, [
			gridPlans,
			allFeaturesList,
			planFeaturesForGridPlans,
			intent,
			hasRedeemedDomainCredit,
			showAiCredits,
			translate,
		] );
	};

export default useRestructuredPlanFeaturesForComparisonGrid;
