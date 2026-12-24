import { FreeDomainSuggestion, useMyDomainInputMode } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { isDomainForGravatarFlow, isFreeFlow, isWithThemeFlow } from '@automattic/onboarding';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { Button } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import { addQueryArgs, getQueryArg, isURL } from '@wordpress/url';
import { useMemo } from 'react';
import { WPCOMDomainSearch } from 'calypso/components/domains/wpcom-domain-search';
import { recordUseYourDomainButtonClick } from 'calypso/components/domains/wpcom-domain-search/analytics';
import { FreeDomainForAYearPromo } from 'calypso/components/domains/wpcom-domain-search/free-domain-for-a-year-promo';
import { useQueryHandler } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import {
	getSearchUiVersion,
	withSearchUiVersion,
} from 'calypso/components/domains/wpcom-domain-search/use-wpcom-domain-search-events';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { getSuggestionsVendor } from 'calypso/lib/domains/suggestions';
import { getSafeUrl } from 'calypso/lib/site-launch/destination';
import {
	domainMapping,
	domainAddNew,
	domainManagementList,
	domainManagementRoot,
	domainManagementTransferIn,
	domainManagementTransferToOtherSite,
} from 'calypso/my-sites/domains/paths';
import StepWrapper from 'calypso/signup/step-wrapper';
import { getNextStepName, getStepUrl } from 'calypso/signup/utils';
import { useDispatch, useSelector } from 'calypso/state';
import { getCurrentUserSiteCount, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import { useDomainSignupCheckout } from './use-domain-signup-checkout';
import { USE_MY_DOMAIN_SECTION_NAME, UseMyDomain } from './use-my-domain';
import type { StepProps } from './types';

import './style.scss';

const getThemeSlugWithRepo = ( themeSlug: string | undefined, isPurchasingTheme: boolean ) => {
	if ( ! themeSlug ) {
		return undefined;
	}

	const repo = isPurchasingTheme ? 'premium' : 'pub';

	return `${ repo }/${ themeSlug }`;
};

const DomainSearchUI = (
	props: StepProps & {
		locale: string;
		baseSubmitStepProps: Record< string, unknown >;
		baseSubmitProvidedDependencies: Record< string, unknown >;
	}
) => {
	const {
		flowName,
		stepName,
		submitSignupStep,
		goToNextStep,
		goToStep,
		locale,
		queryObject,
		baseSubmitStepProps,
		baseSubmitProvidedDependencies,
		previousStepName,
		goBack,
	} = props;

	const isDomainOnlyFlow = flowName === 'domain';
	const isOnboardingWithEmailFlow = flowName === 'onboarding-with-email';
	const showNamePulseSearch = isDomainOnlyFlow;

	const isLoggedIn = useSelector( isUserLoggedIn );
	const userSiteCount = useSelector( getCurrentUserSiteCount );
	const site = useSelector( getSelectedSite );
	const dispatch = useDispatch();

	const siteSlug = queryObject.siteSlug;
	const siteId = queryObject.siteId;
	const dashboard = queryObject.dashboard;
	const { __ } = useI18n();

	// eslint-disable-next-line no-nested-ternary
	const currentSiteUrl = site?.URL ? site.URL : siteSlug ? `https://${ siteSlug }` : undefined;
	const currentSiteUrlHostname =
		currentSiteUrl && isURL( currentSiteUrl ) ? new URL( currentSiteUrl ).hostname : undefined;
	// eslint-disable-next-line no-nested-ternary
	const currentSiteId = site?.ID ? site.ID : siteId ? parseInt( siteId, 10 ) : undefined;

	const { query, setQuery, clearQuery, resetQuery } = useQueryHandler( {
		initialQuery: queryObject.new,
		currentSiteUrl,
		persistQuery: ! showNamePulseSearch,
	} );

	// A search for an existing site, or from the dashboard, keeps its own checkout and way back.
	const isDomainSignup =
		isEnabled( 'checkout/single-page-signup-domains' ) &&
		isDomainOnlyFlow &&
		! siteSlug &&
		! siteId &&
		! dashboard;
	const openDomainSignupCheckout = useDomainSignupCheckout( {
		isEnabled: isDomainSignup,
		isLoggedIn,
		flowName,
		stepName,
		locale,
		query,
		coupon: queryObject.coupon,
		referrer: queryObject.ref,
	} );

	const events = useMemo( () => {
		return {
			onQueryChange: setQuery,
			onQueryClear: showNamePulseSearch ? resetQuery : clearQuery,
			beforeAddDomainToCart: ( product: MinimalRequestCartProduct ) => {
				if ( isDomainForGravatarFlow( flowName ) ) {
					return {
						...product,
						extra: {
							...product.extra,
							is_gravatar_domain: true,
						},
					};
				}

				return product;
			},
			onMoveDomainToSiteClick( otherSiteDomain: string, domainName: string ) {
				if ( dashboard ) {
					window.location.assign( dashboardLink( `/domains/${ domainName }/transfer/other-site` ) );
					return;
				}
				page( domainManagementTransferToOtherSite( otherSiteDomain, domainName ) );
			},
			onMakePrimaryAddressClick: () => {
				if ( ! siteSlug ) {
					return;
				}

				page( domainManagementList( siteSlug ) );
			},
			onRegisterDomainClick: ( otherSiteDomain: string, domainName: string ) => {
				page( domainAddNew( otherSiteDomain, domainName ) );
			},
			onCheckTransferStatusClick: ( domainName: string ) => {
				if ( dashboard ) {
					window.location.assign( dashboardLink( `/domains/${ domainName }/transfer` ) );
					return;
				}
				page(
					siteSlug ? domainManagementTransferIn( siteSlug, domainName ) : domainManagementRoot()
				);
			},
			onMapDomainClick: ( domainName: string ) => {
				if ( dashboard ) {
					window.location.assign(
						dashboardLink( `/domains/${ domainName }/domain-connection-setup` )
					);
					return;
				}
				page( domainMapping( siteSlug, domainName ) );
			},
			onExternalDomainClick( initialQuery?: string ) {
				if ( isDomainOnlyFlow ) {
					return page(
						addQueryArgs( '/setup/domain-transfer/intro', {
							new: initialQuery,
							search: 'yes',
							dashboard,
						} )
					);
				}

				page(
					getStepUrl( flowName, stepName, USE_MY_DOMAIN_SECTION_NAME, locale, {
						step: useMyDomainInputMode.domainInput,
						initialQuery: initialQuery,
						siteSlug,
					} )
				);
			},
			onContinue( domainCart: MinimalRequestCartProduct[] ) {
				if ( openDomainSignupCheckout( domainCart ) ) {
					return;
				}

				const domainItem = domainCart[ 0 ];

				submitSignupStep(
					{
						...baseSubmitStepProps,
						stepSectionName: '',
						domainItem,
						isPurchasingItem: true,
						siteUrl: currentSiteUrlHostname ?? domainItem.meta,
						domainCart,
					},
					{
						...baseSubmitProvidedDependencies,
						signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.CUSTOM,
						domainItem,
						siteUrl: currentSiteUrlHostname ?? domainItem.meta,
						domainCart,
					}
				);

				if ( isDomainForGravatarFlow( flowName ) ) {
					submitSignupStep(
						{
							stepName: 'site-or-domain',
							domainItem,
							designType: 'domain',
							siteSlug: domainItem.meta,
							siteUrl: domainItem.meta,
							isPurchasingItem: true,
						},
						{ designType: 'domain', domainItem, siteUrl: domainItem.meta }
					);
					submitSignupStep(
						{ stepName: 'site-picker', wasSkipped: true },
						{ themeSlugWithRepo: 'pub/twentysixteen' }
					);
				} else if ( isDomainOnlyFlow ) {
					// Skip the 'Choose how to use your domain' step for domain-only purchases.
					submitSignupStep(
						{
							stepName: 'site-or-domain',
							domainItem,
							designType: 'domain',
							siteSlug: domainItem.meta,
							siteUrl: domainItem.meta,
							isPurchasingItem: true,
							domainCart,
						},
						{ designType: 'domain', domainItem, siteUrl: domainItem.meta, domainCart }
					);
					submitSignupStep(
						{ stepName: 'site-picker', wasSkipped: true, domainCart },
						{ themeSlugWithRepo: 'pub/twentysixteen' }
					);
					submitSignupStep(
						{ stepName: 'plans-site-selected', wasSkipped: true },
						{ cartItems: null }
					);

					// For logged-out users the account step is still pending, so the flow isn't
					// "every step submitted" and the default goToNextStep() advances by array index
					// from 'domain-only' back onto the just-skipped 'site-or-domain' step. Advance
					// from the last auto-submitted step instead: logged-out users go to the account
					// step, logged-in users fall through to checkout.
					const nextStep = getNextStepName( flowName, 'plans-site-selected', isLoggedIn );
					if ( nextStep ) {
						goToStep( nextStep );
					} else {
						goToNextStep();
					}
					return;
				}

				goToNextStep();
			},
			onSkip( suggestion?: FreeDomainSuggestion ) {
				const siteUrl = suggestion?.domain_name ?? currentSiteUrlHostname;

				submitSignupStep(
					{
						...baseSubmitStepProps,
						stepSectionName: '',
						domainItem: undefined,
						isPurchasingItem: false,
						domainCart: [],
						siteUrl: siteUrl?.replace( '.wordpress.com', '' ),
					},
					{
						...baseSubmitProvidedDependencies,
						signupDomainOrigin: suggestion
							? SIGNUP_DOMAIN_ORIGIN.FREE
							: SIGNUP_DOMAIN_ORIGIN.CHOOSE_LATER,
						domainCart: [],
						siteUrl,
					}
				);

				goToNextStep();
			},
		};
	}, [
		flowName,
		stepName,
		siteSlug,
		setQuery,
		clearQuery,
		resetQuery,
		showNamePulseSearch,
		submitSignupStep,
		goToNextStep,
		goToStep,
		isLoggedIn,
		locale,
		isDomainOnlyFlow,
		baseSubmitStepProps,
		baseSubmitProvidedDependencies,
		dashboard,
		currentSiteUrlHostname,
		openDomainSignupCheckout,
	] );

	const allowedTldParam = queryObject.tld;

	const config = useMemo( () => {
		const allowedTlds = Array.isArray( allowedTldParam )
			? allowedTldParam
			: ( allowedTldParam?.split( ',' ) ?? [] );

		return {
			vendor: getSuggestionsVendor( {
				isSignup: true,
				isDomainOnly: isDomainOnlyFlow,
				flowName: flowName,
			} ),
			allowedTlds,
			skippable:
				! isDomainOnlyFlow && ! isDomainForGravatarFlow( flowName ) && ! isOnboardingWithEmailFlow,
			showSkipSuggestionForFqdn: ! userSiteCount,
			includeOwnedDomainInSuggestions: ! isDomainOnlyFlow,
			allowsUsingOwnDomain: ! isDomainForGravatarFlow( flowName ) && ! isOnboardingWithEmailFlow,
			showNamePulseSearch,
			hideViewCartButton: isDomainSignup && ! isLoggedIn,
		};
	}, [
		flowName,
		isDomainOnlyFlow,
		isDomainSignup,
		isLoggedIn,
		isOnboardingWithEmailFlow,
		allowedTldParam,
		showNamePulseSearch,
		userSiteCount,
	] );

	const slots = useMemo( () => {
		return {
			BeforeResults: () => {
				if (
					isDomainForGravatarFlow( flowName ) ||
					isFreeFlow( flowName ) ||
					isOnboardingWithEmailFlow
				) {
					return null;
				}

				return <FreeDomainForAYearPromo />;
			},
			BeforeFullCartItems: () => {
				if (
					isDomainOnlyFlow ||
					isDomainForGravatarFlow( flowName ) ||
					isFreeFlow( flowName ) ||
					isOnboardingWithEmailFlow
				) {
					return null;
				}

				return <FreeDomainForAYearPromo textOnly />;
			},
		};
	}, [ flowName, isOnboardingWithEmailFlow, isDomainOnlyFlow ] );

	const flowAllowsMultipleDomainsInCart = isDomainOnlyFlow;

	const headerText = useMemo( () => {
		if ( isOnboardingWithEmailFlow ) {
			return __( 'Choose a domain for your Professional Email' );
		}

		if ( isDomainForGravatarFlow( flowName ) ) {
			return __( 'Choose a domain' );
		}

		return __( 'Claim your space on the web' );
	}, [ flowName, isOnboardingWithEmailFlow, __ ] );

	const subHeaderText = useMemo( () => {
		if ( isDomainForGravatarFlow( flowName ) ) {
			return __( 'Enter some descriptive keywords to get started.' );
		}

		return __( 'Make it yours with a .com, .blog, or one of 350+ domain options.' );
	}, [ flowName, __ ] );

	const { hideBack, backUrl, backLabelText } = useMemo( () => {
		let backUrl;
		let backLabelText;

		const shouldHideBack = ! userSiteCount && previousStepName?.startsWith( 'user' ) && ! goBack;

		const hideBack = flowName === 'domain' || shouldHideBack;

		const [ sitesBackLabelText, defaultBackUrl ] =
			userSiteCount && userSiteCount === 1
				? [ __( 'Back to My Home' ), '/home' ]
				: [ __( 'Back to sites' ), dashboardLink( '/sites' ) ];

		if ( isDomainForGravatarFlow( flowName ) ) {
			backUrl = null;
			backLabelText = null;
		} else if ( 'with-plugin' === flowName ) {
			backUrl = '/plugins';
			backLabelText = __( 'Back to plugins' );
		} else if ( isWithThemeFlow( flowName ) ) {
			backUrl = '/themes';
			backLabelText = __( 'Back to themes' );
		} else {
			backUrl = defaultBackUrl;
			backLabelText = sitesBackLabelText;

			const backTo = getQueryArg( window.location.href, 'back_to' )?.toString();
			const safeBackTo = getSafeUrl( backTo );

			if ( safeBackTo ) {
				backUrl = safeBackTo;
				backLabelText = __( 'Back' );
			}
		}

		return {
			hideBack,
			backUrl,
			backLabelText,
		};
	}, [ flowName, previousStepName, goBack, userSiteCount, __ ] );

	const getUseDomainIOwnLink = () => {
		if ( ! query || ! config.allowsUsingOwnDomain ) {
			return null;
		}

		return (
			<Button
				className="step-wrapper__navigation-link forward"
				onClick={ () => {
					if ( isDomainOnlyFlow ) {
						dispatch(
							withSearchUiVersion(
								recordUseYourDomainButtonClick( 'domain-first', 'header', flowName ),
								getSearchUiVersion( showNamePulseSearch )
							)
						);
					}
					events.onExternalDomainClick( query );
				} }
				variant="link"
			>
				<span>{ __( 'Use a domain I already own' ) }</span>
			</Button>
		);
	};

	// For /start flows, we want to show the free domain for a year discount for all flows
	// except if we're in a site context, in the free flow or in the domain-only flow
	const isFirstDomainFreeForFirstYear = useMemo( () => {
		if (
			siteSlug ||
			siteId ||
			isFreeFlow( flowName ) ||
			isDomainOnlyFlow ||
			isDomainForGravatarFlow( flowName )
		) {
			return false;
		}
		return true;
	}, [ flowName, siteSlug, siteId, isDomainOnlyFlow ] );

	return (
		<StepWrapper
			{ ...props }
			className="step-wrapper--domain-search"
			isSticky={ false }
			hideSkip
			customizedActionButtons={ getUseDomainIOwnLink() }
			headerText={ headerText }
			subHeaderText={ subHeaderText }
			hideBack={ hideBack }
			backUrl={ backUrl }
			backLabelText={ backLabelText }
			isWideLayout={ ! config.showNamePulseSearch }
			isFullLayout={ config.showNamePulseSearch }
			stepContent={
				<WPCOMDomainSearch
					className="domain-search--step-wrapper"
					flowName={ flowName }
					query={ query }
					currentSiteUrl={ currentSiteUrl }
					currentSiteId={ currentSiteId }
					events={ events }
					config={ config }
					flowAllowsMultipleDomainsInCart={ flowAllowsMultipleDomainsInCart }
					slots={ slots }
					isFirstDomainFreeForFirstYear={ isFirstDomainFreeForFirstYear }
					analyticsSection={ isDomainOnlyFlow ? 'domain-first' : 'signup' }
				/>
			}
		/>
	);
};

function DomainSearchStep( props: StepProps & { locale: string } ) {
	const {
		stepName,
		locale: externalLocale,
		submitSignupStep,
		goToNextStep,
		stepSectionName,
		queryObject,
	} = props;

	const isLoggedIn = useSelector( isUserLoggedIn );
	const locale = ! isLoggedIn ? externalLocale : '';
	const themeSlug = queryObject.theme;

	const baseSubmitStepProps = useMemo( () => {
		const themeStyleVariation = queryObject.style_variation;

		const isPurchasingTheme = !! queryObject.premium;
		const themeSlugWithRepo = getThemeSlugWithRepo( themeSlug, isPurchasingTheme );

		return {
			stepName,
			themeSlug,
			themeSlugWithRepo,
			themeStyleVariation,
		};
	}, [ stepName, themeSlug, queryObject ] );

	const baseSubmitProvidedDependencies = useMemo( () => {
		if ( themeSlug ) {
			return {
				useThemeHeadstart: true,
			};
		}

		return {};
	}, [ themeSlug ] );

	if ( stepSectionName === USE_MY_DOMAIN_SECTION_NAME ) {
		const handleUseMyDomainSubmit = ( domainItem: MinimalRequestCartProduct ) => {
			submitSignupStep(
				{
					...baseSubmitStepProps,
					stepSectionName,
					domainItem,
					isPurchasingItem: true,
					siteUrl: domainItem.meta,
					domainCart: [],
				},
				{
					...baseSubmitProvidedDependencies,
					signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN,
					domainItem,
					siteUrl: domainItem.meta,
					domainCart: [],
				}
			);

			goToNextStep();
		};

		const handleSkip = () => {
			submitSignupStep(
				{
					...baseSubmitStepProps,
					stepSectionName,
					suggestion: undefined,
					isPurchasingItem: false,
					domainCart: [],
					siteUrl: '',
				},
				{
					...baseSubmitProvidedDependencies,
					signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.CHOOSE_LATER,
					suggestion: undefined,
					domainCart: [],
					siteUrl: '',
				}
			);

			goToNextStep();
		};

		return (
			<UseMyDomain
				{ ...props }
				locale={ ! isLoggedIn ? locale : '' }
				onSubmit={ handleUseMyDomainSubmit }
				onSkip={ handleSkip }
			/>
		);
	}

	return (
		<DomainSearchUI
			{ ...props }
			locale={ locale }
			baseSubmitStepProps={ baseSubmitStepProps }
			baseSubmitProvidedDependencies={ baseSubmitProvidedDependencies }
		/>
	);
}

export default DomainSearchStep;
