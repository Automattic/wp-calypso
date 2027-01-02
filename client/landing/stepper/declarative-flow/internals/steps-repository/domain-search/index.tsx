import { isMonthly } from '@automattic/calypso-products';
import { HelpCenter } from '@automattic/data-stores';
import { DomainSuggestionBadge } from '@automattic/domain-search';
import {
	isAIBuilderFlow,
	isAIBuilderOnboardingFlow,
	isCopySiteFlow,
	isDomainFlow,
	isDomainAndPlanFlow,
	isHundredYearDomainFlow,
	isHundredYearPlanFlow,
	isNewHostedSiteCreationFlow,
	isNewsletterFlow,
	isOnboardingFlow,
	LAUNCH_SITE_FLOW,
	SITE_MIGRATION_FLOW,
	Step,
	StepContainer,
} from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { help } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { WPCOMDomainSearch } from 'calypso/components/domains/wpcom-domain-search';
import { FreeDomainForAYearPromo } from 'calypso/components/domains/wpcom-domain-search/free-domain-for-a-year-promo';
import { useQueryHandler } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import FormattedHeader from 'calypso/components/formatted-header';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { WOO_HOSTING_SOLUTIONS_REF } from 'calypso/landing/stepper/constants';
import { ONBOARD_STORE } from 'calypso/landing/stepper/stores';
import {
	isPreselectedFreePlan,
	shouldSkipPlansStep,
} from 'calypso/landing/stepper/utils/preselected-plan';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getSuggestionsVendor } from 'calypso/lib/domains/suggestions';
import { getSafeUrl } from 'calypso/lib/site-launch/destination';
import {
	domainAddNew,
	domainManagementList,
	domainManagementRoot,
	domainManagementTransferIn,
	domainManagementTransferToOtherSite,
	domainMapping,
} from 'calypso/my-sites/domains/paths';
import { siteHasPaidPlan } from 'calypso/signup/steps/site-picker/site-picker-submit';
import { getCurrentUserSiteCount, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { useQuery } from '../../../../hooks/use-query';
import { useSite } from '../../../../hooks/use-site';
import { useSiteIdParam } from '../../../../hooks/use-site-id-param';
import { useSiteSlugParam } from '../../../../hooks/use-site-slug-param';
import { useOnboardingStepCounter } from '../../../flows/onboarding/use-onboarding-step-counter';
import { shouldUseStepContainerV2 } from '../../../helpers/should-use-step-container-v2';
import { OnboardingProgress } from '../components/onboarding-progress';
import { useShowOnboardingProgress } from '../components/onboarding-progress/use-show-onboarding-progress';
import HundredYearPlanStepWrapper from '../hundred-year-plan-step-wrapper';
import CopySiteDataCenter from './copy-site-data-center';
import { getSkipSuggestionCopy } from './get-skip-suggestion-copy';
import { useNamePulseExperiment } from './name-pulse-experiment';
import { useDomainSearchResultsExperiment } from './results-experiment';
import type { Step as StepType } from '../../types';
import type { DomainAvailabilityStatus, FreeDomainSuggestion } from '@automattic/api-core';
import type { HelpCenterSelect, OnboardSelect } from '@automattic/data-stores';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

const HUNDRED_YEAR_DOMAIN_TLDS = [ 'com', 'net', 'org', 'blog' ];

const HELP_CENTER_STORE = HelpCenter.register();

import './style.scss';

// Only visits that preselected Free load the plans-grid dialog code.
const FreePlanPaidDomainWarning = lazy( () => import( './free-plan-paid-domain-warning' ) );

type UseMyDomain = {
	navigateToUseMyDomain: true;
	siteUrl?: string;
	domainItem?: MinimalRequestCartProduct;
	lastQuery?: string;
	signupDomainOrigin?: string;
};

type StepSubmission = {
	navigateToUseMyDomain?: never;
	siteUrl?: string;
	suggestion?: {
		domain_name: string;
		is_free: boolean;
	};
	domainItem?: MinimalRequestCartProduct;
	domainCart?: MinimalRequestCartProduct[];
	signupDomainOrigin?: string;
	/** A choice in the domain warning. Null keeps Free. */
	planCartItem?: MinimalRequestCartProduct | null;
};

const DomainSearchStep: StepType< {
	submits: UseMyDomain | StepSubmission;
	accepts: {
		headerText?: string;
		subHeaderText?: string;
		hideUseMyDomainLink?: boolean;
		hideFreeDomainPromo?: boolean;
		freeDomainPromoTitle?: string;
		freeDomainPromoSubtitle?: string;
		freeSubdomainTitle?: string;
		freeSubdomainButtonLabel?: string;
		allowedTlds?: string[];
		freeForFirstYearTlds?: string[];
	};
} > = function DomainSearchStep( {
	navigation,
	flow,
	headerText: headerTextOverride,
	subHeaderText: subHeaderTextOverride,
	hideUseMyDomainLink,
	hideFreeDomainPromo,
	freeDomainPromoTitle,
	freeDomainPromoSubtitle,
	freeSubdomainTitle,
	freeSubdomainButtonLabel,
	allowedTlds: allowedTldsProp,
	freeForFirstYearTlds: freeForFirstYearTldsProp,
} ) {
	const userSiteCount = useSelector( getCurrentUserSiteCount );
	const isLoggedIn = useSelector( isUserLoggedIn );
	const isMobileViewport = useViewportMatch( 'small', '<' );
	const site = useSite();
	const siteSlug = useSiteSlugParam();
	const siteId = useSiteIdParam();
	const queryParams = useQuery();
	const queryParamNew = queryParams.get( 'new' ) ?? '';
	const tldQuery = queryParams.get( 'tld' );
	const source = queryParams.get( 'source' );
	const backTo = queryParams.get( 'back_to' ) ?? '';
	const sourceSlug = queryParams.get( 'sourceSlug' );
	const dashboard = queryParams.get( 'dashboard' );
	const { __ } = useI18n();

	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const isHelpCenterShown = useSelect(
		( select ) => ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).isHelpCenterShown(),
		[]
	);
	const toggleHelpCenter = () => {
		if ( ! isHelpCenterShown ) {
			recordTracksEvent( 'calypso_onboarding_help_center_click', { flow, step: 'domains' } );
		}
		setShowHelpCenter( ! isHelpCenterShown );
	};
	const showHelpCenter = isOnboardingFlow( flow );

	const isCiab = dashboard === 'ciab';
	const isWooHostingSolutions = queryParams.get( 'ref' ) === WOO_HOSTING_SOLUTIONS_REF;
	const showProgress = useShowOnboardingProgress( isOnboardingFlow( flow ) );
	// WoW funnel: the site is always transferred to Atomic, so there is no free-subdomain
	// option to offer — show only a "Set up a domain later" skip control.
	const isWowFunnel = !! queryParams.get( 'wow_funnel' );
	const wowSkipCopy = isWowFunnel ? __( 'Set up a domain later' ) : undefined;
	const stepCounter = useOnboardingStepCounter( flow, 'domains' );
	const { isLoading: isLoadingResultsExperiment, variation: resultsVariation } =
		useDomainSearchResultsExperiment( flow );
	const isCustomDomainBannerCopyVariation = resultsVariation === 'custom_domain_banner_copy';
	const { isLoading: isLoadingNamePulseExperiment, variation: namePulseVariation } =
		useNamePulseExperiment( flow );
	const showNamePulseSearch = namePulseVariation !== 'control';

	const storedSiteTitle = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getSelectedSiteTitle(),
		[]
	);

	const planCartItem = useSelect(
		( select ) => ( select( ONBOARD_STORE ) as OnboardSelect ).getPlanCartItem(),
		[]
	);
	const shouldHidePlansStep = shouldSkipPlansStep( queryParams, planCartItem, flow );

	const siteName = site?.name?.trim() ?? '';
	// For CIAB sites, prefer the site title over the slug for domain suggestions
	// since the slug is often randomly generated.
	const siteTitle = isCiab ? siteName : '';
	// A site being launched may have a generated slug too, as every preview site does, so the
	// search starts from its title, which the Dashboard also sends as `new`. A default title is
	// skipped, and so is one with no Latin letters or digits, which the domain search rejects. A
	// title with a space can't be a domain name, so its dots are dropped, or the search would take
	// "Dr. Smith" for one.
	const getTitleQuery = ( title: string ) => {
		const name = title.trim();
		const query = /\s/.test( name ) ? name.replace( /\./g, '' ) : name;
		const isDefaultTitle = [
			'Site Title',
			'My Site',
			__( 'Site Title' ),
			__( 'My Site' ),
		].includes( name );
		return ! isDefaultTitle && /[a-z0-9]/i.test( query.normalize( 'NFD' ) ) ? query : undefined;
	};
	const isLaunchSite = flow === LAUNCH_SITE_FLOW;
	const initialQuery = isLaunchSite ? undefined : queryParamNew || siteTitle || storedSiteTitle;
	// The user's own search wins over the title when they come back to the step.
	const fallbackQuery = isLaunchSite
		? getTitleQuery( queryParamNew ) || getTitleQuery( siteName )
		: undefined;

	// eslint-disable-next-line no-nested-ternary
	const currentSiteUrl = site?.URL ? site.URL : siteSlug ? `https://${ siteSlug }` : undefined;
	// eslint-disable-next-line no-nested-ternary
	const currentSiteId = site?.ID ? site.ID : siteId ? parseInt( siteId, 10 ) : undefined;

	const { query, setQuery, clearQuery, resetQuery } = useQueryHandler( {
		initialQuery,
		fallbackQuery,
		currentSiteUrl,
		persistQuery: ! showNamePulseSearch,
	} );

	const config = useMemo( () => {
		const urlAllowedTlds = tldQuery?.split( ',' ) ?? [];

		// Precedence for allowedTlds:
		//   1. Hundred-year flows force their own TLD list (business rule).
		//   2. URL `?tld=` param wins when present (preserves deep-link behavior).
		//   3. Flow-level `allowedTlds` prop fills the gap.
		//   4. Empty array means "allow all TLDs".
		let resolvedAllowedTlds: string[];
		if ( isHundredYearPlanFlow( flow ) || isHundredYearDomainFlow( flow ) ) {
			resolvedAllowedTlds = HUNDRED_YEAR_DOMAIN_TLDS;
		} else if ( urlAllowedTlds.length > 0 ) {
			resolvedAllowedTlds = urlAllowedTlds;
		} else {
			resolvedAllowedTlds = allowedTldsProp ?? [];
		}

		return {
			vendor: getSuggestionsVendor( {
				isSignup:
					! isDomainAndPlanFlow( flow ) && ! isCopySiteFlow( flow ) && ! isDomainFlow( flow ),
				isDomainOnly: isDomainFlow( flow ),
				isCiab,
				isWooHostingSolutions,
				flowName: flow,
			} ),
			priceRules: {
				hidePrice: isHundredYearPlanFlow( flow ),
				oneTimePrice: isHundredYearDomainFlow( flow ),
				freeForFirstYearTlds: freeForFirstYearTldsProp,
			},
			skippable:
				! isHundredYearPlanFlow( flow ) &&
				! isHundredYearDomainFlow( flow ) &&
				! isDomainFlow( flow ) &&
				! isDomainAndPlanFlow( flow ),
			showSkipSuggestionForFqdn: ! userSiteCount,
			// Free-subdomain skip card copy, in order of precedence: per-flow
			// `freeSubdomainTitle` / `freeSubdomainButtonLabel` overrides, then the WoW
			// funnel default (no free-subdomain option to offer, see `isWowFunnel` above),
			// then the flow default resolved by `getSkipSuggestionCopy`.
			skipSuggestionCopy: getSkipSuggestionCopy( flow, __, {
				title: freeSubdomainTitle ?? wowSkipCopy,
				buttonText: freeSubdomainButtonLabel ?? wowSkipCopy,
			} ),
			// WoW funnel: hide the free *.wordpress.com subdomain card entirely and offer only
			// the skip control.
			hideFreeSubdomainSuggestion: isWowFunnel,
			skipSuggestionPlacement:
				resultsVariation === 'free_banner_top' ? ( 'top' as const ) : undefined,
			showSelectCta:
				resultsVariation === 'tone_down_purchase' || namePulseVariation === 'name_pulse_select',
			showContinueCtaInCart: true,
			includeDotBlogSubdomain:
				! isHundredYearPlanFlow( flow ) &&
				! isHundredYearDomainFlow( flow ) &&
				! isDomainFlow( flow ) &&
				! isDomainAndPlanFlow( flow ) &&
				flow !== LAUNCH_SITE_FLOW,
			allowedTlds: resolvedAllowedTlds,
			includeOwnedDomainInSuggestions: true,
			showNamePulseSearch,
			showNamePulseTypedExamples: showNamePulseSearch,
			hidePremiumSuggestions: showNamePulseSearch,
			getDomainManagementUrl: ( domainName: string ) => dashboardLink( `/domains/${ domainName }` ),
			allowsUsingOwnDomain:
				! isAIBuilderFlow( flow ) &&
				! isAIBuilderOnboardingFlow( flow ) &&
				! isNewHostedSiteCreationFlow( flow ) &&
				! isHundredYearPlanFlow( flow ) &&
				( isHundredYearDomainFlow( flow ) ? !! query : true ),
		};
	}, [
		__,
		flow,
		isCiab,
		isWooHostingSolutions,
		isWowFunnel,
		wowSkipCopy,
		resultsVariation,
		namePulseVariation,
		showNamePulseSearch,
		tldQuery,
		query,
		allowedTldsProp,
		freeForFirstYearTldsProp,
		freeSubdomainTitle,
		freeSubdomainButtonLabel,
		userSiteCount,
	] );

	const { submit } = navigation;

	// A preselected Free plan skips the plans grid, so its paid-domain warning shows here.
	const isFreePlanPreselected = isPreselectedFreePlan( queryParams, flow );
	const [ pendingDomainCart, setPendingDomainCart ] = useState<
		MinimalRequestCartProduct[] | null
	>( null );

	const submitDomainCart = useCallback(
		(
			domainCart: MinimalRequestCartProduct[],
			planCartItem?: MinimalRequestCartProduct | null
		) => {
			const domainItem = domainCart[ 0 ];

			submit( {
				siteUrl: domainItem.meta,
				domainItem,
				domainCart,
				suggestion: {
					domain_name: domainItem.meta!,
					is_free: false,
				},
				signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.CUSTOM,
				...( planCartItem ? { planCartItem } : {} ),
			} );
		},
		[ submit ]
	);

	const events = useMemo( () => {
		return {
			beforeAddDomainToCart: ( product: MinimalRequestCartProduct ) => {
				if ( isHundredYearDomainFlow( flow ) ) {
					return {
						...product,
						extra: {
							...product.extra,
							is_hundred_year_domain: true,
						},
						volume: 100,
					};
				}

				return product;
			},
			onQueryChange: setQuery,
			onQueryClear: showNamePulseSearch ? resetQuery : clearQuery,
			onMoveDomainToSiteClick( otherSiteDomain: string, domainName: string ) {
				if ( dashboard ) {
					window.location.assign( dashboardLink( `/domains/${ domainName }/transfer/other-site` ) );
					return;
				}
				window.location.assign(
					domainManagementTransferToOtherSite( otherSiteDomain, domainName )
				);
			},
			onMakePrimaryAddressClick: () => {
				if ( ! siteSlug ) {
					return;
				}

				if ( dashboard ) {
					window.location.assign( dashboardLink( `/domains/${ siteSlug }` ) );
					return;
				}

				window.location.assign( domainManagementList( siteSlug ) );
			},
			onRegisterDomainClick: ( otherSiteDomain: string, domainName: string ) => {
				window.location.assign( domainAddNew( otherSiteDomain, domainName ) );
			},
			onCheckTransferStatusClick: ( domainName: string ) => {
				if ( dashboard ) {
					window.location.assign( dashboardLink( `/domains/${ domainName }/transfer` ) );
					return;
				}
				window.location.assign(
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
				window.location.assign( domainMapping( siteSlug, domainName ) );
			},
			onExternalDomainClick: ( domainName?: string ) => {
				if ( domainName && isHundredYearDomainFlow( flow ) ) {
					return window.location.assign(
						`/setup/hundred-year-domain-transfer/domains?new=${ domainName }`
					);
				}

				submit( {
					navigateToUseMyDomain: true,
					lastQuery: domainName,
					signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN,
				} );
			},
			// Omitted (not `undefined`) outside onboarding: the WPCOM wrapper wraps every event
			// key in a function, which would render the migrate card and the notice skip link in
			// other flows.
			...( isOnboardingFlow( flow ) && {
				onMigrateSiteClick: () => {
					recordTracksEvent( 'calypso_domain_search_migrate_site_button_click', {
						section: 'signup',
						flow_name: flow,
					} );
					window.location.assign( `/setup/${ SITE_MIGRATION_FLOW }?ref=${ flow }` );
				},
				onContactSupportClick: () => {
					recordTracksEvent( 'calypso_onboarding_help_center_click', { flow, step: 'domains' } );
					setShowHelpCenter( true );
				},
				onSearchNoticeSkipClick: ( domainName: string, status: DomainAvailabilityStatus ) => {
					recordTracksEvent( 'calypso_domain_search_notice_skip_click', {
						section: 'signup',
						flow_name: flow,
						domain: domainName,
						availability_status: status,
					} );
				},
			} ),
			onContinue: ( domainCart: MinimalRequestCartProduct[] ) => {
				if ( isFreePlanPreselected ) {
					setPendingDomainCart( domainCart );
					return;
				}

				submitDomainCart( domainCart );
			},
			onSkip: ( suggestion?: FreeDomainSuggestion ) => {
				const signupDomainOrigin = suggestion
					? SIGNUP_DOMAIN_ORIGIN.FREE
					: SIGNUP_DOMAIN_ORIGIN.CHOOSE_LATER;

				submit( {
					siteUrl: suggestion?.domain_name.replace( '.wordpress.com', '' ),
					domainItem: undefined,
					domainCart: [],
					suggestion,
					signupDomainOrigin,
				} );
			},
		};
	}, [
		submit,
		submitDomainCart,
		isFreePlanPreselected,
		setQuery,
		clearQuery,
		resetQuery,
		showNamePulseSearch,
		flow,
		siteSlug,
		dashboard,
		setShowHelpCenter,
	] );

	const keepPendingDomain = useCallback(
		( planSlug: string ) => {
			if ( pendingDomainCart ) {
				submitDomainCart( pendingDomainCart, { product_slug: planSlug } );
			}
		},
		[ pendingDomainCart, submitDomainCart ]
	);

	const freePlanPaidDomainWarning = isFreePlanPreselected && (
		<Suspense fallback={ null }>
			<FreePlanPaidDomainWarning
				domainItem={ pendingDomainCart?.[ 0 ] }
				onClose={ () => setPendingDomainCart( null ) }
				onKeepDomain={ keepPendingDomain }
				onUseFreeSubdomain={ ( subdomain, isDomainRetained ) => {
					const domainCart = isDomainRetained ? ( pendingDomainCart ?? [] ) : [];
					submit( {
						siteUrl: subdomain.replace( '.wordpress.com', '' ),
						domainItem: domainCart[ 0 ],
						domainCart,
						planCartItem: null,
						suggestion: { domain_name: subdomain, is_free: true },
						signupDomainOrigin: SIGNUP_DOMAIN_ORIGIN.FREE,
					} );
				} }
			/>
		</Suspense>
	);

	// For /setup flows, we want to show the free domain for a year discount for all flows
	// except if we're in a site context or in the 100-year plan or domain flow
	const isFirstDomainFreeForFirstYear = useMemo( () => {
		if ( isDomainFlow( flow ) ) {
			if ( isCiab ) {
				return !! site && siteHasPaidPlan( site );
			}
			return ! site || ! siteHasPaidPlan( site );
		}

		// A plan chosen before this step never reaches the shopping cart, so the cart's own
		// monthly check cannot see it. Monthly plans do not carry the free first year.
		if ( planCartItem?.product_slug && isMonthly( planCartItem.product_slug ) ) {
			return false;
		}

		if ( site || sourceSlug || isHundredYearPlanFlow( flow ) || isHundredYearDomainFlow( flow ) ) {
			return false;
		}

		return true;
	}, [ flow, isCiab, site, sourceSlug, planCartItem ] );

	// Launching an existing site keeps the promo, as legacy signup did, without the per-domain
	// first-year-free pricing.
	const showFreeDomainPromo =
		! hideFreeDomainPromo && ( isFirstDomainFreeForFirstYear || flow === LAUNCH_SITE_FLOW );

	const slots = useMemo( () => {
		return {
			BeforeResults: () => {
				if ( ! showFreeDomainPromo ) {
					return null;
				}

				if ( isCustomDomainBannerCopyVariation ) {
					return (
						<FreeDomainForAYearPromo
							title={ __( 'Look professional for less' ) }
							subtitle={ createInterpolateElement(
								__(
									'When you purchase an annual plan, the first year of domain name registration is on us.<br />Discount automatically applied at checkout.'
								),
								{ br: <br /> }
							) }
							badge={
								<DomainSuggestionBadge variation="success">
									{ __( 'First year free' ) }
								</DomainSuggestionBadge>
							}
						/>
					);
				}

				return (
					<FreeDomainForAYearPromo
						isCiab={ isCiab }
						title={ freeDomainPromoTitle }
						subtitle={ freeDomainPromoSubtitle }
					/>
				);
			},
			BeforeFullCartItems: () => {
				if ( ! showFreeDomainPromo ) {
					return null;
				}

				// The textOnly variant has a single-paragraph layout (no title/subtitle pair),
				// so the promo title/subtitle props don't apply here.
				return <FreeDomainForAYearPromo textOnly isCiab={ isCiab } />;
			},
		};
	}, [
		showFreeDomainPromo,
		isCiab,
		freeDomainPromoTitle,
		freeDomainPromoSubtitle,
		isCustomDomainBannerCopyVariation,
		__,
	] );

	const headerText = useMemo( () => {
		if ( headerTextOverride ) {
			return headerTextOverride;
		}

		if ( isWooHostingSolutions ) {
			return __( 'Name your store' );
		}

		if ( isNewsletterFlow( flow ) ) {
			return __( 'Your domain. Your identity.' );
		}

		if ( isHundredYearPlanFlow( flow ) || isHundredYearDomainFlow( flow ) ) {
			return __( 'Find the perfect domain' );
		}

		if ( isCiab ) {
			return __( 'Make your store unforgettable' );
		}

		return __( 'Claim your space on the web' );
	}, [ flow, isCiab, isWooHostingSolutions, __, headerTextOverride ] );

	const subHeaderText = useMemo( () => {
		if ( subHeaderTextOverride ) {
			return subHeaderTextOverride;
		}

		if ( isWooHostingSolutions ) {
			return __( 'Find a .com, .shop, or .store that customers will remember.' );
		}

		if ( isNewsletterFlow( flow ) ) {
			return __( 'Make your newsletter stand out with a custom domain.' );
		}

		if ( isCopySiteFlow( flow ) ) {
			return __( 'Make your copied site unique with a custom domain all of its own.' );
		}
		if ( isHundredYearPlanFlow( flow ) || isHundredYearDomainFlow( flow ) ) {
			return __( 'Secure your 100-Year domain and start building your legacy.' );
		}

		if ( isCiab ) {
			return __( 'Choose a site address that puts your brand front and center.' );
		}

		return __( 'Make it yours with a .com, .blog, or one of 350+ domain options.' );
	}, [ flow, isCiab, isWooHostingSolutions, __, subHeaderTextOverride ] );

	// Holding the search until the experiments are assigned keeps users from seeing control
	// and then switching to their variation.
	const isLoadingExperiments = isLoadingResultsExperiment || isLoadingNamePulseExperiment;
	const domainSearchElement = isLoadingExperiments ? (
		<></>
	) : (
		<>
			{ freePlanPaidDomainWarning }
			<WPCOMDomainSearch
				className={
					shouldUseStepContainerV2( flow )
						? 'domain-search--step-container-v2'
						: 'domain-search--step-container'
				}
				currentSiteId={ currentSiteId }
				currentSiteUrl={ currentSiteUrl }
				flowName={ flow }
				config={ config }
				query={ query }
				isFirstDomainFreeForFirstYear={ isFirstDomainFreeForFirstYear }
				events={ events }
				flowAllowsMultipleDomainsInCart={
					isOnboardingFlow( flow ) ||
					( isDomainFlow( flow ) && ! isCiab ) ||
					isNewHostedSiteCreationFlow( flow ) ||
					isDomainAndPlanFlow( flow )
				}
				slots={ slots }
				analyticsSection="signup"
			/>
		</>
	);

	const [ sitesBackLabelText, defaultBackUrl ] =
		userSiteCount === 1
			? [ __( 'Back to My Home' ), '/home' ]
			: [ __( 'Back to sites' ), dashboardLink( '/sites' ) ];

	if ( isHundredYearDomainFlow( flow ) || isHundredYearPlanFlow( flow ) ) {
		return (
			<HundredYearPlanStepWrapper
				stepName="domains"
				flowName={ flow as string }
				stepContent={ <div className="domains__content">{ domainSearchElement }</div> }
				formattedHeader={
					<FormattedHeader
						id="domains-header"
						align="center"
						headerText={ headerText }
						subHeaderText={ subHeaderText }
					/>
				}
			/>
		);
	}

	if ( shouldUseStepContainerV2( flow ) ) {
		const getTopBarLeftElement = () => {
			if ( showProgress ) {
				return;
			}

			if ( isNewHostedSiteCreationFlow( flow ) ) {
				return;
			}

			// Launching ignores `source` and also follows a `back_to` on the site itself, such as the
			// wp-admin screen the launch started from.
			if ( flow === LAUNCH_SITE_FLOW ) {
				const launchBackTo = getSafeUrl( backTo, site?.URL );

				return (
					<Step.BackButton href={ launchBackTo ?? defaultBackUrl }>
						{ launchBackTo ? __( 'Back' ) : sitesBackLabelText }
					</Step.BackButton>
				);
			}

			const isSafeBackTo = !! getSafeUrl( backTo );

			let backDestination: string | typeof navigation.goBack;
			let backLabelText;

			if ( 'site' === source && site?.URL ) {
				backDestination = site.URL;
				backLabelText = __( 'Back to My Site' );
			} else if ( 'my-home' === source && siteSlug ) {
				backDestination = `/home/${ siteSlug }`;
				backLabelText = __( 'Back to My Home' );
			} else if ( 'general-settings' === source && siteSlug ) {
				backDestination = `/settings/general/${ siteSlug }`;
				backLabelText = __( 'Back to General Settings' );
			} else if ( isSafeBackTo ) {
				backDestination = backTo;
				backLabelText = __( 'Back' );
			} else if ( ! isOnboardingFlow( flow ) && navigation.goBack ) {
				backDestination = navigation.goBack;
				backLabelText = __( 'Back' );
			} else {
				if ( ! isLoggedIn || ! userSiteCount ) {
					return;
				}
				backDestination = defaultBackUrl;
				backLabelText = __( 'Back' );
			}

			return (
				<Step.BackButton
					href={ typeof backDestination === 'string' ? backDestination : undefined }
					onClick={ typeof backDestination === 'function' ? backDestination : undefined }
				>
					{ backLabelText }
				</Step.BackButton>
			);
		};

		const getTopBarRightElement = () => {
			// Surface the "Use a domain I own" CTA whenever:
			//   - the user has searched (query is non-empty), OR
			//   - we're on a mobile viewport (where the in-body
			//     empty-state card is hidden — see style.scss).
			// On desktop empty state, the link stays hidden and the
			// in-body card carries the same CTA.
			// `hideUseMyDomainLink` (flow-level) suppresses the CTA entirely.
			const showUseMyDomain =
				! hideUseMyDomainLink && ( !! query || isMobileViewport ) && config.allowsUsingOwnDomain;

			if ( ! stepCounter && ! showUseMyDomain && ! showHelpCenter ) {
				return;
			}

			return (
				<>
					{ stepCounter && (
						<Step.StepCounter current={ stepCounter.current } total={ stepCounter.total } />
					) }
					{ showUseMyDomain && (
						<Step.LinkButton
							onClick={ () => {
								// Mobile empty state replaced the in-body card,
								// which fired this Tracks event. Fire it here so
								// the mobile metric doesn't drop. Other top-bar
								// paths stay silent — they always have been.
								if ( isMobileViewport && ! query ) {
									recordTracksEvent( 'calypso_domain_search_results_use_my_domain_button_click', {
										section: 'signup',
										source: 'top-bar-mobile',
										flow_name: flow,
									} );
								}
								events.onExternalDomainClick( query );
							} }
						>
							{ __( 'Use a domain I own' ) }
						</Step.LinkButton>
					) }
					{ showHelpCenter && (
						<>
							{ showUseMyDomain && (
								<span className="domain-search--top-bar-divider" aria-hidden="true" />
							) }
							<Step.LinkButton icon={ help } iconSize={ 20 } onClick={ toggleHelpCenter }>
								{ isMobileViewport ? __( 'Help' ) : __( 'Need help?' ) }
							</Step.LinkButton>
						</>
					) }
				</>
			);
		};

		return (
			<Step.CenteredColumnLayout
				topBar={
					<Step.TopBar
						leftElement={ getTopBarLeftElement() }
						rightElement={ getTopBarRightElement() }
					/>
				}
				// Name Pulse caps its own width at the design's 1248px, wider than 10 columns (1116px).
				columnWidth={ showNamePulseSearch ? 12 : 10 }
				className="step-container-v2--domain-search"
				heading={
					// On mobile, once the user has searched the persistent fixed
					// search overlay (rendered by @automattic/domain-search) is the
					// page's primary affordance — the H1/subText are dropped so
					// high-quality results can fill the limited vertical space.
					// The empty/initial state keeps the heading on mobile.
					<>
						{ showProgress && (
							<OnboardingProgress
								currentStep="domains"
								shouldHidePlansStep={ shouldHidePlansStep }
							/>
						) }
						{ ! ( isMobileViewport && query ) && (
							<Step.Heading text={ headerText } subText={ subHeaderText } />
						) }
					</>
				}
			>
				{ domainSearchElement }
			</Step.CenteredColumnLayout>
		);
	}

	const getBackButton = () => {
		if ( isAIBuilderFlow( flow ) ) {
			return {
				backUrl: `${ site?.URL }/wp-admin/site-editor.php?canvas=edit&referrer=${ flow }&p=%2F&ai-step=edit`,
				backLabelText: __( 'Keep Editing' ),
			};
		}

		if ( isCopySiteFlow( flow ) ) {
			return {
				backUrl: defaultBackUrl,
				backLabelText: sitesBackLabelText,
			};
		}

		if ( isDomainAndPlanFlow( flow ) || isNewsletterFlow( flow ) ) {
			return {
				goBack: navigation.goBack,
			};
		}

		return {};
	};

	const getSkipButton = () => {
		const showUseMyDomain = ! hideUseMyDomainLink && !! query && config.allowsUsingOwnDomain;

		if ( ! showUseMyDomain ) {
			return;
		}

		return (
			<Button
				className="step-container__navigation-link forward"
				onClick={ () => events.onExternalDomainClick( query ) }
				variant="link"
			>
				<span>{ __( 'Use a domain I own' ) }</span>
			</Button>
		);
	};

	return (
		<StepContainer
			stepName="step-container--domain-search"
			isWideLayout
			flowName={ flow }
			formattedHeader={
				<FormattedHeader headerText={ headerText } subHeaderText={ subHeaderText } />
			}
			stepContent={
				<>
					{ isCopySiteFlow( flow ) && <CopySiteDataCenter /> }
					{ domainSearchElement }
				</>
			}
			recordTracksEvent={ recordTracksEvent }
			{ ...getBackButton() }
			customizedActionButtons={ getSkipButton() }
		/>
	);
};

export default DomainSearchStep;
