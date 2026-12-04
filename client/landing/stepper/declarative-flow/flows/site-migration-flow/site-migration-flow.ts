import { configureWordPressMigration } from '@automattic/api-core';
import { getUrlParts, isAllowedRedirectUrl } from '@automattic/calypso-url';
import { Onboard, type SiteDetails } from '@automattic/data-stores';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { SITE_MIGRATION_FLOW, STATIC_SITE_IMPORT_FLOW } from '@automattic/onboarding';
import { canInstallPlugins, type SiteExcerptData } from '@automattic/sites';
import { useQueryClient } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useRef } from 'react';
import { matchPath, useNavigate } from 'react-router';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useFlowState } from 'calypso/landing/stepper/declarative-flow/internals/state-manager/store';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import {
	isPlatformImportable,
	getFullImporterUrl,
} from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/import/helper';
import {
	getProcessingErrorReason,
	type ProcessingResult,
} from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/processing-step/constants';
import { type CopySiteEligibility } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-migration-check';
import { type SiteMigrationCheckoutReturnSubmits } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-migration-checkout-return';
import { type SiteMigrationIdentifyAction } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-migration-identify';
import { AssertConditionState } from 'calypso/landing/stepper/declarative-flow/internals/types';
import { goToImporter } from 'calypso/landing/stepper/declarative-flow/migration/helpers';
import { useIsSiteAdmin } from 'calypso/landing/stepper/hooks/use-is-site-admin';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useRecordSignupComplete } from 'calypso/landing/stepper/hooks/use-record-signup-complete';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteCopy } from 'calypso/landing/stepper/hooks/use-site-copy';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { goToCheckout, goToUnifiedCheckout } from 'calypso/landing/stepper/utils/checkout';
import { getSiteAddresses, isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { triggerGuidesForStep } from 'calypso/lib/guides/trigger-guides-for-step';
import { ImporterPlatform } from 'calypso/lib/importer/types';
import { addQueryArgs } from 'calypso/lib/url';
import { useSelector } from 'calypso/state';
import {
	getCurrentUserJetpackVisibleSiteCount,
	getCurrentUserSiteCount,
	getCurrentUserVisibleSiteCount,
	isUserLoggedIn,
} from 'calypso/state/current-user/selectors';
import { withLocale } from '../../helpers/with-locale';
import { canUseStaticSiteImport } from '../static-site-import-flow/helpers';
import * as paths from './paths';
import type { FlowStateManifest } from '../../internals/state-manager/stepper-state-manifest';
import type {
	AssertConditionResult,
	FlowV2,
	NavigateV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

const BASE_STEPS = [
	STEPS.SITE_MIGRATION_IDENTIFY,
	STEPS.IMPORT_LIST,
	STEPS.SITE_MIGRATION_CHECK,
	STEPS.ERROR,
	STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS,
	STEPS.SITE_MIGRATION_CREDENTIALS,
	STEPS.SITE_MIGRATION_ALREADY_WPCOM,
	STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT,
	STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION,
	STEPS.SITE_MIGRATION_SUPPORT_INSTRUCTIONS,
	STEPS.UNIFIED_PLANS,
	STEPS.PICK_SITE,
	STEPS.SITE_CREATION_STEP,
	STEPS.PROCESSING,
	STEPS.SITE_MIGRATION_CHECKOUT_RETURN,
];

function initialize() {
	const { pathname, search, hash } = window.location;
	// Landing pages (e.g. /move) analyze the URL themselves and deep link WordPress sources to the
	// site picker; send them through the site checks and plans instead. The router hasn't mounted
	// yet, so rewriting the URL in place avoids a second page load. Remove once landing pages link
	// to identify directly (see README).
	const query = new URLSearchParams( search );
	if (
		matchPath( '/setup/:flow/sitePicker/:lang?', pathname ) &&
		query.get( 'start' ) === 'true' &&
		query.get( 'platform' ) === 'wordpress' &&
		query.get( 'from' ) &&
		! query.get( 'sessionId' )
	) {
		window.history.replaceState(
			null,
			'',
			pathname.replace( /\/sitePicker(?=\/|$)/, `/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }` ) +
				search +
				hash
		);
	}
	// The migration key instructions step was removed; start leftover links over at identify.
	if ( matchPath( '/setup/:flow/site-migration-instructions/:lang?', pathname ) ) {
		window.history.replaceState(
			null,
			'',
			pathname.replace(
				/\/site-migration-instructions(?=\/|$)/,
				`/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`
			) +
				search +
				hash
		);
	}
	// The old "how do you want to migrate" and upgrade steps were removed. Leftover links check
	// their source from the start of the flow, keeping the destination they carried.
	const removedStep = pathname.match(
		/^\/setup\/[^/]+\/(site-migration-how-to-migrate|site-migration-upgrade-plan|site-migration-import-or-migrate)(?=\/|$)/
	)?.[ 1 ];
	if ( removedStep ) {
		query.delete( 'how' );
		if ( query.get( 'action' ) === 'migrate' ) {
			query.delete( 'action' );
		}
		if ( query.get( 'from' ) ) {
			query.set( 'start', 'true' );
		}
		window.history.replaceState(
			null,
			'',
			pathname.replace( `/${ removedStep }`, `/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }` ) +
				`?${ query }` +
				hash
		);
	}

	// Without a destination of their own, people can check their site and pick a plan before
	// signing in: unified checkout creates the account along with the site.
	const publicSlugs: string[] = [ STEPS.SITE_MIGRATION_IDENTIFY.slug ];
	if ( ! query.get( 'siteId' ) && ! query.get( 'siteSlug' ) ) {
		publicSlugs.push( STEPS.SITE_MIGRATION_CHECK.slug, STEPS.UNIFIED_PLANS.slug );
	}
	return [
		...BASE_STEPS.filter( ( step ) => publicSlugs.includes( step.slug ) ),
		...stepsWithRequiredLogin(
			BASE_STEPS.filter( ( step ) => ! publicSlugs.includes( step.slug ) )
		),
	];
}

const hasSite = ( siteId: number, siteSlug: string ) => {
	return siteId && siteId !== 0 && siteSlug && siteSlug !== '';
};

const canUseAsMigrationDestination = ( site?: SiteDetails | null ) =>
	!! site?.ID &&
	site.capabilities?.manage_options === true &&
	( site.jetpack === false ||
		site.is_wpcom_atomic === true ||
		site.options?.is_wpcom_atomic === true ) &&
	! site.is_wpcom_staging_site &&
	! site.is_deleted;

// The authorization URL is fully query-controlled. Only allow navigating to an
// http(s) URL on the source site the user is migrating from — this rejects
// `javascript:`, `data:`, scheme-relative, and off-source destinations.
const isAuthorizationUrlAllowed = ( authorizationUrl?: string, from?: string | null ) => {
	if ( ! authorizationUrl || ! from ) {
		return false;
	}

	let sourceHostname;
	try {
		sourceHostname = new URL( from ).hostname;
	} catch {
		return false;
	}

	return isAllowedRedirectUrl( authorizationUrl, [ sourceHostname ] );
};

/**
 * Reads what the flow knows about the source site from its query params.
 */
export function readFlowContext( query: URLSearchParams ) {
	const from = query.get( 'from' );
	const platform = ( query.get( 'platform' ) || 'unknown' ) as ImporterPlatform;
	const action = query.get( 'action' );
	const { hostname, protocol } = getUrlParts( from || '' );
	const isWPSource = platform === 'wordpress' && !! from;
	const isWPcomSource = isWPSource && query.get( 'isWpcom' ) === 'true';
	// Importing content with another platform's importer, rather than migrating the whole site.
	const isManualImport =
		action === 'import' || ( ! from && platform !== 'unknown' && platform !== 'wordpress' );

	return {
		from,
		platform,
		action,
		host: query.get( 'host' ) || undefined,
		sourceHostname: protocol === 'http:' || protocol === 'https:' ? hostname : '',
		isWPSource,
		isWPcomSource,
		isManualImport,
		isSelfHostedMigration: isWPSource && ! isWPcomSource && ! isManualImport,
	};
}

const siteMigration: FlowV2< typeof initialize > = {
	name: SITE_MIGRATION_FLOW,
	get isSignupFlow() {
		const searchParams = new URLSearchParams( window.location.search );
		const hasDestinationSite = [
			searchParams.has( 'siteSlug' ),
			searchParams.has( 'siteId' ),
		].some( Boolean );
		return ! hasDestinationSite;
	},
	__experimentalUseSessions: true,
	__experimentalUseBuiltinAuth: true,
	initialize,
	useSideEffect() {
		const { setIntent, resetOnboardStore } = useDispatch( ONBOARD_STORE );
		useEffect( () => {
			resetOnboardStore();
			setIntent( Onboard.SiteIntent.SiteMigration );
		}, [ resetOnboardStore, setIntent ] );
		const { set, get } = useFlowState< typeof initialize >();
		const urlQueryParams = useQuery();
		const ref = urlQueryParams.get( 'ref' );

		if ( ref && ! get( 'flow' )?.entryPoint ) {
			set( 'flow', { entryPoint: ref } );
		}
	},
	useAssertConditions(): AssertConditionResult {
		const { isAdmin } = useIsSiteAdmin();

		useEffect( () => {
			if ( isAdmin === false ) {
				window.location.assign( '/start' );
			}
		}, [ isAdmin ] );

		return { state: AssertConditionState.SUCCESS };
	},

	useStepsProps() {
		const { __ } = useI18n();
		const { siteId, siteSlug, site } = useSiteData();
		const { isError: hasSiteError, refetch: refetchSite } = useSiteQuery();
		// The picker lists WordPress.com and Atomic sites, not self-hosted Jetpack ones.
		const pickableSiteCount = useSelector( ( state ) => {
			const visibleSiteCount = getCurrentUserVisibleSiteCount( state );
			return visibleSiteCount === null
				? null
				: visibleSiteCount - ( getCurrentUserJetpackVisibleSiteCount( state ) ?? 0 );
		} );
		const isLoggedIn = useSelector( isUserLoggedIn );
		const query = useQuery();
		const flowContext = readFlowContext( query );
		const checkSourceEligibility = flowContext.isWPcomSource && !! flowContext.sourceHostname;
		const flowState = useFlowState< typeof initialize >();
		const handoff = flowState.get( 'migrationHandoff' );
		const { data: sourceSite, isLoading: isLoadingSource } = useSiteQuery(
			flowContext.sourceHostname,
			{ enabled: checkSourceEligibility }
		);
		const { shouldShowSiteCopyItem, isFetching: isFetchingSiteCopy } = useSiteCopy(
			sourceSite ?? undefined,
			{ enabled: checkSourceEligibility }
		);
		let copySiteEligibility: CopySiteEligibility = 'ineligible';
		if ( checkSourceEligibility && ( isLoadingSource || isFetchingSiteCopy ) ) {
			copySiteEligibility = 'loading';
		} else if ( shouldShowSiteCopyItem ) {
			copySiteEligibility = 'eligible';
		}
		const hasDestination = !! ( siteId || siteSlug );
		const destinationSiteUrls = getSiteAddresses( siteSlug, site );
		return {
			importList: {
				allowAutomaticDetection: true,
			},
			'site-migration-identify': {
				destinationSiteUrls,
				// A landing page hands over an address the user already submitted, so check it once on arrival.
				checkOnArrival:
					query.get( 'start' ) === 'true' && ! flowState.get( 'migrationArrivalChecked' ),
			},
			sitePicker: {
				skipConfirmation: flowContext.isSelfHostedMigration,
			},
			error: {
				showRetry:
					handoff?.from === flowContext.from &&
					handoff?.siteId === Number( query.get( 'siteId' ) ) &&
					handoff?.siteSlug === query.get( 'siteSlug' ) &&
					flowContext.isSelfHostedMigration,
			},
			'site-migration-check': {
				isWPcomSource: flowContext.isWPcomSource,
				copySiteEligibility,
				canUseAsDestination: ! isLoadingSource && canUseAsMigrationDestination( sourceSite ),
				destinationSiteSlug: hasDestination ? siteSlug : undefined,
				destinationSiteUrl: hasDestination ? site?.URL : undefined,
				destinationSiteUrls,
				needsUpgrade: hasDestination && !! site?.plan && ! canInstallPlugins( site ),
				isLoadingDestination: hasDestination && ! site?.plan && ! hasSiteError,
				destinationFailed: hasDestination && hasSiteError,
				onRetryDestination: refetchSite,
				// With nothing to pick, the picker can only make a new site, which is already the default.
				// Signed out, there's nothing to pick yet either: checkout creates the account.
				canPickDestination:
					hasDestination ||
					( isLoggedIn && ( pickableSiteCount === null || pickableSiteCount > 0 ) ),
			},
			plans: {
				headerText: __( 'Ready to migrate' ),
				subHeaderText: hasDestination
					? __( 'Choose a plan to upgrade your site and continue the migration.' )
					: __( 'Choose a plan for your new site. Every paid plan includes the migration.' ),
				isInSignup: ! hasDestination,
				defaultInterval: 'yearly',
			},
		};
	},
	useStepNavigation( currentStep, navigate: NavigateV2< typeof BASE_STEPS > ) {
		const { __ } = useI18n();
		const navigateHistory = useNavigate();
		const { clearSiteSetupError, setSiteSetupError } = useDispatch( SITE_STORE );
		const handoffStarted = useRef( false );
		const handoffVersion = useRef( 0 );

		const flowName = this.name;
		const { siteId, siteSlug, site } = useSiteData();
		const variantSlug = this.variantSlug;
		const flowPath = variantSlug ?? flowName;
		const siteCount = useSelector( ( state ) => getCurrentUserSiteCount( state ) );
		const isLoggedIn = useSelector( isUserLoggedIn );
		const locale = useLocale();
		const urlQueryParams = useQuery();
		const flowContext = readFlowContext( urlQueryParams );
		const copySourceSlug =
			currentStep === STEPS.SITE_MIGRATION_CHECK.slug && flowContext.isWPcomSource
				? flowContext.sourceHostname
				: undefined;
		const { data: copySourceSite } = useSiteQuery( copySourceSlug, {
			enabled: !! copySourceSlug,
		} );
		const { startSiteCopy } = useSiteCopy( copySourceSite ?? undefined, {
			enabled: !! copySourceSlug,
		} );
		const { get, sessionId, queryKey } = useFlowState< typeof initialize >();
		const queryClient = useQueryClient();
		const userHasOtherWPComSites = siteCount && siteCount > 1;
		const shouldPickDestination = ! isLoggedIn || userHasOtherWPComSites;
		const entryPoint = get( 'flow' )?.entryPoint;
		const siteCanInstallPlugins = canInstallPlugins( site );
		const handoff = get( 'migrationHandoff' );
		const savedHandoff =
			flowContext.isSelfHostedMigration &&
			handoff?.from === flowContext.from &&
			( ! urlQueryParams.has( 'siteId' ) ||
				urlQueryParams.get( 'siteId' ) === String( handoff.siteId ) ) &&
			( ! urlQueryParams.has( 'siteSlug' ) ||
				urlQueryParams.get( 'siteSlug' ) === handoff.siteSlug )
				? handoff
				: undefined;
		const recoveryPlansPath = savedHandoff
			? paths.plansPath( {
					from: savedHandoff.from,
					siteId: savedHandoff.siteId,
					siteSlug: savedHandoff.siteSlug,
				} )
			: undefined;
		const migrationPageUrl = ( destinationSlug: string ) =>
			addQueryArgs(
				{
					ref: entryPoint || urlQueryParams.get( 'ref' ) || SITE_MIGRATION_FLOW,
					source: urlQueryParams.get( 'source' ),
					sessionId,
					flags: urlQueryParams.get( 'flags' ),
				},
				dashboardLink( `/sites/${ destinationSlug }/migration-overview` )
			);
		const configureAndContinue = async (
			destinationId: number,
			destinationSlug: string,
			from: string,
			shouldGoToCheckout = false,
			plan?: string
		) => {
			if ( handoffStarted.current ) {
				return;
			}
			handoffStarted.current = true;
			// Preserve the created-site record written after this navigation handler rendered.
			queryClient.setQueryData< Partial< FlowStateManifest > >( queryKey, ( state ) => ( {
				...state,
				migrationHandoff: {
					siteId: destinationId,
					siteSlug: destinationSlug,
					from,
					shouldGoToCheckout,
					plan,
				},
			} ) );
			const version = handoffVersion.current;
			clearSiteSetupError();
			try {
				await configureWordPressMigration( destinationId, { source_url: from } );
				if ( version !== handoffVersion.current ) {
					return;
				}
				const destination = migrationPageUrl( destinationSlug );
				if ( shouldGoToCheckout ) {
					return goToCheckout( {
						flowName: flowPath,
						stepName: STEPS.UNIFIED_PLANS.slug,
						siteSlug: destinationSlug,
						destination,
						plan,
						cancelDestination: addQueryArgs(
							{
								...Object.fromEntries( urlQueryParams ),
								siteId: destinationId,
								siteSlug: destinationSlug,
							},
							`/setup/${ flowPath }/${ STEPS.UNIFIED_PLANS.slug }`
						),
					} );
				}
				// Checkout's return page only passes through, so Back from MSD shouldn't land on it.
				if ( currentStep === STEPS.SITE_MIGRATION_CHECKOUT_RETURN.slug ) {
					return window.location.replace( destination );
				}
				window.location.assign( destination );
			} catch {
				if ( version === handoffVersion.current ) {
					handoffStarted.current = false;
					setSiteSetupError(
						'migration_configuration_failed',
						__(
							'We couldn’t prepare your site for migration. Please try again or contact support.'
						)
					);
					navigate(
						paths.errorPath( { siteId: destinationId, siteSlug: destinationSlug } ),
						undefined,
						true
					);
				}
			}
		};
		const showWordpressDestination = (
			destinationId: number,
			destinationSlug: string,
			from: string
		) => {
			if ( currentStep !== STEPS.SITE_MIGRATION_CHECK.slug ) {
				// The picker is a detour from the site checks, so it doesn't stay in history.
				return navigate(
					paths.siteCheckPath( {
						from,
						siteId: destinationId,
						siteSlug: destinationSlug,
						isWpcom: false,
					} ),
					undefined,
					currentStep === STEPS.PICK_SITE.slug
				);
			}
			if ( ! site?.plan || isSiteAddress( from, getSiteAddresses( destinationSlug, site ) ) ) {
				return;
			}
			if ( ! siteCanInstallPlugins ) {
				return navigate( paths.plansPath( { from } ) );
			}
			return configureAndContinue( destinationId, destinationSlug, from );
		};
		const queryString = urlQueryParams.toString();
		useEffect(
			() => () => {
				handoffVersion.current++;
				handoffStarted.current = false;
			},
			[ currentStep, queryString ]
		);

		useEffect( () => {
			if (
				recoveryPlansPath &&
				! handoffStarted.current &&
				! urlQueryParams.has( 'siteId' ) &&
				! urlQueryParams.has( 'siteSlug' ) &&
				( currentStep === STEPS.UNIFIED_PLANS.slug ||
					currentStep === STEPS.SITE_CREATION_STEP.slug )
			) {
				navigate( recoveryPlansPath, undefined, true );
			}
		}, [ currentStep, recoveryPlansPath, navigate, urlQueryParams ] );

		const exitFlow = ( to: string, replace = false ) => {
			if ( replace ) {
				return window.location.replace(
					addQueryArgs( { sessionId, ref: SITE_MIGRATION_FLOW }, to )
				);
			}
			return window.location.assign( addQueryArgs( { sessionId, ref: SITE_MIGRATION_FLOW }, to ) );
		};

		const recordSignupComplete = useRecordSignupComplete( flowName );
		const replace = (
			to: Parameters< typeof navigate >[ 0 ],
			state?: Parameters< typeof navigate >[ 1 ]
		) => navigate( to, state, true );

		// Call triggerGuidesForStep for the current step
		useEffect( () => {
			triggerGuidesForStep( flowName, currentStep, siteId );
		}, [ flowName, currentStep, siteId ] );

		// The identify step prefers the saved address over `from`, so forget it when `from` is reset.
		const clearSavedSourceAddress = () =>
			queryClient.setQueryData< Partial< FlowStateManifest > >( queryKey, ( state ) => ( {
				...state,
				migrationSourceUrl: undefined,
			} ) );

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;
			switch ( slug ) {
				case STEPS.SITE_MIGRATION_IDENTIFY.slug:
				case STEPS.SITE_MIGRATION_CHECK.slug: {
					const { from, platform, action, host, isWpcom, staticSiteImportable } =
						providedDependencies as {
							from: string;
							platform: ImporterPlatform;
							action:
								| SiteMigrationIdentifyAction
								| 'back'
								| 'select-existing-site'
								| 'copy-site'
								| 'transfer-domain'
								| 'get-access'
								| 'use-as-destination';
							host?: string;
							isWpcom?: boolean;
							staticSiteImportable?: boolean;
						};
					if ( slug === STEPS.SITE_MIGRATION_IDENTIFY.slug && ! get( 'migrationArrivalChecked' ) ) {
						queryClient.setQueryData< Partial< FlowStateManifest > >( queryKey, ( state ) => ( {
							...state,
							migrationArrivalChecked: true,
						} ) );
					}
					const { hostname, protocol } = getUrlParts( from || '' );
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						flowContext.isWPcomSource &&
						platform === 'wordpress' &&
						hostname &&
						( protocol === 'http:' || protocol === 'https:' )
					) {
						if ( action === 'use-as-destination' ) {
							if ( ! copySourceSite || ! canUseAsMigrationDestination( copySourceSite ) ) {
								return;
							}
							clearSavedSourceAddress();
							return navigate(
								paths.identifyPath( {
									siteId: copySourceSite.ID,
									siteSlug: copySourceSite.slug || hostname,
									from: '',
									platform: 'unknown',
									manualPlatform: '',
									host: '',
									isWpcom: '',
									action: '',
									start: '',
								} )
							);
						}
						if ( action === 'copy-site' ) {
							startSiteCopy();
							return exitFlow( addQueryArgs( { sourceSlug: hostname }, '/setup/copy-site' ) );
						}
						if ( action === 'transfer-domain' ) {
							return exitFlow( addQueryArgs( { new: hostname }, '/setup/domain-transfer/intro' ) );
						}
						if ( action === 'get-access' ) {
							return window.location.assign(
								localizeUrl( 'https://wordpress.com/support/account-recovery/' )
							);
						}
					}
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						action === 'back' &&
						isSiteAddress( flowContext.from || '', getSiteAddresses( siteSlug, site ) )
					) {
						clearSavedSourceAddress();
						return replace( paths.identifyPath( { from: '', host: '' } ) );
					}
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						( action === 'back' ||
							! from ||
							platform !== 'wordpress' ||
							isWpcom ||
							flowContext.isWPcomSource )
					) {
						return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}
					const hasDestinationSite = hasSite( siteId, siteSlug );
					if ( action === 'skip_platform_identification' ) {
						if ( from || urlQueryParams.get( 'manualPlatform' ) === 'wordpress' ) {
							replace( paths.identifyPath( { from: from || '' } ) );
						}
						return navigate(
							paths.importListPath( {
								from: from || '',
								platform: 'unknown',
								manualPlatform: '',
								host: '',
								isWpcom: '',
								action: from ? 'import' : '',
							} )
						);
					}

					// Track hosting provider detection
					const recordHostingDetected = () =>
						recordTracksEvent( 'calypso_site_migration_hosting_detected', {
							hosting_provider: host || 'unknown',
							is_english_locale: locale === 'en',
						} );

					if (
						slug === STEPS.SITE_MIGRATION_IDENTIFY.slug &&
						action === 'continue' &&
						platform === 'wordpress' &&
						from
					) {
						recordHostingDetected();
						return navigate(
							paths.siteCheckPath( { from, platform, host: host ?? '', isWpcom: !! isWpcom } )
						);
					}
					if ( slug === STEPS.SITE_MIGRATION_CHECK.slug ) {
						if ( action === 'select-existing-site' ) {
							return navigate( paths.sitePickerPath( { from, siteId: '', siteSlug: '' } ) );
						}
						if ( hasDestinationSite ) {
							return showWordpressDestination( siteId, siteSlug, from );
						}
						return navigate( paths.plansPath( { from } ) );
					}
					recordHostingDetected();

					if ( staticSiteImportable && canUseStaticSiteImport( platform, from ) ) {
						return exitFlow(
							addQueryArgs(
								{
									from,
									platform,
									siteId: hasDestinationSite ? siteId : undefined,
									siteSlug: hasDestinationSite ? siteSlug : undefined,
								},
								withLocale(
									`/setup/${ STATIC_SITE_IMPORT_FLOW }/${ STEPS.UNIFIED_PLANS.slug }`,
									locale
								)
							)
						);
					}

					if ( hasDestinationSite ) {
						if ( platform !== 'wordpress' ) {
							if ( isPlatformImportable( platform ) && from ) {
								return exitFlow( getFullImporterUrl( platform, siteSlug, from ) );
							}

							return exitFlow(
								paths.siteSetupImportListPath( {
									siteId,
									siteSlug,
									from: from || flowContext.from,
									origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
									backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
								} )
							);
						}

						return navigate(
							paths.siteCheckPath( { from, platform, host: host ?? '', isWpcom: !! isWpcom } )
						);
					}

					if ( shouldPickDestination ) {
						return navigate( paths.sitePickerPath( { from, platform, host } ) );
					}

					return navigate( paths.siteCreationPath( { from, platform, host } ) );
				}

				case STEPS.IMPORT_LIST.slug: {
					const from = flowContext.from || '';
					if ( providedDependencies.action === 'use_automatic_detection' ) {
						return replace(
							paths.identifyPath( { from, manualPlatform: '', start: '', action: '' } )
						);
					}
					const { platform } = providedDependencies;
					if ( platform === 'wordpress' ) {
						return navigate(
							paths.identifyPath( {
								from,
								platform: 'unknown',
								manualPlatform: 'wordpress',
								host: '',
								isWpcom: '',
								action: '',
								start: '',
							} )
						);
					}
					const context = {
						from,
						platform,
						action: 'import',
					};
					if ( hasSite( siteId, siteSlug ) ) {
						return exitFlow( getFullImporterUrl( platform, siteSlug, from ) );
					}
					return navigate(
						userHasOtherWPComSites
							? paths.sitePickerPath( context )
							: paths.siteCreationPath( context )
					);
				}

				case STEPS.UNIFIED_PLANS.slug: {
					if ( ! flowContext.isSelfHostedMigration ) {
						return navigate( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}
					const planCartItem = providedDependencies?.cartItems?.[ 0 ];
					if ( ! planCartItem ) {
						return;
					}
					const destinationId = siteId || savedHandoff?.siteId || 0;
					const destinationSlug = siteSlug || savedHandoff?.siteSlug || '';
					if ( hasSite( destinationId, destinationSlug ) ) {
						return configureAndContinue(
							destinationId,
							destinationSlug,
							flowContext.from!,
							true,
							planCartItem.product_slug
						);
					}
					// Checkout creates the site, then returns to set the migration up on it. Checkout supplies
					// the new site's ID, and an empty one from Change would shadow it.
					const flowQuery = Object.fromEntries( urlQueryParams );
					delete flowQuery.siteId;
					delete flowQuery.siteSlug;
					return goToUnifiedCheckout( {
						flowName: flowPath,
						plan: planCartItem.product_slug,
						userIsLoggedIn: isLoggedIn,
						// The pending page resolves the literal placeholder from the purchase receipt.
						destination: `${ addQueryArgs(
							flowQuery,
							`/setup/${ flowPath }/${ STEPS.SITE_MIGRATION_CHECKOUT_RETURN.slug }`
						) }&siteId=:siteId`,
						// Empty, so plans doesn't recover a destination configured earlier in the session.
						cancelDestination: addQueryArgs(
							{ ...flowQuery, siteId: '', siteSlug: '' },
							`/setup/${ flowPath }/${ STEPS.UNIFIED_PLANS.slug }`
						),
						siteIntent: Onboard.SiteIntent.SiteMigration,
					} );
				}
				case STEPS.SITE_MIGRATION_CHECKOUT_RETURN.slug: {
					const result = providedDependencies as SiteMigrationCheckoutReturnSubmits;
					if ( result.action === 'site-unavailable' ) {
						return navigate( STEPS.ERROR.slug, { errorReason: 'site_not_created' } );
					}
					if ( result.action === 'configure' && flowContext.from ) {
						return configureAndContinue( result.siteId, result.siteSlug, flowContext.from );
					}
					return window.location.replace( migrationPageUrl( result.siteSlug ) );
				}
				case STEPS.PICK_SITE.slug: {
					switch ( providedDependencies?.action ) {
						case 'update-query': {
							const newQueryParams =
								( providedDependencies?.queryParams as { [ key: string ]: string } ) || {};

							Object.keys( newQueryParams ).forEach( ( key ) => {
								// Empty values override the current query params preserved by Stepper navigation.
								urlQueryParams.set( key, newQueryParams[ key ] || '' );
							} );

							const queryParams = Object.fromEntries( urlQueryParams );

							return replace(
								paths.sitePickerPath( {
									from: flowContext.from,
									platform: flowContext.platform,
									...queryParams,
								} )
							);
						}
						case 'select-site': {
							const { ID: siteId, slug: siteSlug } = providedDependencies.site as SiteExcerptData;
							if (
								flowContext.isSelfHostedMigration &&
								flowContext.from &&
								hasSite( siteId, siteSlug )
							) {
								return showWordpressDestination( siteId, siteSlug, flowContext.from );
							}
							if ( flowContext.isManualImport ) {
								return exitFlow(
									getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from || '' )
								);
							}

							if ( flowContext.platform !== 'wordpress' ) {
								if ( isPlatformImportable( flowContext.platform ) && flowContext.from ) {
									return exitFlow(
										getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from )
									);
								}

								return exitFlow(
									paths.siteSetupImportListPath( {
										from: flowContext.from,
										siteSlug,
										siteId,
										backToFlow: `/${ flowPath }/${ STEPS.PICK_SITE.slug }`,
										origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
									} )
								);
							}

							return navigate( paths.identifyPath( { siteId, siteSlug, from: flowContext.from } ) );
						}
						case 'create-site': {
							if ( flowContext.isSelfHostedMigration && flowContext.from ) {
								return replace( paths.siteCheckPath( { from: flowContext.from, isWpcom: false } ) );
							}
							const detectedHost = providedDependencies.host as string | undefined;
							const host = detectedHost || flowContext.host;

							// The picker auto-submits when the user has no sites. Replace so Back doesn't return to it.
							return navigate(
								paths.siteCreationPath( {
									from: flowContext.from,
									platform: flowContext.platform,
									host,
								} ),
								undefined,
								siteCount === 0
							);
						}
					}
				}

				case STEPS.SITE_CREATION_STEP.slug: {
					if ( recoveryPlansPath ) {
						if ( handoffStarted.current ) {
							return;
						}
						return replace( recoveryPlansPath );
					}
					return replace(
						paths.processingPath( {
							from: flowContext.from,
							platform: flowContext.platform,
							action: flowContext.action,
							host: flowContext.host,
						} )
					);
				}

				case STEPS.PROCESSING.slug: {
					if ( recoveryPlansPath ) {
						if ( handoffStarted.current ) {
							return;
						}
						return replace( recoveryPlansPath );
					}
					const { siteCreated, siteId, siteSlug, processingResult } = providedDependencies as {
						siteCreated: boolean;
						siteId: number;
						siteSlug: string;
						processingResult?: ProcessingResult;
					};

					if ( ! siteCreated ) {
						// A reload of the processing step drops the pending action and submits
						// NO_ACTION, which says nothing about whether the site exists.
						return navigate( STEPS.ERROR.slug, {
							message: 'Site not created',
							errorReason: getProcessingErrorReason( processingResult, 'site_not_created' ),
						} );
					}

					recordSignupComplete( { siteId } );
					if ( flowContext.isManualImport ) {
						return exitFlow(
							getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from || '' ),
							true
						);
					}

					if (
						flowContext.platform &&
						flowContext.platform !== 'wordpress' &&
						isPlatformImportable( flowContext.platform ) &&
						flowContext.from
					) {
						return exitFlow(
							getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from ),
							true
						);
					}

					if ( ! flowContext.from || flowContext.platform !== 'wordpress' ) {
						// If we get to this point without a source then we are coming from a direct
						// pick your current platform link. That's why we navigate to the importList step.
						return exitFlow(
							paths.siteSetupImportListPath( {
								siteId,
								siteSlug,
								from: flowContext.from,
								origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
								backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
							} ),
							true
						);
					}

					return replace(
						paths.siteCheckPath( { from: flowContext.from, siteId, siteSlug, isWpcom: false } )
					);
				}

				case STEPS.ERROR.slug: {
					if ( providedDependencies?.action === 'retry' && savedHandoff ) {
						return configureAndContinue(
							savedHandoff.siteId,
							savedHandoff.siteSlug,
							savedHandoff.from,
							savedHandoff.shouldGoToCheckout,
							savedHandoff.plan
						);
					}
					return;
				}

				case STEPS.SITE_MIGRATION_CREDENTIALS.slug: {
					const { action, from, authorizationUrl, platform } = providedDependencies;

					if ( action === 'skip' ) {
						return exitFlow( paths.calypsoOverviewPath( { ref: 'site-migration' }, { siteSlug } ) );
					}

					if ( action === 'already-wpcom' ) {
						return navigate(
							paths.alreadyWpcomPath( {
								siteId,
								from: from || flowContext.from,
								siteSlug,
							} )
						);
					}

					if ( action === 'site-is-not-using-wordpress' ) {
						return navigate(
							paths.otherPlatformDetectedImportPath( {
								siteId,
								from: from || flowContext.from,
								siteSlug,
								platform,
							} )
						);
					}

					if ( action === 'application-passwords-approval' ) {
						return navigate(
							paths.applicationPasswordAuthorizationPath( {
								siteId,
								from: from || flowContext.from,
								siteSlug,
								authorizationUrl,
							} )
						);
					}

					if ( action === 'credentials-required' ) {
						return navigate(
							paths.fallbackCredentialsPath( {
								siteId,
								from: from || flowContext.from,
								siteSlug,
							} )
						);
					}

					return exitFlow( paths.calypsoOverviewPath( { ref: 'site-migration' }, { siteSlug } ) );
				}

				case STEPS.SITE_MIGRATION_FALLBACK_CREDENTIALS.slug: {
					return exitFlow( paths.calypsoOverviewPath( { ref: 'site-migration' }, { siteSlug } ) );
				}

				case STEPS.SITE_MIGRATION_ALREADY_WPCOM.slug: {
					return navigate(
						paths.supportInstructionsPath( {
							siteId,
							from: flowContext.from,
							siteSlug,
							preventTicketCreation: true,
						} )
					);
				}

				case STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT.slug: {
					if ( providedDependencies?.action === 'import' ) {
						return goToImporter( {
							platform: providedDependencies.platform as ImporterPlatform,
							siteId: siteId!.toString(),
							siteSlug,
							backToFlow: `${ SITE_MIGRATION_FLOW }/${ STEPS.SITE_MIGRATION_OTHER_PLATFORM_DETECTED_IMPORT.slug }`,
							from: flowContext.from,
							ref: SITE_MIGRATION_FLOW,
						} );
					}

					return navigate(
						paths.supportInstructionsPath( { siteId, from: flowContext.from, siteSlug } )
					);
				}

				case STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION.slug: {
					const { action, authorizationUrl } = providedDependencies;

					if ( action === 'authorization' ) {
						if ( isAuthorizationUrlAllowed( authorizationUrl, flowContext.from ) ) {
							const currentUrl = window.location.href;
							const successUrl = encodeURIComponent( currentUrl );
							return exitFlow( authorizationUrl + `&success_url=${ successUrl }` );
						}

						return exitFlow( paths.calypsoOverviewPath( { ref: 'site-migration' }, { siteSlug } ) );
					}

					if ( action === 'fallback-credentials' ) {
						return navigate(
							paths.fallbackCredentialsPath( {
								siteId,
								siteSlug,
								authorizationUrl,
								backTo: STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION.slug,
								from: flowContext.from,
							} )
						);
					}

					return exitFlow( paths.calypsoOverviewPath( { ref: 'site-migration' }, { siteSlug } ) );
				}
			}
		};

		let goBack;
		if (
			window.history.length > 1 &&
			( currentStep === STEPS.SITE_MIGRATION_IDENTIFY.slug ||
				currentStep === STEPS.IMPORT_LIST.slug ||
				currentStep === STEPS.SITE_MIGRATION_CHECK.slug ||
				( flowContext.isManualImport &&
					( currentStep === STEPS.PICK_SITE.slug ||
						currentStep === STEPS.SITE_CREATION_STEP.slug ) ) ||
				( flowContext.isSelfHostedMigration &&
					( currentStep === STEPS.UNIFIED_PLANS.slug || currentStep === STEPS.PICK_SITE.slug ) ) )
		) {
			goBack = () => navigateHistory( -1 );
		} else if ( currentStep === STEPS.IMPORT_LIST.slug ) {
			goBack = () => replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
		} else if (
			flowContext.isSelfHostedMigration &&
			flowContext.from &&
			( currentStep === STEPS.UNIFIED_PLANS.slug || currentStep === STEPS.PICK_SITE.slug )
		) {
			const from = flowContext.from;
			goBack = () => replace( paths.siteCheckPath( { from } ) );
		}
		return { submit, exitFlow, goBack };
	},
};

export default siteMigration;
