import { hasTailoredFeatureList } from '@automattic/plans-grid-next';
import { useExperiment } from 'calypso/lib/explat';
import { useSelector } from 'calypso/state';
import getRawSite from 'calypso/state/selectors/get-raw-site';
import getSiteOption from 'calypso/state/sites/selectors/get-site-option';
import type { PlansIntent } from '@automattic/plans-grid-next';
import type { IAppState } from 'calypso/state/types';

const WOO_BUNDLE_EXPERIMENT_NAME = 'calypso_pricing_differentiation_woo_202701';
// wpcom tags the treatment group's sites at purchase with the same eligibility rule and launch
// date (DOTCOM-19270), so change the date there too.
const WOO_BUNDLE_EXPERIMENT_LAUNCH_DATE = '2027-01-06T00:00:00Z';

const WOO_BUNDLE_EXPERIMENT_VARIANTS = [ 'control', 'woo_on_business', 'ai_credits' ] as const;

type WooBundleExperimentVariant = ( typeof WOO_BUNDLE_EXPERIMENT_VARIANTS )[ number ];

type WooBundleExperimentResult = {
	isLoading: boolean;
	variant: WooBundleExperimentVariant;
	/**
	 * When true, promote the Woo extensions bundled with the Business plan: in its tagline, its
	 * payments and bookings feature lines, and the comparison grid.
	 */
	showWooBundle: boolean;
	/**
	 * When true, the user is eligible for the experiment (including control).
	 */
	isExperimentEligible: boolean;
};

interface UseWooBundleExperimentParams {
	flowName?: string | null;
	intent?: PlansIntent | null;
	isInSignup: boolean;
	siteId?: number | null;
}

function isWooBundleExperimentVariant(
	variationName?: string | null
): variationName is WooBundleExperimentVariant {
	return WOO_BUNDLE_EXPERIMENT_VARIANTS.includes( variationName as WooBundleExperimentVariant );
}

function useWooBundleExperiment( {
	flowName,
	intent,
	isInSignup,
	siteId,
}: UseWooBundleExperimentParams ): WooBundleExperimentResult {
	const hasSite = useSelector( ( state: IAppState ) => !! getRawSite( state, siteId ) );
	const siteCreationFlow = useSelector( ( state: IAppState ) =>
		getSiteOption( state, siteId, 'site_creation_flow' )
	);
	const siteCreatedAt = useSelector( ( state: IAppState ) =>
		getSiteOption( state, siteId, 'created_at' )
	);
	// Eligibility depends on the site's options, so report loading until the site arrives
	// rather than briefly reporting control.
	const isSiteLoading = !! siteId && ! hasSite;
	// The intent is resolved in an effect, and useExperiment enrols on its first eligible render,
	// so wait for it. Otherwise users on a tailored intent get enrolled before they are excluded.
	const isIntentLoading = ! intent;

	const wasCreatedWithOnboardingFlow = siteCreationFlow === 'onboarding';
	const wasCreatedAfterExperimentLaunch =
		typeof siteCreatedAt === 'string' &&
		Date.parse( siteCreatedAt ) > Date.parse( WOO_BUNDLE_EXPERIMENT_LAUNCH_DATE );

	const isEligibleSignupFlow = isInSignup && flowName === 'onboarding';
	const isEligible =
		! isIntentLoading &&
		// Tailored intents replace the plan mix and feature lists that the variants change.
		! hasTailoredFeatureList( intent ) &&
		( ( isEligibleSignupFlow && ! siteId ) ||
			( wasCreatedWithOnboardingFlow && wasCreatedAfterExperimentLaunch ) );

	const [ isExperimentLoading, assignment ] = useExperiment( WOO_BUNDLE_EXPERIMENT_NAME, {
		isEligible,
	} );
	const isLoading = isSiteLoading || isIntentLoading || isExperimentLoading;

	const rawVariationName = assignment?.variationName;

	const variant: WooBundleExperimentVariant = isWooBundleExperimentVariant( rawVariationName )
		? rawVariationName
		: 'control';

	return {
		isLoading,
		variant,
		showWooBundle: variant === 'woo_on_business',
		isExperimentEligible: isEligible,
	};
}

export default useWooBundleExperiment;
export { WOO_BUNDLE_EXPERIMENT_LAUNCH_DATE };
export type { WooBundleExperimentResult, WooBundleExperimentVariant };
