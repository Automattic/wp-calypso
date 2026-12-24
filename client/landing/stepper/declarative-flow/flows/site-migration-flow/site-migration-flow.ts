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
	hasFileImporter,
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
	getCurrentUserVisibleSiteCount,
	isUserLoggedIn,
} from 'calypso/state/current-user/selectors';
import { errorNotice } from 'calypso/state/notices/actions';
import { getNotices } from 'calypso/state/notices/selectors';
import { withLocale } from '../../helpers/with-locale';
import { getMoveKind, type MoveKind } from '../../migration/move-kind';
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
	const publicSlugs: string[] = [ STEPS.SITE_MIGRATION_IDENTIFY.slug, STEPS.IMPORT_LIST.slug ];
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
	const { hostname, protocol } = getUrlParts( from || '' );

	return {
		from,
		platform,
		host: query.get( 'host' ) || undefined,
		sourceHostname: protocol === 'http:' || protocol === 'https:' ? hostname : '',
		kind: getMoveKind( query ),
		manualPlatform: query.get( 'manualPlatform' ),
	};
}

// A static site's import needs any paid plan; a migration needs one that installs plugins.
const needsPlan = ( kind: MoveKind | undefined, site: SiteDetails ) =>
	kind === 'static' ? !! site.plan?.is_free : ! canInstallPlugins( site );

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
		const checkSourceEligibility = flowContext.kind === 'wpcom' && !! flowContext.sourceHostname;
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
				renderV2: true,
			},
			'site-migration-identify': {
				destinationSiteUrls,
				// A landing page hands over an address the user already submitted, so check it once on arrival.
				checkOnArrival:
					query.get( 'start' ) === 'true' && ! flowState.get( 'migrationArrivalChecked' ),
			},
			'site-migration-check': {
				copySiteEligibility,
				canUseAsDestination: ! isLoadingSource && canUseAsMigrationDestination( sourceSite ),
				destinationSiteSlug: hasDestination ? siteSlug : undefined,
				destinationSiteUrl: hasDestination ? site?.URL : undefined,
				destinationSiteUrls,
				needsUpgrade: hasDestination && !! site?.plan && needsPlan( flowContext.kind, site ),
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
				...( flowContext.kind === 'static' && {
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
		const isLoggedIn = useSelector( isUserLoggedIn );
		const locale = useLocale();
		const urlQueryParams = useQuery();
		const flowContext = readFlowContext( urlQueryParams );
		const { kind } = flowContext;
		// A whole site moving onto a destination this flow sets up: migrated, or imported.
		const isSiteMove = kind === 'wordpress' || kind === 'static';
		const copySourceSlug =
			currentStep === STEPS.SITE_MIGRATION_CHECK.slug && kind === 'wpcom'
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
		const entryPoint = get( 'flow' )?.entryPoint;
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
		// Trying an import again leaves its error out of history, so Back from the Overview skips it.
		const isRetry = !! urlQueryParams.get( 'importIssue' );
		const moveToDestination = ( destinationId: number, destinationSlug: string, from: string ) => {
			if ( ! site?.plan || isSiteAddress( from, getSiteAddresses( destinationSlug, site ) ) ) {
				return;
			}
			if ( needsPlan( kind, site ) ) {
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
		// Setting up builds a new site, which the customer just confirmed or chose over plans.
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
			// An import carries no address to go back to.
			if ( kind === 'import' ) {
				return replace(
					paths.importListPath( paths.freshQuery( { from: flowContext.from || '' } ) )
				);
			}
			setArrivalChecked( true );
			if ( isSiteAddress( flowContext.from || '', getSiteAddresses( siteSlug, site ) ) ) {
				clearSavedSourceAddress();
				return replace( paths.identifyPath( { from: '', host: '' } ) );
			}
			return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
		};

		const confirmImport = ( platform: ImporterPlatform ) =>
			navigate(
				paths.siteCheckPath( {
					// Drops the address too: importers don't use it, and Substack's would take it as the newsletter's.
					...paths.freshQuery(),
					platform,
					action: 'import',
					isWpcom: false,
				} )
			);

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
						if ( from || flowContext.manualPlatform ) {
							replace( paths.identifyPath( { from: from || '' } ) );
						}
						return navigate( paths.importListPath( paths.freshQuery( { from: from || '' } ) ) );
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
					const isStatic =
						( flowContext.manualPlatform === 'static' || staticSiteImportable ) &&
						canUseStaticSiteImport( platform, from, flowContext.manualPlatform );
					if ( platform === 'wordpress' || isStatic ) {
						return navigate(
							paths.siteCheckPath( {
								from,
								platform,
								host: host ?? '',
								isWpcom: !! isWpcom,
								action: '',
								importIssue: '',
								// A self-hosted WordPress site goes straight to a new preview, without picking a plan.
								preview: ! isStatic && ! isWpcom ? '1' : '',
							} )
						);
					}

					if ( hasFileImporter( platform ) ) {
						return confirmImport( platform );
					}

					return navigate( paths.importListPath( paths.freshQuery( { from } ) ) );
				}

				case STEPS.SITE_MIGRATION_CHECK.slug: {
					if ( providedDependencies.action === 'back' ) {
						return returnToAddress();
					}

					// Only an address: the address step looks the source up.
					if ( providedDependencies.action === 'identify' ) {
						setArrivalChecked( false );
						return replace(
							paths.identifyPath(
								paths.freshQuery( { from: providedDependencies.from, start: 'true' } )
							)
						);
					}

					const { action, from } = providedDependencies;
					if ( kind === 'wpcom' ) {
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
									...paths.freshQuery(),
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

					if ( ! from && kind !== 'import' ) {
						return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
					}
					if ( action === 'migrate-wordpress' || action === 'rebuild' ) {
						const isRebuild = action === 'rebuild';
						return navigate(
							paths.siteCheckPath( {
								from,
								platform: providedDependencies.platform,
								manualPlatform: isRebuild ? 'static' : '',
								importIssue: '',
								preview: isRebuild ? '' : '1',
							} )
						);
					}
					if ( action === 'select-existing-site' ) {
						return navigate( paths.sitePickerPath( { from, siteId: '', siteSlug: '' } ) );
					}
					if ( kind === 'import' ) {
						const { platform, host } = flowContext;
						if ( hasSite( siteId, siteSlug ) ) {
							return exitFlow( getFullImporterUrl( platform, siteSlug, from ) );
						}
						return navigate( paths.siteCreationPath( { from, platform, host, action: 'import' } ) );
					}
					if ( hasSite( siteId, siteSlug ) ) {
						return moveToDestination( siteId, siteSlug, from );
					}
					if ( urlQueryParams.get( 'preview' ) === '1' ) {
						return migrateIntoPreview( from );
					}
					return navigate( paths.plansPath( { from, importIssue: '' } ) );
				}

				case STEPS.IMPORT_LIST.slug: {
					const from = flowContext.from || '';
					const { platform, manualPlatform } = providedDependencies;
					if ( manualPlatform ) {
						return navigate( paths.identifyPath( paths.freshQuery( { from, manualPlatform } ) ) );
					}
					return confirmImport( platform );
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
					// The confirmation explains why an import couldn't start.
					if ( result.action === 'import-issue' ) {
						if ( ! flowContext.from ) {
							return replace( STEPS.SITE_MIGRATION_IDENTIFY.slug );
						}
						const { issue } = result;
						// Someone who chose a static copy tries it again rather than getting an importer.
						if (
							issue === 'unavailable' &&
							flowContext.manualPlatform !== 'static' &&
							result.siteId &&
							result.siteSlug
						) {
							const { platform, from } = flowContext;
							return exitFlow(
								isPlatformImportable( platform )
									? getFullImporterUrl( platform, result.siteSlug, from )
									: paths.siteSetupImportListPath( {
											siteId: result.siteId,
											siteSlug: result.siteSlug,
											from,
											origin: STEPS.SITE_MIGRATION_IDENTIFY.slug,
											backToFlow: `/${ flowPath }/${ STEPS.SITE_MIGRATION_IDENTIFY.slug }`,
										} ),
								true
							);
						}
						return replace(
							paths.siteCheckPath( {
								from: flowContext.from,
								siteId: result.siteId,
								siteSlug: result.siteSlug,
								isWpcom: false,
								importIssue: issue,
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
							// The picker is a detour from the confirmation, so it doesn't stay in history. A new
							// destination starts a new import.
							return replace(
								paths.siteCheckPath( {
									from: flowContext.from || '',
									siteId,
									siteSlug,
									isWpcom: false,
									importIssue: '',
									preview: '',
								} )
							);
						}
						case 'create-site': {
							return replace(
								paths.siteCheckPath( { from: flowContext.from || '', isWpcom: false } )
							);
						}
					}
				}

				case STEPS.SITE_CREATION_STEP.slug: {
					return replace( STEPS.PROCESSING.slug );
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
					return exitFlow(
						getFullImporterUrl( flowContext.platform, siteSlug, flowContext.from || '' ),
						true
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

		// Plans and the picker sit past the confirmation.
		const isPastConfirmation =
			( isSiteMove && currentStep === STEPS.UNIFIED_PLANS.slug ) ||
			currentStep === STEPS.PICK_SITE.slug;
		let goBack;
		if (
			window.history.length > 1 &&
			( currentStep === STEPS.SITE_MIGRATION_IDENTIFY.slug ||
				currentStep === STEPS.IMPORT_LIST.slug ||
				// Opened directly, the confirmation has no address step behind it, so its Back goes there.
				( currentStep === STEPS.SITE_MIGRATION_CHECK.slug && location.key !== 'default' ) ||
				currentStep === STEPS.SITE_CREATION_STEP.slug ||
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
