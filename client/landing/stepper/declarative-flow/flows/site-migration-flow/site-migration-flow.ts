import { browserLocation, getUrlParts, isAllowedRedirectUrl } from '@automattic/calypso-url';
import { Onboard, type SiteDetails } from '@automattic/data-stores';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { SITE_MIGRATION_FLOW, WORDPRESS_MIGRATION_FLOW } from '@automattic/onboarding';
import { canInstallPlugins, type SiteExcerptData } from '@automattic/sites';
import { useQueryClient } from '@tanstack/react-query';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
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
import { type SiteMigrationPrepareSubmits } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-migration-prepare';
import { AssertConditionState } from 'calypso/landing/stepper/declarative-flow/internals/types';
import { goToImporter } from 'calypso/landing/stepper/declarative-flow/migration/helpers';
import { markMoveIntent } from 'calypso/landing/stepper/declarative-flow/migration/move-intent';
import { useIsSiteAdmin } from 'calypso/landing/stepper/hooks/use-is-site-admin';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useRecordSignupComplete } from 'calypso/landing/stepper/hooks/use-record-signup-complete';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteCopy } from 'calypso/landing/stepper/hooks/use-site-copy';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import { ONBOARD_STORE } from 'calypso/landing/stepper/stores';
import { goToCheckout, goToUnifiedCheckout } from 'calypso/landing/stepper/utils/checkout';
import { getSiteAddresses, isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { triggerGuidesForStep } from 'calypso/lib/guides/trigger-guides-for-step';
import { ImporterPlatform } from 'calypso/lib/importer/types';
import { addQueryArgs } from 'calypso/lib/url';
import { useDispatch as useReduxDispatch, useSelector } from 'calypso/state';
import {
	getCurrentUserJetpackVisibleSiteCount,
	getCurrentUserSiteCount,
	getCurrentUserVisibleSiteCount,
	isUserLoggedIn,
} from 'calypso/state/current-user/selectors';
import { errorNotice } from 'calypso/state/notices/actions';
import { getNotices } from 'calypso/state/notices/selectors';
import { withLocale } from '../../helpers/with-locale';
import { canUseStaticSiteImport } from '../../migration/static-import';
import * as paths from './paths';
import type { FlowStateManifest } from '../../internals/state-manager/stepper-state-manifest';
import type {
	AssertConditionResult,
	FlowV2,
	NavigateV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';

/** Shown on plans when Skip couldn't build a preview. */
const PREVIEW_UNAVAILABLE_NOTICE = 'site-migration-preview-unavailable';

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
	STEPS.SITE_MIGRATION_PREPARE,
	STEPS.STATIC_MIGRATION_PROGRESS,
];

function initialize() {
	const legacyRedirect = paths.legacyStepRedirect( window.location );
	if ( legacyRedirect ) {
		// The router hasn't mounted yet, so rewriting the URL in place avoids a second page load.
		window.history.replaceState( null, '', legacyRedirect );
	}
	const query = new URLSearchParams( window.location.search );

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
		// Read from the URL as given: a missing platform hasn't been looked up, so it isn't static.
		isStaticSource: canUseStaticSiteImport(
			query.get( 'platform' ) as ImporterPlatform | null,
			from
		),
	};
}

type FlowQuery = {
	from: string;
	platform: ImporterPlatform | '';
	manualPlatform: 'wordpress' | '';
	host: string;
	isWpcom: '';
	action: string;
	start: string;
	preview: '';
	importIssue: '';
	checkoutExit: '';
};

/**
 * Blanks the flow's own query params, which Stepper otherwise carries from step to step. A blank
 * `platform` means nothing looked the source up yet; `unknown` is a lookup that couldn't name it.
 */
export const freshQuery = ( query: Partial< FlowQuery > = {} ): FlowQuery => ( {
	from: '',
	platform: '',
	manualPlatform: '',
	host: '',
	isWpcom: '',
	action: '',
	start: '',
	preview: '',
	importIssue: '',
	checkoutExit: '',
	...query,
} );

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
				browserLocation.assign( '/start' );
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
		const hasPreviewUnavailableNotice = useSelector( ( state ) =>
			getNotices( state ).some( ( notice ) => notice.noticeId === PREVIEW_UNAVAILABLE_NOTICE )
		);
		// Once a preview couldn't be built (such as at the account's limit), it isn't offered again, even
		// after the notice is dismissed.
		const [ wasPreviewUnavailable, setWasPreviewUnavailable ] = useState( false );
		if ( hasPreviewUnavailableNotice && ! wasPreviewUnavailable ) {
			setWasPreviewUnavailable( true );
		}
		const isPreviewUnavailable = hasPreviewUnavailableNotice || wasPreviewUnavailable;
		const query = useQuery();
		const flowContext = readFlowContext( query );
		const checkSourceEligibility = flowContext.isWPcomSource && !! flowContext.sourceHostname;
		const flowState = useFlowState< typeof initialize >();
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
				renderV2: true,
			},
			'site-migration-identify': {
				destinationSiteUrls,
				renderV2: true,
				// A landing page hands over an address the user already submitted, so check it once on arrival.
				checkOnArrival:
					query.get( 'start' ) === 'true' && ! flowState.get( 'migrationArrivalChecked' ),
			},
			sitePicker: {
				skipConfirmation: flowContext.isSelfHostedMigration,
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
				isInSignup: ! hasDestination,
				defaultInterval: 'yearly',
				// A static source is imported rather than migrated, so it gets the standard plans and badges.
				...( flowContext.isStaticSource && {
					intent: 'plans-default-wpcom',
					hideFreePlan: true,
					hideEnterprisePlan: true,
				} ),
				skippable: ! isPreviewUnavailable,
				// Skipping leaves a free destination as it is and moves the source onto a new preview.
				skipLabel: __( 'Preview my site for free' ),
				// Someone who backed out of checkout gets Skip as a banner instead.
				...( query.get( 'checkoutExit' ) === '1' && {
					skipPromo: __( 'Not ready to choose a plan? Preview your site for free' ),
				} ),
			},
		};
	},
	useStepNavigation( currentStep, navigate: NavigateV2< typeof BASE_STEPS > ) {
		const { __ } = useI18n();
		const reduxDispatch = useReduxDispatch();
		const navigateHistory = useNavigate();
		const location = useLocation();

		const flowName = this.name;
		const { siteId, siteSlug, site } = useSiteData();
		const variantSlug = this.variantSlug;
		const flowPath = variantSlug ?? flowName;
		const siteCount = useSelector( ( state ) => getCurrentUserSiteCount( state ) );
		const isLoggedIn = useSelector( isUserLoggedIn );
		const locale = useLocale();
		const urlQueryParams = useQuery();
		const flowContext = readFlowContext( urlQueryParams );
		const { isStaticSource } = flowContext;
		// A whole site moving onto a destination this flow sets up: migrated, or imported.
		const isSiteMove = flowContext.isSelfHostedMigration || isStaticSource;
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
		const dashboardUrl = ( path: string, args?: Record< string, unknown > ) =>
			addQueryArgs(
				{
					ref: entryPoint || urlQueryParams.get( 'ref' ) || SITE_MIGRATION_FLOW,
					source: urlQueryParams.get( 'source' ),
					sessionId,
					flags: urlQueryParams.get( 'flags' ),
					...args,
				},
				dashboardLink( path )
			);
		// The site was only just set up as a migration, so its page waits for it to read as one.
		// Trying an import again leaves its error out of history, so Back from the Overview skips it.
		const isRetry = !! urlQueryParams.get( 'importIssue' );
		const showDestination = ( destinationId: number, destinationSlug: string, from: string ) => {
			if ( currentStep !== STEPS.SITE_MIGRATION_CHECK.slug ) {
				// The picker is a detour from the site checks, so it doesn't stay in history. A new
				// destination starts a new import.
				return navigate(
					paths.siteCheckPath( {
						from,
						siteId: destinationId,
						siteSlug: destinationSlug,
						isWpcom: false,
						importIssue: '',
						preview: '',
					} ),
					undefined,
					currentStep === STEPS.PICK_SITE.slug
				);
			}
			if ( ! site?.plan || isSiteAddress( from, getSiteAddresses( destinationSlug, site ) ) ) {
				return;
			}
			// An import needs any paid plan; a migration needs one that installs plugins.
			if ( isStaticSource ? site.plan.is_free : ! siteCanInstallPlugins ) {
				return navigate( paths.plansPath( { from, importIssue: '' } ) );
			}
			// Setting up replaces the destination's content, which the customer just confirmed.
			markMoveIntent( { flow: SITE_MIGRATION_FLOW, from, destination: destinationId } );
			return navigate(
				paths.preparePath( {
					from,
					siteId: destinationId,
					siteSlug: destinationSlug,
					importIssue: '',
				} ),
				undefined,
				isRetry
			);
		};
		// Setting up builds a new site, which the customer just chose over plans.
		const migrateIntoPreview = ( from: string ) => {
			markMoveIntent( { flow: SITE_MIGRATION_FLOW, from, destination: 'preview' } );
			return navigate(
				paths.preparePath( { from, siteId: '', siteSlug: '', preview: '1', importIssue: '' } ),
				undefined,
				isRetry
			);
		};
		const exitFlow = ( to: string, replace = false ) => {
			if ( replace ) {
				return browserLocation.replace(
					addQueryArgs( { sessionId, ref: SITE_MIGRATION_FLOW }, to )
				);
			}
			return browserLocation.assign( addQueryArgs( { sessionId, ref: SITE_MIGRATION_FLOW }, to ) );
		};

		// A detected non-WordPress source goes to its importer when we have one, or else picks from
		// the import list.
		const exitToImporter = ( {
			platform,
			from,
			siteId: destinationId,
			siteSlug: destinationSlug,
			backTo,
			replace: replaceHistory = false,
		}: {
			platform: ImporterPlatform;
			from: string | null;
			siteId: number;
			siteSlug: string;
			backTo: string;
			replace?: boolean;
		} ) => {
			if ( isPlatformImportable( platform ) && from ) {
				return exitFlow( getFullImporterUrl( platform, destinationSlug, from ), replaceHistory );
			}
			return exitFlow(
				paths.siteSetupImportListPath( {
					siteId: destinationId,
					siteSlug: destinationSlug,
					from,
					origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
					backToFlow: `/${ flowPath }/${ backTo }`,
				} ),
				replaceHistory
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

		// Whether identify already checked a `start=true` link's address, so it doesn't again.
		const setArrivalChecked = ( migrationArrivalChecked: boolean ) =>
			queryClient.setQueryData< Partial< FlowStateManifest > >( queryKey, ( state ) => ( {
				...state,
				migrationArrivalChecked,
			} ) );

		// From the confirmation to the address form, which doesn't check the link's address again.
		const returnToAddress = () => {
			setArrivalChecked( true );
			if ( isSiteAddress( flowContext.from || '', getSiteAddresses( siteSlug, site ) ) ) {
				clearSavedSourceAddress();
				return replace( paths.identifyPath( { from: '', host: '' } ) );
			}
			return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
		};

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;
			switch ( slug ) {
				case STEPS.SITE_MIGRATION_IDENTIFY.slug: {
					if ( ! providedDependencies ) {
						return;
					}
					const { action, from, host, isWpcom, staticSiteImportable } = providedDependencies;
					const platform = providedDependencies.platform as ImporterPlatform;
					if ( ! get( 'migrationArrivalChecked' ) ) {
						setArrivalChecked( true );
					}
					if ( action === 'skip_platform_identification' ) {
						if ( from || urlQueryParams.get( 'manualPlatform' ) === 'wordpress' ) {
							replace( paths.identifyPath( { from: from || '' } ) );
						}
						return navigate(
							paths.importListPath(
								freshQuery( { from: from || '', action: from ? 'import' : '' } )
							)
						);
					}
					// The step always submits the analyzed URL with `continue`.
					if ( ! from ) {
						return;
					}

					recordTracksEvent( 'calypso_site_migration_hosting_detected', {
						hosting_provider: host || 'unknown',
						is_english_locale: locale === 'en',
					} );

					// WordPress and static sources go on to the confirmation. A new address starts a new import.
					if (
						platform === 'wordpress' ||
						( staticSiteImportable && canUseStaticSiteImport( platform, from ) )
					) {
						return navigate(
							paths.siteCheckPath( {
								from,
								platform,
								host: host ?? '',
								isWpcom: !! isWpcom,
								importIssue: '',
								// A self-hosted WordPress site goes straight to a new preview, without picking a plan.
								preview: platform === 'wordpress' && ! isWpcom ? '1' : '',
							} )
						);
					}

					if ( hasSite( siteId, siteSlug ) ) {
						return exitToImporter( {
							platform,
							from,
							siteId,
							siteSlug,
							backTo: STEPS.SITE_MIGRATION_IDENTIFY.slug,
						} );
					}

					if ( shouldPickDestination ) {
						return navigate( paths.sitePickerPath( { from, platform, host } ) );
					}

					return navigate( paths.siteCreationPath( { from, platform, host } ) );
				}

				case STEPS.SITE_MIGRATION_CHECK.slug: {
					if ( providedDependencies.action === 'back' ) {
						return returnToAddress();
					}

					// Only an address: the address step looks the source up.
					if ( providedDependencies.action === 'identify' ) {
						setArrivalChecked( false );
						return replace(
							paths.identifyPath( freshQuery( { from: providedDependencies.from, start: 'true' } ) )
						);
					}

					const { action, from } = providedDependencies;
					if ( flowContext.isWPcomSource ) {
						const { hostname, protocol } = getUrlParts( from );
						if ( ! hostname || ( protocol !== 'http:' && protocol !== 'https:' ) ) {
							return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
						}
						if ( action === 'use-as-destination' ) {
							if ( ! copySourceSite || ! canUseAsMigrationDestination( copySourceSite ) ) {
								return;
							}
							clearSavedSourceAddress();
							return navigate(
								paths.identifyPath( {
									siteId: copySourceSite.ID,
									siteSlug: copySourceSite.slug || hostname,
									...freshQuery(),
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
							return browserLocation.assign(
								localizeUrl( 'https://wordpress.com/support/account-recovery/' )
							);
						}
						return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}

					if ( ! from ) {
						return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}
					if ( action === 'select-existing-site' ) {
						return navigate( paths.sitePickerPath( { from, siteId: '', siteSlug: '' } ) );
					}
					if ( hasSite( siteId, siteSlug ) ) {
						return showDestination( siteId, siteSlug, from );
					}
					if ( urlQueryParams.get( 'preview' ) === '1' ) {
						return migrateIntoPreview( from );
					}
					return navigate( paths.plansPath( { from, importIssue: '' } ) );
				}

				case STEPS.IMPORT_LIST.slug: {
					const from = flowContext.from || '';
					if ( providedDependencies.action === 'use_automatic_detection' ) {
						return replace( paths.identifyPath( freshQuery( { from } ) ) );
					}
					const { platform } = providedDependencies;
					if ( platform === 'wordpress' ) {
						return navigate(
							paths.identifyPath( freshQuery( { from, manualPlatform: 'wordpress' } ) )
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
					const { from } = flowContext;
					if ( ! isSiteMove || ! from ) {
						return navigate( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}
					if ( providedDependencies?.action === 'skip_plan' ) {
						return migrateIntoPreview( from );
					}
					const planCartItem = providedDependencies?.cartItems?.[ 0 ];
					if ( ! planCartItem ) {
						return;
					}
					if ( hasSite( siteId, siteSlug ) ) {
						markMoveIntent( { flow: SITE_MIGRATION_FLOW, from, destination: siteId } );
						return goToCheckout( {
							flowName: flowPath,
							stepName: STEPS.UNIFIED_PLANS.slug,
							siteSlug,
							plan: planCartItem.product_slug,
							destination: addQueryArgs(
								{ ...Object.fromEntries( urlQueryParams ), siteId, siteSlug },
								withLocale( `/setup/${ flowPath }/${ STEPS.SITE_MIGRATION_PREPARE.slug }`, locale )
							),
							cancelDestination: addQueryArgs(
								{ ...Object.fromEntries( urlQueryParams ), checkoutExit: 1 },
								withLocale( `/setup/${ flowPath }/${ STEPS.UNIFIED_PLANS.slug }`, locale )
							),
							extraQueryParams: { flow: flowPath },
						} );
					}
					// Checkout creates the site, then returns to set the migration up on it. Checkout supplies
					// the new site's ID, and an empty one from Change would shadow it.
					const flowQuery = Object.fromEntries( urlQueryParams );
					delete flowQuery.siteId;
					delete flowQuery.siteSlug;
					markMoveIntent( { flow: SITE_MIGRATION_FLOW, from, destination: 'new' } );
					return goToUnifiedCheckout( {
						flowName: flowPath,
						plan: planCartItem.product_slug,
						userIsLoggedIn: isLoggedIn,
						// The pending page resolves the literal placeholder from the purchase receipt.
						destination: `${ addQueryArgs(
							flowQuery,
							withLocale( `/setup/${ flowPath }/${ STEPS.SITE_MIGRATION_PREPARE.slug }`, locale )
						) }&siteId=:siteId`,
						// Empty, so plans doesn't pick up a destination chosen earlier in the session.
						cancelDestination: addQueryArgs(
							{ ...flowQuery, siteId: '', siteSlug: '', checkoutExit: 1 },
							withLocale( `/setup/${ flowPath }/${ STEPS.UNIFIED_PLANS.slug }`, locale )
						),
						siteIntent: Onboard.SiteIntent.SiteMigration,
					} );
				}
				case STEPS.SITE_MIGRATION_PREPARE.slug: {
					const result = providedDependencies as SiteMigrationPrepareSubmits;
					if ( result.action === 'site-unavailable' ) {
						return navigate( STEPS.ERROR.slug, { errorReason: 'site_not_created' } );
					}
					// The confirmation explains why an import couldn't start. A WordPress source goes on as a
					// migration.
					if ( result.action === 'import-issue' ) {
						if ( ! flowContext.from ) {
							return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
						}
						const { issue } = result;
						if ( issue === 'unavailable' && result.siteId && result.siteSlug ) {
							return exitToImporter( {
								platform: flowContext.platform,
								from: flowContext.from,
								siteId: result.siteId,
								siteSlug: result.siteSlug,
								backTo: STEPS.SITE_MIGRATION_IDENTIFY.slug,
								replace: true,
							} );
						}
						return replace(
							paths.siteCheckPath( {
								from: flowContext.from,
								platform: issue === 'wordpress' ? 'wordpress' : undefined,
								siteId: result.siteId,
								siteSlug: result.siteSlug,
								isWpcom: false,
								importIssue: issue === 'wordpress' ? '' : issue,
							} )
						);
					}
					if ( result.action === 'preview-unavailable' ) {
						reduxDispatch(
							errorNotice(
								__( 'We couldn’t create a preview site. Choose a plan to move your site.' ),
								{ id: PREVIEW_UNAVAILABLE_NOTICE, displayOnNextPage: true }
							)
						);
						// Back on the confirmation shouldn't try the preview again.
						return replace( paths.plansPath( { from: flowContext.from || '', preview: '' } ) );
					}
					// Without this tab's commitment to the move, ask for it again on the confirmation.
					if ( result.action === 'confirm' ) {
						if ( ! flowContext.from ) {
							return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
						}
						return replace(
							paths.siteCheckPath( {
								from: flowContext.from,
								siteId: result.siteId,
								siteSlug: result.siteSlug,
								isWpcom: false,
							} )
						);
					}
					// Prepare only passes through, so Back shouldn't land on it.
					if ( result.action === 'static-migration' ) {
						return replace(
							paths.staticMigrationProgressPath( {
								from: flowContext.from || '',
								siteId: result.siteId,
								siteSlug: result.siteSlug,
								importSessionId: result.importSessionId,
								isPreview: result.isPreview ? 'true' : '',
								launch: result.launch ? 'true' : '',
							} )
						);
					}
					// The migration is followed in its own flow, which reads everything else from the site and its migration.
					return browserLocation.replace(
						addQueryArgs(
							{
								siteId: result.siteId,
								ref: entryPoint,
								flags: urlQueryParams.get( 'flags' ),
							},
							withLocale(
								`/setup/${ WORDPRESS_MIGRATION_FLOW }/${ STEPS.WORDPRESS_MIGRATION.slug }`,
								locale
							)
						)
					);
				}
				// However the import ended, its site's Overview says so and offers what comes next.
				case STEPS.STATIC_MIGRATION_PROGRESS.slug: {
					return browserLocation.replace(
						dashboardUrl( `/sites/${ siteSlug }`, {
							importSessionId: urlQueryParams.get( 'importSessionId' ),
							from: flowContext.from,
							platform: flowContext.platform,
							// A move that stopped short is named its destination again there, still to launch.
							launch: urlQueryParams.get( 'launch' ) === 'true' || undefined,
						} )
					);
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
								return showDestination( siteId, siteSlug, flowContext.from );
							}
							if ( flowContext.isManualImport ) {
								return exitFlow(
									getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from || '' )
								);
							}

							if ( flowContext.platform !== 'wordpress' ) {
								return exitToImporter( {
									platform: flowContext.platform,
									from: flowContext.from,
									siteId,
									siteSlug,
									backTo: STEPS.PICK_SITE.slug,
								} );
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

					if ( ! flowContext.from || flowContext.platform !== 'wordpress' ) {
						// Without a source, we came from a direct "pick your current platform" link.
						return exitToImporter( {
							platform: flowContext.platform,
							from: flowContext.from,
							siteId,
							siteSlug,
							backTo: STEPS.SITE_MIGRATION_IDENTIFY.slug,
							replace: true,
						} );
					}

					return replace(
						paths.siteCheckPath( {
							from: flowContext.from,
							siteId,
							siteSlug,
							isWpcom: false,
							importIssue: '',
							preview: '',
						} )
					);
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

		// Plans and the picker sit past the confirmation. A static source only reaches the picker on its
		// way to an importer, which isn't a move.
		const isPastConfirmation =
			( isSiteMove && currentStep === STEPS.UNIFIED_PLANS.slug ) ||
			( flowContext.isSelfHostedMigration && currentStep === STEPS.PICK_SITE.slug );
		let goBack;
		if (
			window.history.length > 1 &&
			( currentStep === STEPS.SITE_MIGRATION_IDENTIFY.slug ||
				currentStep === STEPS.IMPORT_LIST.slug ||
				// Opened directly, the confirmation has no address step behind it, so its Back goes there.
				( currentStep === STEPS.SITE_MIGRATION_CHECK.slug && location.key !== 'default' ) ||
				( flowContext.isManualImport &&
					( currentStep === STEPS.PICK_SITE.slug ||
						currentStep === STEPS.SITE_CREATION_STEP.slug ) ) ||
				isPastConfirmation )
		) {
			goBack = () => navigateHistory( -1 );
		} else if ( currentStep === STEPS.SITE_MIGRATION_CHECK.slug ) {
			goBack = returnToAddress;
		} else if ( currentStep === STEPS.IMPORT_LIST.slug ) {
			goBack = () => replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
		} else if ( isPastConfirmation && flowContext.from ) {
			const from = flowContext.from;
			goBack = () => replace( paths.siteCheckPath( { from } ) );
		}
		return { submit, exitFlow, goBack };
	},
};

export default siteMigration;
