import { DomainSuggestion } from '@automattic/api-core';
import { PLAN_BUSINESS } from '@automattic/calypso-products';
import { browserLocation } from '@automattic/calypso-url';
import { COPY_SITE_FLOW } from '@automattic/onboarding';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { addQueryArgs, getQueryArgs } from '@wordpress/url';
import { useMatch } from 'react-router';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { getCopySiteDataCenter } from 'calypso/landing/stepper/utils/copy-site-data-center';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import wpcom from 'calypso/lib/wp';
import {
	clearSignupDestinationCookie,
	setSignupCompleteSlug,
	persistSignupDestination,
	setSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import { useSiteQuery } from '../../../hooks/use-site';
import { useSiteCopy } from '../../../hooks/use-site-copy';
import { getUseMyDomainModeDestination } from '../../helpers/get-use-my-domain-mode-destination';
import { STEPS } from '../../internals/steps';
import { ProcessingResult } from '../../internals/steps-repository/processing-step/constants';
import {
	AssertConditionState,
	type AssertConditionResult,
	type Flow,
	type ProvidedDependencies,
	type StepperStep,
} from '../../internals/types';
import { hasCopySitePlan } from './has-copy-site-plan';
import type { OnboardActions } from '@automattic/data-stores';

function useIsValidSite( enabled: boolean ) {
	const urlQueryParams = useQuery();
	const sourceSlug = urlQueryParams.get( 'sourceSlug' );
	const sourceQuery = useSiteQuery( sourceSlug ?? undefined, {
		enabled: enabled && !! sourceSlug,
	} );
	const sourceSite = sourceQuery.data ?? undefined;

	const { shouldShowSiteCopyItem, isFetching: isFetchingSiteCopy } = useSiteCopy( sourceSite, {
		enabled,
	} );
	return {
		isValidSite: shouldShowSiteCopyItem,
		hasFetchedSiteDetails: !! sourceSite?.ID && ! isFetchingSiteCopy,
		isFetchingError: sourceQuery.isError,
	};
}

const COPY_SITE_STEPS = [
	STEPS.DOMAIN_SEARCH,
	STEPS.USE_MY_DOMAIN,
	STEPS.SITE_CREATION_STEP,
	STEPS.PROCESSING,
	STEPS.AUTOMATED_COPY_SITE,
	STEPS.PROCESSING_COPY_SITE_FLOW,
	STEPS.ERROR,
	{ ...STEPS.PROCESSING, slug: 'resuming' as StepperStep[ 'slug' ] } as StepperStep,
];

const copySite: Flow = {
	name: COPY_SITE_FLOW,
	__experimentalUseBuiltinAuth: true,
	get title() {
		return '';
	},
	isSignupFlow: false,

	useSteps() {
		return COPY_SITE_STEPS;
	},

	useStepNavigation( _currentStepSlug, navigate ) {
		const flowName = this.name;
		const urlQueryParams = useQuery();
		const sourceSiteSlug = urlQueryParams.get( 'sourceSlug' ) ?? '';
		const isPostCheckoutStep = [ 'automated-copy', 'processing-copy', 'error' ].includes(
			_currentStepSlug
		);
		const { data: sourceSite } = useSiteQuery( sourceSiteSlug, {
			enabled: ! isPostCheckoutStep && !! sourceSiteSlug,
		} );
		const { prepareCopyCart } = useSiteCopy( sourceSite ?? undefined, {
			enabled: _currentStepSlug === 'domains' || _currentStepSlug === 'use-my-domain',
		} );
		const plan = urlQueryParams.get( 'plan' ) || sourceSite?.plan?.product_slug || PLAN_BUSINESS;
		const { setSiteSetupError } = useDispatch( SITE_STORE );
		const {
			setHideFreePlan,
			setSignupDomainOrigin,
			setDomainCartItem,
			setSiteUrl,
			setDomain,
			setDomainCartItems,
		} = useDispatch( ONBOARD_STORE ) as OnboardActions;

		const submit = async ( providedDependencies: ProvidedDependencies = {} ) => {
			switch ( _currentStepSlug ) {
				case 'domains': {
					if ( providedDependencies.navigateToUseMyDomain ) {
						const currentQueryArgs = getQueryArgs( window.location.href );

						const useMyDomainURL = addQueryArgs( 'use-my-domain', {
							...currentQueryArgs,
							initialQuery: providedDependencies.lastQuery,
						} );

						return navigate( useMyDomainURL );
					}

					if ( ! prepareCopyCart( plan ) ) {
						return navigate( 'error' );
					}
					setSiteUrl( providedDependencies.siteUrl as string );
					setDomain( providedDependencies.suggestion as DomainSuggestion );
					setDomainCartItem( providedDependencies.domainItem as MinimalRequestCartProduct );
					setDomainCartItems( providedDependencies.domainCart as MinimalRequestCartProduct[] );
					setSignupDomainOrigin( providedDependencies.signupDomainOrigin as string );

					return navigate( 'create-site', {
						sourceSlug: sourceSiteSlug,
						dataCenter: getCopySiteDataCenter( urlQueryParams ),
					} );
				}

				case 'use-my-domain': {
					const modeDestination = getUseMyDomainModeDestination( providedDependencies );
					if ( modeDestination ) {
						return navigate(
							modeDestination.destination as typeof _currentStepSlug,
							undefined,
							modeDestination.replace
						);
					}

					if ( ! prepareCopyCart( plan ) ) {
						return navigate( 'error' );
					}
					if ( providedDependencies && 'domainCartItem' in providedDependencies ) {
						setHideFreePlan( true );
						setSignupDomainOrigin( SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN );
						setDomainCartItem( providedDependencies.domainCartItem as MinimalRequestCartProduct );
					}

					return navigate( 'create-site', {
						sourceSlug: sourceSiteSlug,
						dataCenter: getCopySiteDataCenter( urlQueryParams ),
					} );
				}

				case 'create-site': {
					return navigate( 'processing' );
				}

				case 'resuming' as StepperStep[ 'slug' ]:
				case 'processing': {
					const siteSlug = providedDependencies?.siteSlug || urlQueryParams.get( 'siteSlug' );
					if (
						typeof siteSlug !== 'string' ||
						! siteSlug ||
						providedDependencies.processingResult === ProcessingResult.FAILURE
					) {
						return navigate( 'error' );
					}
					const cart = await wpcom.req
						.get( {
							path: `/me/shopping-cart/${ encodeURIComponent( siteSlug ) }`,
							apiVersion: '1.1',
						} )
						.catch( () => undefined );
					if ( ! hasCopySitePlan( cart, plan ) ) {
						setSiteSetupError( '', __( 'We couldn’t prepare your cart. Please try again.' ) );
						return navigate( 'error' );
					}
					const destination = addQueryArgs( `/setup/${ this.name }/automated-copy`, {
						sourceSlug: sourceSiteSlug,
						siteSlug: siteSlug,
					} );
					persistSignupDestination( destination );
					setSignupCompleteSlug( siteSlug );
					setSignupCompleteFlowName( flowName );
					const returnUrl = encodeURIComponent( destination );
					return browserLocation.assign(
						`/checkout/${ encodeURIComponent( siteSlug ) }?redirect_to=${ returnUrl }&signup=1`
					);
				}

				case 'automated-copy': {
					return navigate( 'processing-copy' );
				}

				case 'processing-copy': {
					if ( providedDependencies.processingResult === ProcessingResult.NO_ACTION ) {
						return navigate( 'automated-copy' );
					}
					if ( providedDependencies.processingResult === ProcessingResult.FAILURE ) {
						return navigate( 'error' );
					}
					clearSignupDestinationCookie();
					return browserLocation.assign(
						dashboardLink( `/sites/${ providedDependencies?.siteSlug }` )
					);
				}
			}
			return providedDependencies;
		};

		const goToStep = ( step: string ) => {
			navigate( step );
		};

		const exitFlow = ( location = '/sites' ) => {
			browserLocation.assign( location );
		};

		return { goToStep, submit, exitFlow };
	},

	useAssertConditions() {
		let result: AssertConditionResult = { state: AssertConditionState.SUCCESS };

		const urlQueryParams = useQuery();
		const sourceSlug = urlQueryParams.get( 'sourceSlug' );
		const step = useMatch( '/:flow/:step?/:lang?' )?.params.step;
		const isPostCheckoutStep = [ 'automated-copy', 'processing-copy', 'error' ].includes(
			step ?? ''
		);
		const { isValidSite, hasFetchedSiteDetails, isFetchingError } =
			useIsValidSite( ! isPostCheckoutStep );
		if ( isPostCheckoutStep ) {
			return result;
		}

		if ( ! sourceSlug || isFetchingError || ( ! isValidSite && hasFetchedSiteDetails ) ) {
			browserLocation.assign( '/sites' );
			result = {
				state: AssertConditionState.FAILURE,
				message: isFetchingError
					? 'Copy Site flow couldn´t fetch source site details.'
					: 'Copy Site flow requires a valid source site.',
			};
		} else if ( ! hasFetchedSiteDetails ) {
			result = {
				state: AssertConditionState.CHECKING,
			};
		}

		return result;
	},
};

export default copySite;
