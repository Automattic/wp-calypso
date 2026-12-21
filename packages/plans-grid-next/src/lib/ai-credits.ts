import {
	FEATURE_CUSTOM_DOMAIN,
	FEATURE_GUIDED_WEBSITE_BUILDER,
	FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED,
	isBusinessPlan,
	isEcommercePlan,
	isPersonalPlan,
	isPremiumPlan,
} from '@automattic/calypso-products';
import { formatNumber } from '@automattic/number-formatters';
import type { FeatureObject } from '@automattic/calypso-products';
import type { useTranslate } from 'i18n-calypso';

type Translate = ReturnType< typeof useTranslate >;

/**
 * The AI credits rows take the place of the guided website builder: every plan that lists the
 * builder gets credits, and Personal lists the limited builder.
 */
export function isAiCreditsFeature( featureSlug?: string ): boolean {
	return (
		featureSlug === FEATURE_GUIDED_WEBSITE_BUILDER ||
		featureSlug === FEATURE_GUIDED_WEBSITE_BUILDER_LIMITED
	);
}

/**
 * Monthly WordPress Agent credits each plan includes (FORNO-662).
 */
export function getMonthlyAiCredits( planSlug: string ): number | undefined {
	if ( isPersonalPlan( planSlug ) ) {
		return 10000;
	}
	if ( isPremiumPlan( planSlug ) ) {
		return 30000;
	}
	if ( isBusinessPlan( planSlug ) || isEcommercePlan( planSlug ) ) {
		return 100000;
	}
	return undefined;
}

export function getAiCreditsDescription( translate: Translate ) {
	return translate(
		'AI credits power the WordPress Agent, to build, write, and update your site just by chatting in the editor.'
	);
}

/**
 * The features as the plan cards show them: "10,000 monthly AI credits to build your site", moved
 * up to follow the free domain when the plan lists one.
 */
export function withAiCreditsForPlanCard(
	features: FeatureObject[],
	planSlug: string,
	translate: Translate
): FeatureObject[] {
	const credits = getMonthlyAiCredits( planSlug );
	const aiCreditsFeature = features.find( ( feature ) => isAiCreditsFeature( feature.getSlug() ) );
	if ( ! credits || ! aiCreditsFeature ) {
		return features;
	}

	const otherFeatures = features.filter( ( feature ) => feature !== aiCreditsFeature );
	const domainIndex = otherFeatures.findIndex(
		( feature ) => feature.getSlug() === FEATURE_CUSTOM_DOMAIN
	);
	const insertAt = domainIndex === -1 ? features.indexOf( aiCreditsFeature ) : domainIndex + 1;
	otherFeatures.splice( insertAt, 0, {
		...aiCreditsFeature,
		getTitle: () =>
			translate( '%(credits)s monthly AI credits to build your site', {
				args: { credits: formatNumber( credits ) },
			} ),
		getDescription: () => getAiCreditsDescription( translate ),
	} );

	return otherFeatures;
}

/**
 * The comparison grid value for the plan: "10,000 monthly AI credits".
 */
export function getAiCreditsComparisonLabel( planSlug: string, translate: Translate ) {
	const credits = getMonthlyAiCredits( planSlug );
	if ( ! credits ) {
		return undefined;
	}

	return translate( '%(credits)s monthly AI credits', {
		args: { credits: formatNumber( credits ) },
	} );
}

/**
 * The feature with the AI credits tooltip. The comparison grid keeps the row's title and shows
 * each plan's credits in its cells.
 */
export function withAiCreditsDescription(
	feature: FeatureObject,
	translate: Translate
): FeatureObject {
	if ( ! isAiCreditsFeature( feature.getSlug() ) ) {
		return feature;
	}

	return {
		...feature,
		getDescription: () => getAiCreditsDescription( translate ),
	};
}
