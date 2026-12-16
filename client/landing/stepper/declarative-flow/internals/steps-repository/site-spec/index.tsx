import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { normalizeNewSiteResponse } from '@automattic/data-stores/src/site/utils';
import { Step } from '@automattic/onboarding';
import { useDispatch } from '@wordpress/data';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import {
	AUTOMATTICIAN_CHECK_DEADLINE_MS,
	DESIGN_PICKER_QUERY_ARG,
	useDesignCandidatesEnabled,
} from 'calypso/landing/stepper/hooks/use-design-candidates-enabled';
import { usePreviewBuildEnabled } from 'calypso/landing/stepper/hooks/use-preview-build-enabled';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import {
	applyBlueprintSpec,
	BLUEPRINT_SIMPLE_IMPORT_QUERY_PARAM,
	getBlueprintArchiveSiteIdentifier,
	getSimpleSiteEditorUrl,
	getSiteAdminUrl,
	getSiteEditorUrl,
	getSpecMetaFromQuery,
	isPrefillComplete,
	lookupBlueprintArchive,
	isBlueprintCustomThemeBuild,
	logBlueprintArchiveEvent,
	startBlueprintArchiveImport,
	startBlueprintSimpleImport,
	waitForAtomicTransferComplete,
	waitForBlueprintImportComplete,
} from 'calypso/landing/stepper/utils/blueprint-archive-import';
import {
	getBuildWowGraph,
	getBuildWowSiteIdentifier,
	isBuildWowRunForSite,
	isPreviewBuildStarted,
	logBuildWowEvent,
	getDesignCandidate,
	rememberBuildWowInterview,
	requestBuildWowSite,
	requestPreviewBuild,
} from 'calypso/landing/stepper/utils/build-wow';
import {
	isExampleRunsEnabled,
	parseExampleRunEntry,
} from 'calypso/landing/stepper/utils/example-run-entry';
import { readStarterHandoff } from 'calypso/landing/stepper/utils/starter-handoff';
import {
	getWowFunnelDest,
	getWowFunnelHandoffUrl,
	getWowFunnelSlug,
	isKnownWowFunnel,
	waitForWowFunnelReady,
} from 'calypso/landing/stepper/utils/wow-funnel';
import { logToLogstash } from 'calypso/lib/logstash';
import { useSiteSpec } from 'calypso/lib/site-spec';
import {
	getBlueprintSiteSpecConfig,
	getBuildWowSiteSpecConfig,
	getCiabSiteSpecConfig,
	getEarlyProvisionSiteSpecConfig,
	type SiteSpecConfig,
} from 'calypso/lib/site-spec/utils';
import wpcom from 'calypso/lib/wp';
import { getSiteGenerationUrl } from '../site-generation/editor-url';
import { buildEarlyProvisionDestination } from './early-provisioning';
import ExampleRunStep from './example-run';
import type { Step as StepType } from '../../types';
import type { RawNewSiteSuccessResponse } from '@automattic/data-stores';
import './style.scss';

const StarterBuild = lazy( () => import( './starter-build' ) );

// How long the Simple build waits for the blueprint lookup before it runs the interview
// regardless. The lookup is one small GET; the interview must not hang on it.
const LOOKUP_TIMEOUT_MS = 8000;

function SiteSpecContainer( {
	siteSpecConfig,
	onMessage,
	onSpecConfirm,
}: {
	siteSpecConfig?: SiteSpecConfig;
	onMessage?: ( message: unknown ) => void;
	onSpecConfirm?: ( specData: unknown ) => void | Promise< void >;
} ) {
	useSiteSpec( { siteSpecConfig, onMessage, onSpecConfirm } );

	return <div id="site-spec-container" className="site-spec-step__container" />;
}

function getSpecId( specData: unknown ): string {
	if ( typeof specData === 'string' ) {
		return specData;
	}

	if ( ! specData || typeof specData !== 'object' ) {
		return '';
	}

	const specRecord = specData as {
		data?: unknown;
		detail?: unknown;
		session_id?: unknown;
		sessionId?: unknown;
		spec_id?: unknown;
		specId?: unknown;
	};
	const specId =
		specRecord.session_id ?? specRecord.sessionId ?? specRecord.spec_id ?? specRecord.specId;

	if ( typeof specId === 'string' ) {
		return specId;
	}

	return getSpecId( specRecord.data ) || getSpecId( specRecord.detail );
}

type ActiveFlow = 'build-wow' | 'early-provision' | 'ciab' | 'default';

function getActiveFlow( {
	shouldBuildWow,
	shouldProvisionAtomicSite,
	isCiab,
}: {
	shouldBuildWow: boolean;
	shouldProvisionAtomicSite: boolean;
	isCiab: boolean;
} ): ActiveFlow {
	if ( shouldBuildWow ) {
		return 'build-wow';
	}
	if ( shouldProvisionAtomicSite ) {
		return 'early-provision';
	}
	if ( isCiab ) {
		return 'ciab';
	}
	return 'default';
}

function logEarlyProvisionEvent(
	type: string,
	properties: Record< string, unknown > = {},
	blogId?: number
): void {
	void logToLogstash( {
		feature: 'calypso_client',
		message: 'AI Site Builder early WPCOM Atomic provisioning',
		severity: 'debug',
		...( blogId ? { blog_id: blogId } : {} ),
		properties: {
			type: `ai_site_builder_early_wpcom_atomic_${ type }`,
			...properties,
		},
	} ).catch( () => {} );
}

const OrdinarySiteSpec: StepType = function OrdinarySiteSpec( { navigation } ) {
	const translate = useTranslate();
	const queryParams = useQuery();
	const querySource = queryParams.get( 'source' );
	const isCiab = !! querySource && querySource.startsWith( 'ciab-' );
	const shouldEarlyProvisionSite = queryParams.get( 'early_provision_site' ) === '1';
	const shouldProvisionAtomicSite =
		shouldEarlyProvisionSite || queryParams.get( 'provision_target' ) === 'wpcom-atomic';
	const shouldBuildWow = queryParams.get( 'build_wow' ) === '1';
	const activeFlow = getActiveFlow( { shouldBuildWow, shouldProvisionAtomicSite, isCiab } );
	const atomicProvisionSpecId = shouldProvisionAtomicSite
		? ( queryParams.get( 'spec_id' ) ?? '' )
		: '';
	// Read once, on arrival: the interview below leaves its own mark, which must not turn a
	// spec this page was not sent into one it confirms.
	const [ isBuildWowRun ] = useState(
		() =>
			shouldBuildWow &&
			isBuildWowRunForSite( {
				siteSlug: queryParams.get( 'siteSlug' ),
				siteId: queryParams.get( 'siteId' ),
			} )
	);
	// A spec carried on the URL is confirmed on arrival, so it is only honoured on a run
	// this browser started; otherwise the customer gets the interview and confirms in it.
	const buildWowSpecId = isBuildWowRun ? ( queryParams.get( 'spec_id' ) ?? '' ) : '';
	const buildWowSiteIdentifier = getBuildWowSiteIdentifier( {
		siteSlug: queryParams.get( 'siteSlug' ),
		siteId: queryParams.get( 'siteId' ),
	} );
	// With no site given, the spec builds on a new preview site, which only some users may do.
	const previewBuild = usePreviewBuildEnabled( shouldBuildWow && ! buildWowSiteIdentifier );
	const isPreviewBuildEnabled = previewBuild.isEnabled;
	// An Automattician gets the design picker on every build-wow run while the flag is off.
	// `?design_picker=0` turns it off for one run. A carried spec with a picked design starts the
	// build with no interview, so the step waits for the answer and does not drop the pick.
	const hasCarriedPick =
		!! buildWowSpecId && !! getDesignCandidate( queryParams.get( 'design_candidate' ) );
	const designCandidates = useDesignCandidatesEnabled(
		shouldBuildWow && queryParams.get( DESIGN_PICKER_QUERY_ARG ) !== '0',
		hasCarriedPick ? undefined : AUTOMATTICIAN_CHECK_DEADLINE_MS
	);

	const ciabSiteCreationPromiseRef = useRef< Promise< number | null > | null >( null );
	// A Simple-site blueprint build: the Playground import on the site itself, no Atomic
	// transfer, and a hand-off to the site's own wp-admin. Everything else about the run — the
	// blueprint-aware interview, the wait on the processing screen, the spec apply — is shared.
	const isSimpleImport = queryParams.get( BLUEPRINT_SIMPLE_IMPORT_QUERY_PARAM ) === '1';
	const shouldImportBlueprint =
		queryParams.get( 'blueprint_archive_import' ) === '1' || isSimpleImport;
	// A wow-funnel run already started the import server-side, before checkout. This page still
	// waits on it and hands over, but must not start a second one.
	// An unregistered slug is not a funnel run: the server never enrolled the blog, so nothing
	// started a build. Dropping it here makes this an ordinary blueprint-archive run, which does
	// start (and wait on) its own import, rather than one that waits for work nobody queued.
	const requestedWowFunnelSlug = getWowFunnelSlug( queryParams );
	const wowFunnelSlug = isKnownWowFunnel( requestedWowFunnelSlug ) ? requestedWowFunnelSlug : null;
	const wowFunnelDest = getWowFunnelDest( queryParams, wowFunnelSlug );
	const isWowFunnelRun = !! wowFunnelSlug;
	const blueprintArchiveSlug = queryParams.get( 'blueprint_slug' ) ?? '';
	// build=custom-theme: a plugins-only blueprint. The site is built the blueprint way, then the
	// confirmed spec goes to the build-wow generator instead of being applied to the restored site.
	const isCustomThemeBuild = shouldImportBlueprint && isBlueprintCustomThemeBuild( queryParams );
	const blueprintArchiveSiteIdentifier = getBlueprintArchiveSiteIdentifier( {
		siteSlug: queryParams.get( 'siteSlug' ),
		siteId: queryParams.get( 'siteId' ),
	} );
	const messageCountRef = useRef( 0 );
	const isSubmittingRef = useRef( false );
	const blueprintImportStartedRef = useRef( false );
	// A Simple build whose partner hand-off settled everything the blueprint's interview
	// would ask has no interview: the import confirms the spec itself and this page only
	// waits and hands over. Null until the blueprint lookup has said which it is, so the
	// interview widget never mounts on a run that will not use it.
	// Undecided only on a run the kickoff below will actually start; any other Simple run
	// (a funnel hand-off, a missing slug or site) mounts the interview as it always has.
	const [ isPartnerSpecRun, setIsPartnerSpecRun ] = useState< boolean | null >(
		isSimpleImport &&
			shouldImportBlueprint &&
			! isWowFunnelRun &&
			blueprintArchiveSlug &&
			blueprintArchiveSiteIdentifier
			? null
			: false
	);
	const { setPendingAction } = useDispatch( ONBOARD_STORE );
	const { setSiteSetupError } = useDispatch( SITE_STORE );
	// Held in a ref so the spec-confirm callback stays referentially stable: the flow hands
	// down a fresh submit() on every render, and useSiteSpec re-initialises the widget
	// whenever its handlers change identity.
	const submitRef = useRef( navigation.submit );
	submitRef.current = navigation.submit;

	// A build-wow run that cannot continue hands the customer to the error step rather than
	// leaving them on a spec page whose confirm button silently does nothing.
	const failBuildWow = useCallback(
		( error: string, message: string ) => {
			setSiteSetupError( error, message );
			submitRef.current?.( { buildWowError: error } );
		},
		[ setSiteSetupError ]
	);

	const handleCiabMessage = useCallback( () => {
		messageCountRef.current += 1;
		if ( messageCountRef.current !== 1 ) {
			return;
		}
		ciabSiteCreationPromiseRef.current = ( async () => {
			try {
				const response = ( await wpcom.req.post(
					{
						path: '/sites/new',
						apiVersion: '1.1',
					},
					{},
					{
						client_id: config( 'wpcom_signup_id' ),
						client_secret: config( 'wpcom_signup_key' ),
						garden_name: 'commerce',
						garden_partner_name: 'woo',
						blog_title: '',
						blog_name: '',
						options: {
							site_creation_flow: 'ai-site-builder',
							trigger_backend_build: false,
						},
					}
				) ) as RawNewSiteSuccessResponse;

				return normalizeNewSiteResponse( response ).blog_details.blogid;
			} catch ( error ) {
				// eslint-disable-next-line no-console
				console.error( 'Failed to create garden site:', error );
				return null;
			}
		} )();
	}, [] );

	const handleCiabSpecConfirm = useCallback( async ( specData: unknown ) => {
		if ( isSubmittingRef.current ) {
			return;
		}

		isSubmittingRef.current = true;

		const specId = getSpecId( specData );
		const blogId = ciabSiteCreationPromiseRef.current
			? await ciabSiteCreationPromiseRef.current
			: null;

		let url = `/setup/ai-site-builder/?create_garden_site=1&trigger_backend_build=0&spec_id=${ encodeURIComponent(
			specId
		) }`;
		if ( blogId ) {
			url += `&early_created_site=${ encodeURIComponent( blogId ) }`;
		}

		browserLocation.assign( url );
	}, [] );

	const handleEarlyProvisionSpecConfirm = useCallback(
		( specData: unknown ) => {
			if ( isSubmittingRef.current ) {
				return;
			}

			isSubmittingRef.current = true;

			const specId = getSpecId( specData );
			if ( ! specId ) {
				// eslint-disable-next-line no-console
				console.error( 'Failed to continue site provisioning: missing site spec session ID.' );
				isSubmittingRef.current = false;
				return;
			}

			const source = queryParams.get( 'source' );
			const destination = buildEarlyProvisionDestination( {
				specId,
				source,
			} );

			logEarlyProvisionEvent( 'spec_confirm_redirect', {
				spec_id: specId,
				destination_path: '/setup/ai-site-builder/',
			} );
			browserLocation.assign( destination );
		},
		[ queryParams ]
	);

	const handleBuildWowSpecConfirm = useCallback(
		async ( specData: unknown ) => {
			if ( isSubmittingRef.current ) {
				return;
			}

			isSubmittingRef.current = true;

			const specId = getSpecId( specData );
			if ( ! specId ) {
				logBuildWowEvent( 'spec_confirm_missing_spec', {
					site_identifier: buildWowSiteIdentifier,
				} );
				failBuildWow( 'build_wow_missing_spec', 'The site spec session ID is missing.' );
				return;
			}

			if ( ! buildWowSiteIdentifier && ! isPreviewBuildEnabled ) {
				logBuildWowEvent( 'spec_confirm_missing_site', { spec_id: specId } );
				failBuildWow( 'build_wow_missing_site', 'No target site was given for the build.' );
				return;
			}

			const specConfirmStartTime = Date.now();
			const elapsedMs = () => Date.now() - specConfirmStartTime;
			let responseBlogId: number | undefined;
			// The design the user picked in the site-spec widget, only while the picker is on. The
			// server builds a picked design on the DSL graph when it can continue it, and designs
			// the site again when it cannot (for example after the design expired), so the graph
			// stays the one asked for and a retry can send the same pick.
			const designCandidate = designCandidates.isEnabled
				? getDesignCandidate(
						( specData as { designCandidateId?: unknown } | null )?.designCandidateId
					)
				: undefined;
			const graph = getBuildWowGraph( queryParams );

			try {
				logBuildWowEvent( 'spec_confirm_request_start', {
					spec_id: specId,
					site_identifier: buildWowSiteIdentifier,
					graph: graph ?? null,
					design_candidate: designCandidate ?? null,
				} );

				const ref = queryParams.get( 'ref' );
				const source = queryParams.get( 'source' );

				if ( ! buildWowSiteIdentifier ) {
					const response = await requestPreviewBuild( specId, graph, designCandidate );
					responseBlogId = response.blog_id;
					const destination = isPreviewBuildStarted( response )
						? getSiteGenerationUrl( {
								siteId: response.blog_id,
								siteSlug: response.site_slug,
								specId,
								ref,
								source,
								graph,
								designCandidate,
								preview: true,
							} )
						: null;

					logBuildWowEvent(
						'spec_confirm_response',
						{
							spec_id: specId,
							site_identifier: response.site_slug ?? null,
							elapsed_ms: elapsedMs(),
							build_status: response.state,
						},
						response.blog_id
					);

					if ( ! destination ) {
						throw new Error( response.reason_code || 'The build could not be started.' );
					}

					logBuildWowEvent(
						'site_generation_redirect',
						{
							spec_id: specId,
							site_identifier: response.site_slug ?? null,
							elapsed_ms: elapsedMs(),
						},
						response.blog_id
					);
					browserLocation.replace( destination );
					return;
				}

				const response = await requestBuildWowSite(
					buildWowSiteIdentifier,
					specId,
					graph,
					undefined,
					designCandidate
				);
				responseBlogId = response.blog_id;

				logBuildWowEvent(
					'spec_confirm_response',
					{
						spec_id: specId,
						site_identifier: buildWowSiteIdentifier,
						elapsed_ms: elapsedMs(),
						atomic_ready_for_editor: response.atomic?.ready_for_editor,
						remote_option_ready: response.remote_option_ready,
						is_atomic: response.atomic?.is_atomic,
						is_transfer_active: response.atomic?.is_transfer_active,
						build_status: response.build?.status,
					},
					response.blog_id
				);

				logBuildWowEvent(
					'site_generation_redirect',
					{
						spec_id: specId,
						site_identifier: buildWowSiteIdentifier,
						elapsed_ms: elapsedMs(),
					},
					responseBlogId
				);
				browserLocation.assign(
					addQueryArgs( '/setup/ai-site-builder-spec/site-generation', {
						build_wow: '1',
						...( response.blog_id ? { siteId: response.blog_id } : {} ),
						siteSlug: buildWowSiteIdentifier,
						specId,
						...( ref ? { ref } : {} ),
						...( source ? { source } : {} ),
						...( graph ? { graph } : {} ),
						...( designCandidate ? { designCandidate } : {} ),
					} )
				);
			} catch ( error ) {
				const message = error instanceof Error ? error.message : String( error );
				logBuildWowEvent(
					'spec_confirm_error',
					{
						spec_id: specId,
						site_identifier: buildWowSiteIdentifier,
						elapsed_ms: elapsedMs(),
						error: message,
					},
					responseBlogId
				);
				failBuildWow( 'build_wow_request_failed', message );
			}
		},
		[
			buildWowSiteIdentifier,
			failBuildWow,
			isPreviewBuildEnabled,
			queryParams,
			designCandidates.isEnabled,
		]
	);

	// Without a target site nothing can be built, so there is no point loading the widget
	// and letting the customer finish an interview that cannot be confirmed.
	const isBuildWowMissingSite =
		activeFlow === 'build-wow' &&
		! buildWowSiteIdentifier &&
		! previewBuild.isLoading &&
		! isPreviewBuildEnabled;

	useEffect( () => {
		if ( isBuildWowMissingSite ) {
			logBuildWowEvent( 'spec_page_missing_site' );
			failBuildWow( 'build_wow_missing_site', 'No target site was given for the build.' );
		}
	}, [ isBuildWowMissingSite, failBuildWow ] );

	// The interview is the customer's own act, so a spec it confirms and hands back here
	// is honoured even though the signup marks are gone by then.
	useEffect( () => {
		if ( activeFlow === 'build-wow' && ! buildWowSpecId && buildWowSiteIdentifier ) {
			rememberBuildWowInterview( buildWowSiteIdentifier );
		}
	}, [ activeFlow, buildWowSpecId, buildWowSiteIdentifier ] );

	useEffect( () => {
		if (
			activeFlow === 'build-wow' &&
			! previewBuild.isLoading &&
			! isBuildWowMissingSite &&
			! isBuildWowRun
		) {
			logBuildWowEvent( 'spec_page_unmarked_arrival', {
				site_identifier: buildWowSiteIdentifier,
				has_spec_id: !! queryParams.get( 'spec_id' ),
			} );
		}
	}, [
		activeFlow,
		buildWowSiteIdentifier,
		isBuildWowMissingSite,
		isBuildWowRun,
		previewBuild.isLoading,
		queryParams,
	] );

	// Start the Atomic transfer while the customer is still in the interview, so the build
	// doesn't wait on it after confirm. Entries that skipped the post-checkout chooser (the
	// sites dashboard's "Create with AI") have not asked for it yet. A failure is left to
	// the confirm request, which asks again and routes its error. Only on a run this
	// browser started: the transfer re-tags the site, so a link must not start it.
	const hasStartedBuildWowTransferRef = useRef( false );
	useEffect( () => {
		if (
			activeFlow !== 'build-wow' ||
			! isBuildWowRun ||
			buildWowSpecId ||
			! buildWowSiteIdentifier ||
			hasStartedBuildWowTransferRef.current
		) {
			return;
		}
		hasStartedBuildWowTransferRef.current = true;

		requestBuildWowSite( buildWowSiteIdentifier )
			.then( () => {
				logBuildWowEvent( 'spec_page_start_success', {
					site_identifier: buildWowSiteIdentifier,
				} );
			} )
			.catch( ( error ) => {
				logBuildWowEvent( 'spec_page_start_error', {
					site_identifier: buildWowSiteIdentifier,
					error: error instanceof Error ? error.message : String( error ),
				} );
			} );
	}, [ activeFlow, isBuildWowRun, buildWowSpecId, buildWowSiteIdentifier ] );

	useEffect( () => {
		if (
			activeFlow === 'build-wow' &&
			buildWowSpecId &&
			buildWowSiteIdentifier &&
			! designCandidates.isLoading
		) {
			// The widget's build URL carries the design the user picked.
			handleBuildWowSpecConfirm( {
				spec_id: buildWowSpecId,
				designCandidateId: queryParams.get( 'design_candidate' ) ?? undefined,
			} );
		} else if ( activeFlow === 'early-provision' && atomicProvisionSpecId ) {
			handleEarlyProvisionSpecConfirm( { spec_id: atomicProvisionSpecId } );
		}
	}, [
		activeFlow,
		buildWowSpecId,
		buildWowSiteIdentifier,
		atomicProvisionSpecId,
		handleBuildWowSpecConfirm,
		handleEarlyProvisionSpecConfirm,
		queryParams,
		designCandidates.isLoading,
	] );

	// Blueprint archive import: the transfer-to-Atomic + archive restore runs in
	// the background (kicked off on mount below, or before checkout for a funnel
	// run). Confirming the spec is the end of this page's job, so the wait moves off
	// it: the customer goes straight to the flow's processing step — Calypso's
	// standard waiting screen — and the poll runs there as its pending action.
	const handleBlueprintArchiveSpecConfirm = useCallback(
		( specData: unknown ) => {
			if ( isSubmittingRef.current ) {
				return;
			}

			if ( ! blueprintArchiveSiteIdentifier ) {
				// eslint-disable-next-line no-console
				console.error( 'Failed to finish blueprint import: missing target site.' );
				return;
			}

			isSubmittingRef.current = true;

			// Read here, not inside the pending action: the confirmed spec arrives with this
			// page's message and the wait only needs the id it carries.
			const specId = getSpecId( specData );

			setPendingAction( async () => {
				try {
					logBlueprintArchiveEvent( 'spec_confirm_poll_start', {
						site_identifier: blueprintArchiveSiteIdentifier,
					} );

					// As a funnel interstitial this step owns the funnel's readiness wait, so it
					// goes through the shared helper — one definition of "ready" per funnel, and one
					// timeout. Outside a funnel this is a plain blueprint-archive run, which keeps
					// its own unbounded waits. A Simple build has no transfer to wait for: the
					// import record is the whole story.
					if ( wowFunnelSlug ) {
						await waitForWowFunnelReady( {
							funnelSlug: wowFunnelSlug,
							siteIdentifier: blueprintArchiveSiteIdentifier,
						} );
					} else if ( isSimpleImport ) {
						await waitForBlueprintImportComplete( blueprintArchiveSiteIdentifier );
					} else {
						await waitForAtomicTransferComplete( blueprintArchiveSiteIdentifier );
						await waitForBlueprintImportComplete( blueprintArchiveSiteIdentifier );
					}

					// The custom-theme fork: the restore only put the blueprint's plugins in place, so
					// the spec is not applied to it — it goes to the generator, which builds the
					// theme and pages over the blueprint's stock theme. Only once the restore is
					// done, for the same reason as the apply below. The build's own progress screen
					// takes over from here, so this hands back its URL rather than the editor's.
					if ( isCustomThemeBuild ) {
						if ( ! specId ) {
							throw new Error( 'Missing confirmed Site Spec ID.' );
						}

						const response = await requestBuildWowSite(
							blueprintArchiveSiteIdentifier,
							specId,
							getBuildWowGraph( queryParams ),
							blueprintArchiveSlug
						);
						logBlueprintArchiveEvent( 'redirect_site_generation', {
							site_identifier: blueprintArchiveSiteIdentifier,
							build_status: response.build?.status,
						} );

						const ref = queryParams.get( 'ref' );
						return {
							redirectTo: addQueryArgs( '/setup/ai-site-builder-spec/site-generation', {
								build_wow: '1',
								...( response.blog_id ? { siteId: response.blog_id } : {} ),
								siteSlug: blueprintArchiveSiteIdentifier,
								specId,
								...( ref ? { ref } : {} ),
							} ),
						};
					}

					// Only once the restore is done: it replaces the site's options
					// wholesale, so a spec applied earlier would be overwritten.
					// Never blocks the hand-off — applyBlueprintSpec() resolves either way.
					const { applied, adminUrl } = await applyBlueprintSpec(
						blueprintArchiveSiteIdentifier,
						specId,
						blueprintArchiveSlug
					);
					logBlueprintArchiveEvent( 'apply_spec_done', {
						site_identifier: blueprintArchiveSiteIdentifier,
						applied,
						has_spec_id: Boolean( specId ),
					} );

					// Resolved after the wait either way, so the URL names the site that now exists.
					// The apply response already carries the site's admin base, so handing it over
					// saves a /sites/<id> round trip here — on the one path where the customer is
					// watching a spinner. Null on an older wpcom, or when the apply failed, in which
					// case the helper fetches it as before.
					//
					// A Simple site is reached directly: its wp-admin is WordPress.com, so the
					// customer is already signed in, and the Atomic SSO hop would point at a host
					// the site does not have.
					let siteEditorUrl: string;
					if ( wowFunnelSlug ) {
						siteEditorUrl = await getWowFunnelHandoffUrl( {
							dest: wowFunnelDest,
							siteIdentifier: blueprintArchiveSiteIdentifier,
							adminUrl,
						} );
					} else if ( isSimpleImport ) {
						siteEditorUrl = getSimpleSiteEditorUrl(
							adminUrl ?? ( await getSiteAdminUrl( blueprintArchiveSiteIdentifier ) )
						);
					} else {
						siteEditorUrl = getSiteEditorUrl(
							adminUrl ?? ( await getSiteAdminUrl( blueprintArchiveSiteIdentifier ) ),
							{ canvasEdit: applied }
						);
					}

					logBlueprintArchiveEvent( 'redirect_site_editor', {
						site_identifier: blueprintArchiveSiteIdentifier,
					} );

					// Handed back rather than navigated to here, so the loading screen stays up
					// until the browser actually leaves — the flow performs the redirect.
					return { redirectTo: siteEditorUrl };
				} catch ( error ) {
					logBlueprintArchiveEvent( 'spec_confirm_error', {
						site_identifier: blueprintArchiveSiteIdentifier,
						error: error instanceof Error ? error.message : String( error ),
					} );
					// eslint-disable-next-line no-console
					console.error( 'Failed to finish blueprint import:', error );
					// Rethrown for the processing step to report: retrying here is no longer an
					// option once the spec widget has been navigated away from.
					throw error;
				}
			} );

			submitRef.current?.();
		},
		[
			blueprintArchiveSiteIdentifier,
			blueprintArchiveSlug,
			wowFunnelSlug,
			wowFunnelDest,
			isCustomThemeBuild,
			isSimpleImport,
			queryParams,
			setPendingAction,
		]
	);

	// Kick off the background transfer + blueprint-archive import as soon as the
	// spec page mounts, so it runs while the user reviews the spec. A funnel run skips this:
	// its build started before checkout and is likely finished by now, so the waits below are
	// all this page needs to do.
	useEffect( () => {
		if (
			! shouldImportBlueprint ||
			isWowFunnelRun ||
			! blueprintArchiveSlug ||
			! blueprintArchiveSiteIdentifier ||
			blueprintImportStartedRef.current
		) {
			return;
		}

		blueprintImportStartedRef.current = true;

		logBlueprintArchiveEvent( 'start_request', {
			site_identifier: blueprintArchiveSiteIdentifier,
			simple: isSimpleImport,
		} );

		// A Simple build runs the Playground import on the site itself; the archive restore
		// converts the site to Atomic, which a Simple build must never do.
		const siteId = Number( queryParams.get( 'siteId' ) ) || null;
		const specMeta = getSpecMetaFromQuery( queryParams );

		// Whether the partner's hand-off already settled the whole spec. If it did, the
		// import is asked to confirm it, and once the import is under way this page waits
		// on it and hands over, the way a confirmed brief would, with nothing to ask.
		const startSimpleBuild = async () => {
			// A lookup that fails, or does not answer in time, means an interview, as before:
			// the interview is never gated on this call for longer than a few seconds.
			let partnerSpec = false;
			try {
				const { prefill } = await Promise.race( [
					lookupBlueprintArchive( blueprintArchiveSlug, { target: 'simple' } ),
					new Promise< never >( ( _, reject ) =>
						setTimeout( () => reject( new Error( 'lookup timed out' ) ), LOOKUP_TIMEOUT_MS )
					),
				] );
				partnerSpec = isPrefillComplete( prefill, specMeta );
			} catch {
				// Interview.
			}
			setIsPartnerSpecRun( partnerSpec );

			let started;
			try {
				started = await startBlueprintSimpleImport(
					blueprintArchiveSiteIdentifier,
					blueprintArchiveSlug,
					siteId,
					specMeta,
					{ applySpec: partnerSpec }
				);
			} catch ( error ) {
				// Nothing is going to apply the spec now. The interview is the way forward
				// that reports the failure to the customer (its wait on the import ends on
				// the error step), rather than a loading screen with no way out.
				setIsPartnerSpecRun( false );
				throw error;
			}

			if ( partnerSpec ) {
				setPendingAction( async () => {
					try {
						await waitForBlueprintImportComplete( blueprintArchiveSiteIdentifier );
						const siteEditorUrl = getSimpleSiteEditorUrl(
							await getSiteAdminUrl( blueprintArchiveSiteIdentifier )
						);
						logBlueprintArchiveEvent( 'redirect_site_editor', {
							site_identifier: blueprintArchiveSiteIdentifier,
							partner_spec: true,
						} );
						return { redirectTo: siteEditorUrl };
					} catch ( error ) {
						logBlueprintArchiveEvent( 'partner_spec_error', {
							site_identifier: blueprintArchiveSiteIdentifier,
							error: error instanceof Error ? error.message : String( error ),
						} );
						// Rethrown for the processing step to report.
						throw error;
					}
				} );
				submitRef.current?.();
			}

			return started;
		};

		const start = isSimpleImport
			? startSimpleBuild()
			: startBlueprintArchiveImport( blueprintArchiveSiteIdentifier, blueprintArchiveSlug );

		start
			.then( () => {
				logBlueprintArchiveEvent( 'start_success', {
					site_identifier: blueprintArchiveSiteIdentifier,
				} );
			} )
			.catch( ( error ) => {
				logBlueprintArchiveEvent( 'start_error', {
					site_identifier: blueprintArchiveSiteIdentifier,
					error: error instanceof Error ? error.message : String( error ),
				} );
			} );
	}, [
		shouldImportBlueprint,
		isWowFunnelRun,
		isSimpleImport,
		blueprintArchiveSlug,
		blueprintArchiveSiteIdentifier,
		queryParams,
		setPendingAction,
	] );

	let siteSpecStep = <SiteSpecContainer />;
	if ( activeFlow === 'build-wow' && ( buildWowSpecId || isBuildWowMissingSite ) ) {
		// A spec carried from entry is confirmed on arrival and leaves this page on its own,
		// so the interview widget would only flash (and open a fresh spec session) before
		// the redirect.
		siteSpecStep = <Step.Loading />;
	} else if (
		activeFlow === 'build-wow' &&
		( designCandidates.isLoading || previewBuild.isLoading )
	) {
		// The widget reads its config once, so it waits for the Automattician checks.
		siteSpecStep = <Step.Loading />;
	} else if ( activeFlow === 'build-wow' ) {
		siteSpecStep = (
			<SiteSpecContainer
				siteSpecConfig={ getBuildWowSiteSpecConfig( {
					siteSlug: queryParams.get( 'siteSlug' ),
					siteId: queryParams.get( 'siteId' ),
					ref: queryParams.get( 'ref' ),
					source: querySource,
					graph: getBuildWowGraph( queryParams ),
					designPicker: designCandidates.isEnabled,
				} ) }
				onSpecConfirm={ handleBuildWowSpecConfirm }
			/>
		);
	} else if ( activeFlow === 'early-provision' ) {
		siteSpecStep = (
			<SiteSpecContainer
				siteSpecConfig={ getEarlyProvisionSiteSpecConfig() }
				onSpecConfirm={ handleEarlyProvisionSpecConfirm }
			/>
		);
	} else if ( shouldImportBlueprint && isSimpleImport && isPartnerSpecRun !== false ) {
		// Undecided, or decided that there is nothing to ask: no interview widget, which
		// would only open a spec session and flash its chat before the hand-off.
		siteSpecStep = <Step.Loading />;
	} else if ( shouldImportBlueprint ) {
		siteSpecStep = (
			<SiteSpecContainer
				// A custom-theme build keeps the blueprint out of the interview: a blueprint-aware
				// agent asks only the blueprint's questions, and the generator needs the full
				// design brief.
				siteSpecConfig={ getBlueprintSiteSpecConfig( {
					blueprintId: isCustomThemeBuild ? undefined : blueprintArchiveSlug,
					// What the entry URL already knows (a booking page, say), stamped into
					// the spec for the blueprint's configuration pass to use.
					specMeta: getSpecMetaFromQuery( queryParams ),
				} ) }
				onSpecConfirm={ handleBlueprintArchiveSpecConfirm }
			/>
		);
	} else if ( activeFlow === 'ciab' ) {
		siteSpecStep = (
			<SiteSpecContainer
				siteSpecConfig={ getCiabSiteSpecConfig() }
				onMessage={ handleCiabMessage }
				onSpecConfirm={ handleCiabSpecConfirm }
			/>
		);
	}

	return (
		<>
			<DocumentHead title={ translate( 'Build Your Site with AI' ) } />
			{ siteSpecStep }
		</>
	);
};

const SiteSpec: StepType = function SiteSpec( props ) {
	const queryParams = useQuery();
	const exampleEntry = isExampleRunsEnabled() ? parseExampleRunEntry( queryParams ) : null;

	// Someone who filled in the starter's form has already chosen to build. Decided once, because
	// the build clears the form's answers when it starts.
	const [ starterToBuild ] = useState( () =>
		exampleEntry?.kind === 'start' && ! exampleEntry.siteId
			? readStarterHandoff( exampleEntry.exampleKey )?.starter
			: undefined
	);

	if ( starterToBuild ) {
		return (
			<Suspense fallback={ null }>
				<StarterBuild starter={ starterToBuild } queryParams={ queryParams } />
			</Suspense>
		);
	}

	if ( exampleEntry && exampleEntry.kind !== 'none' ) {
		return <ExampleRunStep entry={ exampleEntry } queryParams={ queryParams } />;
	}

	return <OrdinarySiteSpec { ...props } />;
};

export default SiteSpec;
