import { configureWordPressMigration } from '@automattic/api-core';
import { getUrlParts, isAllowedRedirectUrl } from '@automattic/calypso-url';
import { Onboard, type OnboardActions, type SiteDetails } from '@automattic/data-stores';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { SITE_MIGRATION_FLOW } from '@automattic/onboarding';
import { canInstallPlugins, type SiteExcerptData } from '@automattic/sites';
import { useQueryClient } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useRef } from 'react';
import { matchPath, useNavigate } from 'react-router';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { HOW_TO_MIGRATE_OPTIONS } from 'calypso/landing/stepper/constants';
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
import { type StaticSiteImportProgressStepSubmits } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/static-site-import-progress';
import { AssertConditionState } from 'calypso/landing/stepper/declarative-flow/internals/types';
import { goToImporter } from 'calypso/landing/stepper/declarative-flow/migration/helpers';
import { useFlowLocale } from 'calypso/landing/stepper/hooks/use-flow-locale';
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
import * as paths from './paths';
import {
	canUseStaticSiteImport,
	isCheckoutExitPreview,
	isStaticSiteImportSource,
	normalizeSource,
	PERSONAL_PLAN_SLUGS,
} from './static-site-import';
import type { FlowStateManifest } from '../../internals/state-manager/stepper-state-manifest';
import type {
	AssertConditionResult,
	FlowV2,
	NavigateV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

import './static-site-import.scss';

const BASE_STEPS = [
	STEPS.SITE_MIGRATION_IDENTIFY,
	STEPS.IMPORT_LIST,
	STEPS.SITE_MIGRATION_CHECK,
	STEPS.SITE_MIGRATION_HOW_TO_MIGRATE,
	STEPS.SITE_MIGRATION_UPGRADE_PLAN,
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
	STEPS.STATIC_SITE_IMPORT_PROGRESS,
	STEPS.STATIC_SITE_IMPORT_READING,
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
	if ( matchPath( '/setup/:flow/site-migration-import-or-migrate/:lang?', pathname ) ) {
		window.location.replace(
			pathname.replace(
				'/site-migration-import-or-migrate',
				`/${ STEPS.SITE_MIGRATION_HOW_TO_MIGRATE.slug }`
			) +
				search +
				hash
		);
		return false as const;
	}
	// A static import for a new destination starts at the public plans step, since checkout creates
	// the destination. Leaving checkout is the exception: reading builds a preview site instead.
	if (
		matchPath( `/setup/:flow/${ STEPS.STATIC_SITE_IMPORT_READING.slug }/:lang?`, pathname ) &&
		! query.get( 'siteId' ) &&
		! query.get( 'siteSlug' ) &&
		! isCheckoutExitPreview( query )
	) {
		window.location.replace(
			pathname.replace( STEPS.STATIC_SITE_IMPORT_READING.slug, STEPS.UNIFIED_PLANS.slug ) +
				search +
				hash
		);
		return false as const;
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

/** The move the progress step started for this source, so going back doesn't copy it again. */
const getStartedImport = (
	started: StaticSiteImportProgressStepSubmits | undefined,
	from?: string | null
) =>
	started?.action === 'started' &&
	normalizeSource( started.sourceUrl ) === normalizeSource( from || '' )
		? started
		: undefined;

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
	get classnames() {
		return isStaticSiteImportSource( new URLSearchParams( window.location.search ) )
			? 'is-static-site-import'
			: '';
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
		const flowState = useFlowState< typeof initialize >();
		const handoff = flowState.get( 'migrationHandoff' );
		const { hostname, protocol } = getUrlParts( query.get( 'from' ) || '' );
		const checkSourceEligibility =
			query.get( 'isWpcom' ) === 'true' &&
			query.get( 'platform' ) === 'wordpress' &&
			!! hostname &&
			( protocol === 'http:' || protocol === 'https:' );
		const { data: sourceSite, isLoading: isLoadingSource } = useSiteQuery( hostname, {
			enabled: checkSourceEligibility,
		} );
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
		const hasDestination =
			query.get( 'how' ) !== HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME && !! ( siteId || siteSlug );
		const destinationSiteUrls = getSiteAddresses( siteSlug, site );
		const startedImport = getStartedImport(
			flowState.get( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ),
			query.get( 'from' )
		);
		const confirmedImport = flowState.get( 'staticSiteImportConfirmed' );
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
				skipConfirmation:
					query.get( 'platform' ) === 'wordpress' &&
					!! query.get( 'from' ) &&
					query.get( 'isWpcom' ) !== 'true' &&
					query.get( 'how' ) !== HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME &&
					query.get( 'action' ) !== 'import',
			},
			error: {
				showRetry:
					handoff?.from === query.get( 'from' ) &&
					handoff?.siteId === Number( query.get( 'siteId' ) ) &&
					handoff?.siteSlug === query.get( 'siteSlug' ) &&
					query.get( 'platform' ) === 'wordpress' &&
					query.get( 'isWpcom' ) !== 'true' &&
					query.get( 'how' ) !== HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME &&
					query.get( 'action' ) !== 'import',
			},
			'site-migration-check': {
				isStaticSiteImport: isStaticSiteImportSource( query ),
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
			plans: isStaticSiteImportSource( query )
				? {
						isInSignup: ! query.get( 'siteId' ) && ! query.get( 'siteSlug' ),
						intent: 'plans-default-wpcom',
						hideFreePlan: true,
						hideEnterprisePlan: true,
						highlightLabelOverrides: Object.fromEntries(
							PERSONAL_PLAN_SLUGS.map( ( planSlug ) => [ planSlug, __( 'Recommended' ) ] )
						),
						// Skipping opens the preview the site was copied onto.
						skippable: !! startedImport?.previewSiteSlug,
					}
				: {
						headerText: __( 'Ready to migrate' ),
						subHeaderText: hasDestination
							? __( 'Choose a plan to upgrade your site and continue the migration.' )
							: __( 'Choose a plan for your new site. Every paid plan includes the migration.' ),
						isInSignup: ! hasDestination,
						defaultInterval: 'yearly',
					},
			[ STEPS.STATIC_SITE_IMPORT_READING.slug ]: {
				// The customer already confirmed this source and destination on the check step.
				confirmed:
					!! confirmedImport &&
					normalizeSource( confirmedImport.from ) ===
						normalizeSource( query.get( 'from' ) || '' ) &&
					confirmedImport.siteId === siteId,
			},
			[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ]: {
				from: query.get( 'from' ) || '',
				// Going back to this step picks up the move it started, rather than copying the site again.
				startedImport,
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
		const flowLocale = useFlowLocale();
		const urlQueryParams = useQuery();
		const fromQueryParam = urlQueryParams.get( 'from' );
		const copySourceSlug =
			currentStep === STEPS.SITE_MIGRATION_CHECK.slug && urlQueryParams.get( 'isWpcom' ) === 'true'
				? getUrlParts( fromQueryParam || '' ).hostname
				: undefined;
		const { data: copySourceSite } = useSiteQuery( copySourceSlug, {
			enabled: !! copySourceSlug,
		} );
		const { startSiteCopy } = useSiteCopy( copySourceSite ?? undefined, {
			enabled: !! copySourceSlug,
		} );
		const actionQueryParam = urlQueryParams.get( 'action' );
		const platformQueryParam = ( urlQueryParams.get( 'platform' ) ||
			'unknown' ) as ImporterPlatform;
		const hostQueryParam = urlQueryParams.get( 'host' ) || undefined;
		const { get, set, sessionId, queryKey } = useFlowState< typeof initialize >();
		const { setPlanCartItem } = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const queryClient = useQueryClient();
		const userHasOtherWPComSites = siteCount && siteCount > 1;
		const shouldPickDestination = ! isLoggedIn || userHasOtherWPComSites;
		const entryPoint = get( 'flow' )?.entryPoint;
		const siteCanInstallPlugins = canInstallPlugins( site );
		const isReprintSource =
			actionQueryParam !== 'import' &&
			platformQueryParam === 'wordpress' &&
			!! fromQueryParam &&
			urlQueryParams.get( 'isWpcom' ) !== 'true' &&
			urlQueryParams.get( 'how' ) !== HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME;
		const isManualImport =
			actionQueryParam === 'import' ||
			( ! fromQueryParam &&
				platformQueryParam !== 'unknown' &&
				platformQueryParam !== 'wordpress' );
		const handoff = get( 'migrationHandoff' );
		const savedHandoff =
			isReprintSource &&
			handoff?.from === fromQueryParam &&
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

		// Site data can linger from an earlier flow; only the URL names a static import's destination.
		const hasUrlDestination = Boolean(
			urlQueryParams.get( 'siteId' ) || urlQueryParams.get( 'siteSlug' )
		);
		const staticDestinationSlug =
			hasUrlDestination && hasSite( siteId, siteSlug ) ? siteSlug : '';
		const isStaticDestinationPaid =
			hasUrlDestination && Boolean( site?.plan ) && ! site?.plan?.is_free;
		const isStaticImport = isStaticSiteImportSource( urlQueryParams );
		const startedImport = getStartedImport(
			get( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ),
			fromQueryParam
		);
		// The progress step copied the site onto a preview, which plans and checkout are then for.
		const startedPreview = startedImport?.previewSiteSlug ? startedImport : undefined;

		useEffect( () => {
			if ( currentStep === STEPS.UNIFIED_PLANS.slug && isStaticImport && isStaticDestinationPaid ) {
				navigate( STEPS.STATIC_SITE_IMPORT_READING.slug, undefined, true );
			}
		}, [ currentStep, isStaticImport, isStaticDestinationPaid, navigate ] );

		const staticStepUrl = ( slug: string, args: Record< string, string | undefined > = {} ) =>
			addQueryArgs(
				{ ...Object.fromEntries( urlQueryParams ), ...args },
				withLocale( `/setup/${ flowPath }/${ slug }`, flowLocale )
			);

		/** A site's Overview, which shows the session's move. */
		const staticOverviewUrl = (
			overviewSlug: string,
			importSessionId: string,
			args: Record< string, string | boolean | undefined > = {}
		) =>
			addQueryArgs(
				{ importSessionId, from: fromQueryParam, platform: platformQueryParam, ...args },
				dashboardLink( `/sites/${ overviewSlug }` )
			);

		const goToPreviewOverview = () => {
			if ( ! startedPreview?.previewSiteSlug ) {
				return navigate( STEPS.ERROR.slug );
			}
			return exitFlow(
				staticOverviewUrl( startedPreview.previewSiteSlug, startedPreview.importSessionId ),
				true
			);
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
					const {
						from,
						platform,
						action,
						host,
						isWpcom,
						staticSiteImportable,
						skippedConfirmation,
					} = providedDependencies as {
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
						skippedConfirmation?: boolean;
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
						urlQueryParams.get( 'isWpcom' ) === 'true' &&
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
									how: '',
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
						isSiteAddress( fromQueryParam || '', getSiteAddresses( siteSlug, site ) )
					) {
						clearSavedSourceAddress();
						return replace( paths.identifyPath( { from: '', host: '' } ) );
					}
					// The check step confirmed the source, or handed a recognized platform straight on, so
					// the static site import takes it from plans. A handoff replaces the check step, so
					// Back from plans returns to the address rather than to a step that hands on again.
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						action === 'continue' &&
						canUseStaticSiteImport( platform, from )
					) {
						if ( ! skippedConfirmation ) {
							set( 'staticSiteImportConfirmed', {
								from,
								siteId: hasSite( siteId, siteSlug ) ? siteId : 0,
							} );
						}
						return navigate(
							paths.plansPath( { from, platform } ),
							undefined,
							!! skippedConfirmation
						);
					}
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						( action === 'back' ||
							! from ||
							platform !== 'wordpress' ||
							isWpcom ||
							urlQueryParams.get( 'isWpcom' ) === 'true' )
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
								how: '',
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
					if (
						slug === STEPS.SITE_MIGRATION_CHECK.slug &&
						urlQueryParams.get( 'how' ) !== HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME
					) {
						if ( action === 'select-existing-site' ) {
							return navigate( paths.sitePickerPath( { from, siteId: '', siteSlug: '' } ) );
						}
						if ( hasDestinationSite ) {
							return showWordpressDestination( siteId, siteSlug, from );
						}
						return navigate( paths.plansPath( { from } ) );
					}
					recordHostingDetected();

					// Every source goes through the check step, which confirms it or hands it on.
					if ( staticSiteImportable && canUseStaticSiteImport( platform, from ) ) {
						return navigate(
							paths.siteCheckPath( { from, platform, host: host ?? '', isWpcom: false } )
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
									from: from || fromQueryParam,
									origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
									backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
								} )
							);
						}

						return navigate( paths.howToMigratePath( { from, siteSlug, siteId, platform, host } ) );
					}

					if ( shouldPickDestination ) {
						return navigate( paths.sitePickerPath( { from, platform, host } ) );
					}

					return navigate( paths.siteCreationPath( { from, platform, host } ) );
				}

				case STEPS.IMPORT_LIST.slug: {
					const from = fromQueryParam || '';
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
								how: '',
								start: '',
							} )
						);
					}
					const context = {
						from,
						platform,
						action: 'import',
						how: '',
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

				case STEPS.STATIC_SITE_IMPORT_PROGRESS.slug: {
					const from = fromQueryParam || '';
					switch ( providedDependencies.action ) {
						// The step goes on showing the move, which the flow keeps for going back to it.
						case 'started':
							return set( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug, providedDependencies );
						case 'migrate':
							return navigate( paths.siteCheckPath( { from, platform: 'wordpress' } ) );
						case 'unavailable':
							return navigate( STEPS.ERROR.slug );
						// The server won't build a preview, so the customer can still move the site by
						// buying a plan for it first.
						case 'preview_failed':
							return navigate( paths.plansPath( { from, platform: platformQueryParam } ) );
						// The copied site is on the preview, so the customer picks a plan to keep it. Plans
						// tells a static import from a migration by the source and platform, which a link
						// may leave out.
						case 'finished':
							return navigate(
								`${ STEPS.UNIFIED_PLANS.slug }?${ new URLSearchParams(
									providedDependencies.previewUrl
										? {
												from,
												platform: platformQueryParam,
												previewUrl: providedDependencies.previewUrl,
											}
										: { from, platform: platformQueryParam }
								) }`
							);
						// The move goes on without the page, and plans is for the preview it's copying onto.
						case 'continue':
							return navigate(
								`${ STEPS.UNIFIED_PLANS.slug }?${ new URLSearchParams( {
									from,
									platform: platformQueryParam,
								} ) }`
							);
					}
					// The preview's Overview shows how a move ended, and what can be done next.
					return goToPreviewOverview();
				}

				case STEPS.STATIC_SITE_IMPORT_READING.slug: {
					const from = fromQueryParam || '';
					// Past identification, which read this source as static, so the check step
					// takes the WordPress source on to the migration of this destination.
					if ( providedDependencies.action === 'migrate' ) {
						return navigate( paths.siteCheckPath( { from, platform: 'wordpress' } ) );
					}
					// Without a preview, leaving checkout goes back to plans as before.
					if ( providedDependencies.action === 'preview_failed' ) {
						return navigate( STEPS.UNIFIED_PLANS.slug );
					}
					const importListPath = paths.siteSetupImportListPath( {
						siteId: staticDestinationSlug ? siteId : undefined,
						siteSlug: staticDestinationSlug,
						from,
						origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
						backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
					} );
					// The customer would rather pick one of the content importers for this site.
					if ( providedDependencies.action === 'choose_importer' ) {
						return exitFlow( importListPath, true );
					}
					if ( providedDependencies.action === 'unavailable' ) {
						if ( ! staticDestinationSlug ) {
							return navigate( STEPS.UNIFIED_PLANS.slug );
						}
						if ( isPlatformImportable( platformQueryParam ) && from ) {
							return exitFlow(
								getFullImporterUrl( platformQueryParam, staticDestinationSlug, from ),
								true
							);
						}
						return exitFlow( importListPath, true );
					}

					const { importSessionId, previewSiteSlug } = providedDependencies;
					// A preview is built to take the import, so its Overview tracks it from here.
					const overviewSlug =
						previewSiteSlug || ( isStaticDestinationPaid ? staticDestinationSlug : '' );
					// A site this move's checkout created goes live once the move lands on it. An
					// existing site keeps the visibility its owner chose.
					const launch =
						! previewSiteSlug && urlQueryParams.get( 'newSite' ) === '1' ? true : undefined;
					if ( overviewSlug ) {
						return exitFlow(
							staticOverviewUrl( overviewSlug, importSessionId, { launch } ),
							true
						);
					}

					return navigate(
						`${ STEPS.UNIFIED_PLANS.slug }?importSessionId=${ encodeURIComponent( importSessionId ) }`,
						undefined,
						true
					);
				}

				case STEPS.UNIFIED_PLANS.slug: {
					if ( isStaticImport ) {
						// The preview already holds the copied site: skipping opens its homepage through the
						// share link, which gets past Coming Soon, or its Overview without one.
						if ( providedDependencies?.action === 'skip_plan' ) {
							const previewUrl = urlQueryParams.get( 'previewUrl' );
							if ( previewUrl && /^https:\/\//i.test( previewUrl ) ) {
								return window.location.replace( previewUrl );
							}
							return goToPreviewOverview();
						}
						const planCartItem = providedDependencies?.cartItems?.[ 0 ];
						if ( ! planCartItem?.product_slug ) {
							return navigate( STEPS.ERROR.slug, { errorReason: 'no_plan_selected' } );
						}
						// The plan is for the preview, which already holds the copied site.
						if ( startedPreview?.previewSiteSlug ) {
							return goToCheckout( {
								flowName: flowPath,
								stepName: STEPS.UNIFIED_PLANS.slug,
								siteSlug: startedPreview.previewSiteSlug,
								plan: planCartItem.product_slug,
								destination: staticOverviewUrl(
									startedPreview.previewSiteSlug,
									startedPreview.importSessionId
								),
								cancelDestination: staticStepUrl( STEPS.UNIFIED_PLANS.slug ),
							} );
						}
						setPlanCartItem( planCartItem );
						if ( staticDestinationSlug ) {
							return goToCheckout( {
								flowName: flowPath,
								stepName: STEPS.UNIFIED_PLANS.slug,
								siteSlug: staticDestinationSlug,
								plan: planCartItem.product_slug,
								destination: staticStepUrl( STEPS.STATIC_SITE_IMPORT_READING.slug ),
								cancelDestination: staticStepUrl( STEPS.UNIFIED_PLANS.slug ),
							} );
						}
						return goToUnifiedCheckout( {
							flowName: flowPath,
							plan: planCartItem.product_slug,
							userIsLoggedIn: isLoggedIn,
							// The pending page resolves the literal placeholder from the purchase receipt.
							destination: `${ staticStepUrl( STEPS.STATIC_SITE_IMPORT_READING.slug, {
								newSite: '1',
							} ) }&siteId=:siteId`,
							// Leaving checkout builds a preview of the import instead of returning to plans.
							cancelDestination: staticStepUrl( STEPS.STATIC_SITE_IMPORT_READING.slug, {
								checkoutExit: '1',
							} ),
							siteIntent: Onboard.SiteIntent.SiteMigration,
						} );
					}
					if ( ! isReprintSource ) {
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
							fromQueryParam!,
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
					if ( result.action === 'configure' && fromQueryParam ) {
						return configureAndContinue( result.siteId, result.siteSlug, fromQueryParam );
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
									from: fromQueryParam,
									platform: platformQueryParam || 'unknown',
									...queryParams,
								} )
							);
						}
						case 'select-site': {
							const { ID: siteId, slug: siteSlug } = providedDependencies.site as SiteExcerptData;
							if ( isReprintSource && fromQueryParam && hasSite( siteId, siteSlug ) ) {
								return showWordpressDestination( siteId, siteSlug, fromQueryParam );
							}
							if ( isManualImport ) {
								return exitFlow(
									getFullImporterUrl( platformQueryParam, siteSlug, fromQueryParam || '' )
								);
							}

							if ( 'migrate' === actionQueryParam ) {
								return navigate(
									paths.howToMigratePath( {
										siteSlug,
										siteId,
										from: fromQueryParam,
									} )
								);
							}

							if ( platformQueryParam !== 'wordpress' ) {
								if ( isPlatformImportable( platformQueryParam ) && fromQueryParam ) {
									return exitFlow(
										getFullImporterUrl( platformQueryParam, siteSlug, fromQueryParam )
									);
								}

								return exitFlow(
									paths.siteSetupImportListPath( {
										from: fromQueryParam,
										siteSlug,
										siteId,
										backToFlow: `/${ flowPath }/${ STEPS.PICK_SITE.slug }`,
										origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
									} )
								);
							}

							return navigate(
								paths.howToMigratePath( {
									siteSlug,
									siteId,
									from: fromQueryParam,
								} )
							);
						}
						case 'create-site': {
							if ( isReprintSource && fromQueryParam ) {
								return replace( paths.siteCheckPath( { from: fromQueryParam, isWpcom: false } ) );
							}
							const detectedHost = providedDependencies.host as string | undefined;
							const host = detectedHost || hostQueryParam;

							// The picker auto-submits when the user has no sites. Replace so Back doesn't return to it.
							return navigate(
								paths.siteCreationPath( {
									from: fromQueryParam,
									platform: platformQueryParam,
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
							from: fromQueryParam,
							platform: platformQueryParam,
							action: actionQueryParam,
							host: hostQueryParam,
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
					if ( isManualImport ) {
						return exitFlow(
							getFullImporterUrl( platformQueryParam, siteSlug, fromQueryParam || '' ),
							true
						);
					}

					//NOTE: There are links pointing to this step with the action=migrate query param, so we need to ignore the platform
					if ( actionQueryParam === 'migrate' ) {
						if (
							urlQueryParams.get( 'how' ) === HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME &&
							platformQueryParam !== 'wordpress'
						) {
							return replace(
								paths.upgradePlanPath( {
									siteId,
									from: fromQueryParam,
									siteSlug,
									how: HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME,
								} )
							);
						}

						return replace(
							paths.howToMigratePath( {
								siteId,
								siteSlug,
								from: fromQueryParam,
							} )
						);
					}

					if (
						platformQueryParam &&
						platformQueryParam !== 'wordpress' &&
						isPlatformImportable( platformQueryParam ) &&
						fromQueryParam
					) {
						return exitFlow(
							getFullImporterUrl( platformQueryParam, siteSlug, fromQueryParam ),
							true
						);
					}

					if ( ! fromQueryParam || platformQueryParam !== 'wordpress' ) {
						// If we get to this point without a fromQueryParam then we are coming from a direct
						// pick your current platform link. That's why we navigate to the importList step.
						return exitFlow(
							paths.siteSetupImportListPath( {
								siteId,
								siteSlug,
								from: fromQueryParam,
								origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
								backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
							} ),
							true
						);
					}

					return replace(
						paths.howToMigratePath( {
							from: fromQueryParam,
							siteSlug,
							siteId,
						} )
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

				case STEPS.SITE_MIGRATION_HOW_TO_MIGRATE.slug: {
					if ( providedDependencies?.destination === 'import' ) {
						return exitFlow(
							paths.siteSetupImportWordpressPath( {
								siteId,
								siteSlug,
								from: fromQueryParam,
								backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_HOW_TO_MIGRATE.slug }`,
							} )
						);
					}
					if (
						urlQueryParams.get( 'how' ) === HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME &&
						providedDependencies?.how === HOW_TO_MIGRATE_OPTIONS.DO_IT_MYSELF
					) {
						return navigate( paths.identifyPath( { from: fromQueryParam, how: '' } ) );
					}

					if ( providedDependencies?.how === HOW_TO_MIGRATE_OPTIONS.DO_IT_MYSELF ) {
						if (
							platformQueryParam === 'wordpress' &&
							fromQueryParam &&
							hasSite( siteId, siteSlug )
						) {
							return showWordpressDestination( siteId, siteSlug, fromQueryParam );
						}
						return navigate( paths.identifyPath( { siteId, siteSlug, from: fromQueryParam } ) );
					}

					// Take the user to the upgrade plan step.
					if ( providedDependencies?.destination === 'upgrade' ) {
						return replace(
							paths.upgradePlanPath( {
								siteId,
								siteSlug,
								from: fromQueryParam,
								how: providedDependencies?.how as string,
							} )
						);
					}

					return navigate( paths.credentialsPath( { siteId, from: fromQueryParam, siteSlug } ) );
				}

				case STEPS.SITE_MIGRATION_UPGRADE_PLAN.slug: {
					// Older pending-migration notifications link here with `how=myself`; those start over at identify.
					const redirectAfterCheckout =
						urlQueryParams.get( 'how' ) === HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME
							? STEPS.SITE_MIGRATION_CREDENTIALS.slug
							: STEPS.SITE_MIGRATION_IDENTIFY.slug;
					const destination = addQueryArgs(
						{
							siteSlug,
							from: fromQueryParam,
							siteId,
							host: hostQueryParam,
						},
						`/setup/${ flowPath }/${ redirectAfterCheckout }`
					);
					return goToCheckout( {
						flowName: flowPath,
						stepName: STEPS.SITE_MIGRATION_UPGRADE_PLAN.slug,
						siteSlug: siteSlug,
						destination: destination,
						from: fromQueryParam ?? undefined,
						plan: providedDependencies.plan as string,
						historyBack: true,
					} );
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
								from: from || fromQueryParam,
								siteSlug,
							} )
						);
					}

					if ( action === 'site-is-not-using-wordpress' ) {
						return navigate(
							paths.otherPlatformDetectedImportPath( {
								siteId,
								from: from || fromQueryParam,
								siteSlug,
								platform,
							} )
						);
					}

					if ( action === 'application-passwords-approval' ) {
						return navigate(
							paths.applicationPasswordAuthorizationPath( {
								siteId,
								from: from || fromQueryParam,
								siteSlug,
								authorizationUrl,
							} )
						);
					}

					if ( action === 'credentials-required' ) {
						return navigate(
							paths.fallbackCredentialsPath( {
								siteId,
								from: from || fromQueryParam,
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
							from: fromQueryParam,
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
							from: fromQueryParam,
							ref: SITE_MIGRATION_FLOW,
						} );
					}

					return navigate(
						paths.supportInstructionsPath( { siteId, from: fromQueryParam, siteSlug } )
					);
				}

				case STEPS.SITE_MIGRATION_APPLICATION_PASSWORD_AUTHORIZATION.slug: {
					const { action, authorizationUrl } = providedDependencies;

					if ( action === 'authorization' ) {
						if ( isAuthorizationUrlAllowed( authorizationUrl, fromQueryParam ) ) {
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
								from: fromQueryParam,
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
				( ( isManualImport ||
					urlQueryParams.get( 'how' ) === HOW_TO_MIGRATE_OPTIONS.DO_IT_FOR_ME ) &&
					( currentStep === STEPS.PICK_SITE.slug ||
						currentStep === STEPS.SITE_CREATION_STEP.slug ) ) ||
				( isReprintSource &&
					( currentStep === STEPS.UNIFIED_PLANS.slug || currentStep === STEPS.PICK_SITE.slug ) ) )
		) {
			goBack = () => navigateHistory( -1 );
		} else if (
			isStaticImport &&
			( currentStep === STEPS.UNIFIED_PLANS.slug ||
				currentStep === STEPS.STATIC_SITE_IMPORT_READING.slug )
		) {
			goBack = () => navigate( paths.identifyPath( { from: fromQueryParam } ) );
		} else if ( currentStep === STEPS.IMPORT_LIST.slug ) {
			goBack = () => replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
		} else if (
			isReprintSource &&
			fromQueryParam &&
			( currentStep === STEPS.UNIFIED_PLANS.slug || currentStep === STEPS.PICK_SITE.slug )
		) {
			goBack = () => replace( paths.siteCheckPath( { from: fromQueryParam } ) );
		}
		return { submit, exitFlow, goBack };
	},
};

export default siteMigration;
