import { DomainSuggestion } from '@automattic/api-core';
import { Onboard, OnboardActions } from '@automattic/data-stores';
import { updateLaunchpadSettings } from '@automattic/launchpad';
import { NEWSLETTER_FLOW } from '@automattic/onboarding';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { resolveSelect, useDispatch } from '@wordpress/data';
import { addQueryArgs, getQueryArgs } from '@wordpress/url';
import { useEffect } from 'react';
import { skipLaunchpad } from 'calypso/landing/stepper/utils/skip-launchpad';
import { getLaunchpadDestination } from 'calypso/lib/ai-launchpad';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { triggerGuidesForStep } from 'calypso/lib/guides/trigger-guides-for-step';
import { getLaunchDashboardUrl } from 'calypso/lib/site-launch/dashboard-url';
import {
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
	getSignupCompleteSlug,
	setSignupCompleteSlug,
	persistSignupDestination,
	setSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import { useSiteIdParam } from '../../../hooks/use-site-id-param';
import { useSiteSlug } from '../../../hooks/use-site-slug';
import { ONBOARD_STORE, SITE_STORE } from '../../../stores';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import { STEPS } from '../../internals/steps';
import {
	ProcessingResult,
	getProcessingErrorReason,
} from '../../internals/steps-repository/processing-step/constants';
import { ProvidedDependencies } from '../../internals/types';
import type { Flow } from '../../internals/types';

const newsletter: Flow = {
	name: NEWSLETTER_FLOW,
	__experimentalUseBuiltinAuth: true,
	isSignupFlow: true,
	useSteps() {
		return stepsWithRequiredLogin( [
			STEPS.NEWSLETTER_SETUP,
			STEPS.NEWSLETTER_GOALS,
			STEPS.DOMAIN_SEARCH,
			STEPS.USE_MY_DOMAIN,
			STEPS.PLANS,
			STEPS.PROCESSING,
			STEPS.SUBSCRIBERS,
			STEPS.SITE_CREATION_STEP,
			STEPS.LAUNCHPAD,
			STEPS.ERROR,
		] );
	},
	useTracksEventProps() {
		return {
			isLoading: false,
			eventsProperties: {},
		};
	},
	useSideEffect() {
		const { setHidePlansFeatureComparison, setIntent } = useDispatch( ONBOARD_STORE );
		useEffect( () => {
			setHidePlansFeatureComparison( true );
			clearSignupDestinationCookie();
			setIntent( Onboard.SiteIntent.Newsletter );
		}, [] );
	},
	useStepNavigation( _currentStep, navigate ) {
		const flowName = this.name;
		const siteId = useSiteIdParam();
		const siteSlug = useSiteSlug();

		const {
			setSiteUrl,
			setDomain,
			setDomainCartItem,
			setDomainCartItems,
			setSignupDomainOrigin,
			setHideFreePlan,
		} = useDispatch( ONBOARD_STORE ) as OnboardActions;

		const completeSubscribersTask = async () => {
			if ( siteSlug ) {
				await updateLaunchpadSettings( siteSlug, {
					checklist_statuses: { subscribers_added: true },
				} );
			}
		};

		triggerGuidesForStep( flowName, _currentStep );

		async function submit( providedDependencies: ProvidedDependencies = {} ) {
			switch ( _currentStep ) {
				case 'newsletterSetup':
					return navigate( 'newsletterGoals' );

				case 'newsletterGoals':
					return navigate( 'domains' );

				case 'domains': {
					if ( providedDependencies.navigateToUseMyDomain ) {
						const currentQueryArgs = getQueryArgs( window.location.href );

						const useMyDomainURL = addQueryArgs( 'use-my-domain', {
							...currentQueryArgs,
							initialQuery: providedDependencies.lastQuery,
						} );

						return navigate( useMyDomainURL );
					}

					const suggestion = providedDependencies.suggestion as DomainSuggestion;

					setSiteUrl( providedDependencies.siteUrl as string );
					setDomain( suggestion );
					setDomainCartItem( providedDependencies.domainItem as MinimalRequestCartProduct );
					setDomainCartItems( providedDependencies.domainCart as MinimalRequestCartProduct[] );
					setSignupDomainOrigin( providedDependencies.signupDomainOrigin as string );
					setHideFreePlan( ! suggestion.is_free );

					return navigate( 'plans' );
				}

				case 'use-my-domain': {
					if (
						providedDependencies &&
						'mode' in providedDependencies &&
						providedDependencies.mode &&
						providedDependencies.domain
					) {
						const destination = addQueryArgs( 'use-my-domain', {
							...getQueryArgs( window.location.href ),
							step: providedDependencies.mode,
							initialQuery: providedDependencies.domain,
						} );
						return navigate(
							destination as typeof _currentStep,
							undefined,
							Boolean( providedDependencies.replace )
						);
					}

					if ( providedDependencies && 'domainCartItem' in providedDependencies ) {
						setHideFreePlan( true );
						setSignupDomainOrigin( SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN );
						setDomainCartItem( providedDependencies.domainCartItem as MinimalRequestCartProduct );
					}

					return navigate( 'plans' );
				}

				case 'plans':
					return navigate( 'create-site' );

				case 'create-site':
					return navigate( 'processing' );

				case 'processing': {
					const processingResult = providedDependencies.processingResult as
						ProcessingResult | undefined;
					const isSuccess = processingResult === ProcessingResult.SUCCESS;
					// With nothing to process (Back from checkout, or a reload), the site is the one in the URL,
					// or the one this flow sent to checkout.
					const knownSite =
						processingResult === ProcessingResult.NO_ACTION
							? ( siteSlug ??
								siteId ??
								( getSignupCompleteFlowName() === flowName ? getSignupCompleteSlug() : undefined ) )
							: undefined;
					const newSite = (
						isSuccess ? ( providedDependencies.siteSlug ?? providedDependencies.siteId ) : knownSite
					) as string | number | undefined;

					// The legacy launchpad's launch task has already sent the user to checkout.
					if ( isSuccess && providedDependencies.goToCheckout && ! newSite ) {
						return;
					}

					if ( ! newSite ) {
						return navigate( 'error', {
							errorReason: getProcessingErrorReason( processingResult ),
						} );
					}

					if ( providedDependencies?.goToHome && providedDependencies?.siteSlug ) {
						return window.location.replace(
							getLaunchDashboardUrl( { siteSlug: providedDependencies.siteSlug as string } )
						);
					}

					// AI Launchpad and no-guidance sites land in wp-admin instead of My Home.
					const site = await resolveSelect( SITE_STORE ).getSite( newSite );
					const adminUrl =
						site?.options?.admin_url ??
						( typeof newSite === 'string' ? `https://${ newSite }/wp-admin/` : undefined );
					const destination =
						( adminUrl && getLaunchpadDestination( site?.options, adminUrl ) ) ||
						`/home/${ newSite }`;

					if ( providedDependencies?.goToCheckout && providedDependencies?.siteSlug ) {
						persistSignupDestination( destination );
						setSignupCompleteSlug( providedDependencies?.siteSlug );
						setSignupCompleteFlowName( flowName );

						return window.location.assign(
							`/checkout/${ encodeURIComponent(
								providedDependencies?.siteSlug as string
							) }?redirect_to=${ encodeURIComponent( destination ) }&signup=1`
						);
					}

					return window.location.assign( destination );
				}

				case 'subscribers':
					await completeSubscribersTask();
					return navigate( 'launchpad' );
			}
		}

		const getGoNext = () => {
			if ( _currentStep === 'use-my-domain' ) {
				return;
			}

			return () => {
				switch ( _currentStep ) {
					case 'launchpad':
						skipLaunchpad( {
							siteId,
							siteSlug,
						} );
						return;

					default:
						return navigate( 'newsletterSetup' );
				}
			};
		};

		const goToStep = ( step: string ) => {
			navigate( step );
		};

		return { goNext: getGoNext(), goToStep, submit };
	},
};

export default newsletter;
