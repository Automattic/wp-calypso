import { FEATURE_BLAZE_AD_CREDITS, FeatureList, FeatureObject } from '@automattic/calypso-products';
import { formatCurrency } from '@automattic/number-formatters';
import type { GridPlan } from '../types';

type FeatureMethodParams = { domainName?: string; isExperimentVariant?: boolean };

// TODO: Temporary until feature definitions are ported to calypso-products package
const getPlanFeaturesObject = (
	featuresList: FeatureList,
	planFeatures?: Array< string >,
	isExperimentVariant?: boolean
) => {
	if ( ! planFeatures ) {
		return [];
	}

	return planFeatures.map( ( featuresConst ) => {
		const feature = featuresList[ featuresConst ];
		if ( ! feature || ! isExperimentVariant ) {
			return feature;
		}
		// Wrap feature methods to pass isExperimentVariant parameter
		return {
			...feature,
			getTitle: ( params?: FeatureMethodParams ) =>
				feature.getTitle( { ...params, isExperimentVariant } ),
			...( feature.getDescription && {
				getDescription: ( params?: FeatureMethodParams ) =>
					feature.getDescription!( { ...params, isExperimentVariant } ),
			} ),
		};
	} );
};

export default getPlanFeaturesObject;

// A US account can still be looking at plans priced in a different currency.
export function withAdCreditCurrency(
	feature: FeatureObject,
	plans: Pick< GridPlan, 'pricing' >[]
): FeatureObject {
	if ( feature.getSlug() !== FEATURE_BLAZE_AD_CREDITS ) {
		return feature;
	}

	const otherCurrency = plans.some(
		( { pricing } ) => pricing?.currencyCode && pricing.currencyCode !== 'USD'
	);
	const identifyUSD = ( text: ReturnType< FeatureObject[ 'getTitle' ] > ) => {
		if ( typeof text !== 'string' || /\bUSD?\b/.test( text ) ) {
			return text;
		}
		return otherCurrency || formatCurrency( 1, 'USD' ).includes( 'US' )
			? text.replace( '$', 'US$' )
			: text;
	};

	return {
		...feature,
		getTitle: ( params ) => identifyUSD( feature.getTitle( params ) ),
		getDescription:
			feature.getDescription && ( ( params ) => identifyUSD( feature.getDescription!( params ) ) ),
	};
}
