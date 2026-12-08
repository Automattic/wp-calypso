import { getStaticSiteImportErrorCode, getStaticSiteImportHost } from '@automattic/api-core';
import {
	createStaticSiteImportSessionMutation,
	useStaticSiteImport,
} from '@automattic/api-queries';
import {
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import { HelpCenter } from '@automattic/data-stores';
import { Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import {
	WowFunnelPendingSiteError,
	startWowFunnelSite,
} from 'calypso/landing/stepper/utils/wow-funnel-site';
import { addSchemeIfMissing } from 'calypso/lib/url';
import type { Step as StepType } from '../../types';

import './style.scss';

export type StaticSiteImportProgressStartedImport = {
	action: 'started';
	importSessionId: string;
	/** The preview site the import is delivered onto. */
	previewSiteId?: number;
	previewSiteSlug?: string;
	/** The source the move is copying, so a flow can tell it apart from another source's. */
	sourceUrl: string;
};

export type StaticSiteImportProgressStepSubmits =
	| StaticSiteImportProgressStartedImport
	| { action: 'finished'; previewUrl?: string }
	/** The customer goes on to plans while the move runs. */
	| { action: 'continue' }
	| { action: 'stopped' }
	| { action: 'migrate' }
	| { action: 'unavailable' }
	| { action: 'preview_failed' };

/** How long a finished move waits for the preview's share link, which the dashboard polls for. */
const SHARE_LINK_WAIT_MS = 30000;

/** The WoW funnel that builds a preview site for an import. */
const PREVIEW_FUNNEL = 'preview';

const HELP_CENTER_STORE = HelpCenter.register();

const isRefusedError = ( error: unknown ) =>
	getStaticSiteImportErrorCode( error ) === 'static_site_import_source_refused';

// The server found WordPress behind the source, which a site migration moves whole.
const isWordPressSourceError = ( error: unknown ) =>
	getStaticSiteImportErrorCode( error ) === 'static_site_import_source_is_wordpress';

const StaticSiteImportProgressStep: StepType< {
	accepts: {
		/** The source being moved, as the customer gave it. */
		from?: string;
		/** A move this step started before, such as before going back, to show instead of starting another. */
		startedImport?: StaticSiteImportProgressStartedImport;
	};
	submits: StaticSiteImportProgressStepSubmits;
} > = function StaticSiteImportProgressStep( { navigation, from, startedImport } ) {
	const { __ } = useI18n();
	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const [ started, setStarted ] = useState( startedImport );
	// The customer's one unpaid site, when it's what stops a preview being built for this move.
	const [ pendingSiteSlug, setPendingSiteSlug ] = useState< string >();
	const { mutate: createSession, error: sessionError } = useMutation(
		createStaticSiteImportSessionMutation()
	);
	const siteId = started?.previewSiteId ?? 0;
	const importSessionId = started?.importSessionId;
	// The preview was built for this move, which already names it as the destination.
	const siteImport = useStaticSiteImport( siteId, importSessionId, { approve: false } );
	const hasSubmitted = useRef( false );

	const status = siteImport?.status;
	const isRefused = siteImport?.isRefused;
	const isFinished = status === 'finished';
	// The share link gets past Coming Soon, and the server makes it shortly after the move finishes.
	const previewUrl = siteImport?.previewUrl;
	const [ hasShareLinkWaitEnded, setHasShareLinkWaitEnded ] = useState( false );
	// Only a move seen finishing here moves on by itself. Coming back to one that had finished, such
	// as with Back from plans, stays on the step until the customer continues.
	const [ hasSeenMoving, setHasSeenMoving ] = useState( false );
	if ( status === 'moving' && ! hasSeenMoving ) {
		setHasSeenMoving( true );
	}

	const submit = useEffectEvent(
		( result: Exclude< StaticSiteImportProgressStepSubmits, { action: 'started' } > ) => {
			if ( hasSubmitted.current ) {
				return;
			}
			hasSubmitted.current = true;
			navigation.submit?.( result );
		}
	);

	// Starts the import session, then builds a preview site that the server delivers it onto as
	// soon as the build lands.
	const start = useEffectEvent( () => {
		const sourceUrl = from?.trim() ? addSchemeIfMissing( from.trim(), 'https' ) : '';
		if ( ! sourceUrl ) {
			return submit( { action: 'unavailable' } );
		}
		createSession( sourceUrl, {
			onSuccess: async ( session ) => {
				try {
					const preview = await startWowFunnelSite( {
						funnelSlug: PREVIEW_FUNNEL,
						funnelArgs: { import_session_id: session.session_id },
					} );
					const result: StaticSiteImportProgressStartedImport = {
						action: 'started',
						importSessionId: session.session_id,
						// Site creation returns the ID as a string, and the move looks up the preview by a numeric ID.
						previewSiteId: Number( preview.blogId ) || undefined,
						previewSiteSlug: preview.siteSlug,
						sourceUrl,
					};
					setStarted( result );
					// The flow keeps the move, so going back to this step shows it again.
					navigation.submit?.( result );
				} catch ( error ) {
					if ( error instanceof WowFunnelPendingSiteError ) {
						setPendingSiteSlug( error.pending.siteSlug );
						return;
					}
					submit( { action: 'preview_failed' } );
				}
			},
			onError: ( error ) =>
				! isRefusedError( error ) &&
				submit( { action: isWordPressSourceError( error ) ? 'migrate' : 'unavailable' } ),
		} );
	} );

	const hasStarted = useRef( false );
	useEffect( () => {
		if ( ! startedImport && ! hasStarted.current ) {
			hasStarted.current = true;
			start();
		}
	}, [ startedImport ] );

	useEffect( () => {
		if ( ! started ) {
			return;
		}
		if ( ! siteId || ! importSessionId ) {
			return submit( { action: 'stopped' } );
		}
		if ( isFinished ) {
			if ( ! hasSeenMoving ) {
				return;
			}
			if ( previewUrl || hasShareLinkWaitEnded ) {
				return submit( { action: 'finished', previewUrl } );
			}
			const timer = setTimeout( () => setHasShareLinkWaitEnded( true ), SHARE_LINK_WAIT_MS );
			return () => clearTimeout( timer );
		}
		// The dashboard explains a move that stopped, and offers what can be done about it.
		if ( isRefused || ( status && status !== 'moving' ) ) {
			submit( { action: 'stopped' } );
		}
	}, [
		started,
		siteId,
		importSessionId,
		status,
		isFinished,
		isRefused,
		previewUrl,
		hasShareLinkWaitEnded,
		hasSeenMoving,
	] );

	if ( isRefusedError( sessionError ) ) {
		return (
			<>
				<DocumentHead title={ __( 'We can’t import this site' ) } />
				<Step.CenteredColumnLayout
					columnWidth={ 8 }
					topBar={ <Step.TopBar /> }
					heading={
						<Step.Heading
							text={ __( 'We can’t import this site' ) }
							subText={ __( 'Its content isn’t allowed on WordPress.com.' ) }
						/>
					}
				>
					<Step.PrimaryButton onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</Step.PrimaryButton>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	if ( pendingSiteSlug ) {
		// Site slugs use `::` for subdirectory sites.
		const pendingSiteName = pendingSiteSlug.replace( /::/g, '/' );
		return (
			<>
				<DocumentHead title={ __( 'You already have an unfinished site' ) } />
				<Step.CenteredColumnLayout
					columnWidth={ 6 }
					topBar={ <Step.TopBar /> }
					heading={
						<Step.Heading
							text={ __( 'You already have an unfinished site' ) }
							subText={ sprintf(
								/* translators: %s: the address of the customer's unfinished site, e.g. example.wordpress.com. */
								__(
									'We can make one free preview at a time, and %s is still waiting for a plan. Choose a plan to copy your site now, or finish that site first.'
								),
								pendingSiteName
							) }
						/>
					}
				>
					<HStack justify="center" spacing={ 4 }>
						<Step.PrimaryButton onClick={ () => submit( { action: 'preview_failed' } ) }>
							{ __( 'Choose a plan' ) }
						</Step.PrimaryButton>
						<Step.SecondaryButton href={ dashboardLink( `/sites/${ pendingSiteSlug }` ) }>
							{ __( 'Go to that site' ) }
						</Step.SecondaryButton>
					</HStack>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	const sourceHost = getStaticSiteImportHost( from );

	return (
		<>
			<DocumentHead title={ __( 'Copying your site' ) } />
			<Step.WideLayout className="static-site-import-progress-step" topBar={ <Step.TopBar /> }>
				<div className="static-site-import-progress-step__split">
					<VStack spacing={ 8 } className="static-site-import-progress-step__main">
						<Step.Heading
							align="left"
							text={ __( 'Copying your site' ) }
							subText={
								sourceHost
									? sprintf(
											/* translators: %s: the domain of the site being copied, e.g. example.com. */
											__(
												'We’re copying %s into a private preview on WordPress.com. Your current site stays live and unchanged.'
											),
											sourceHost
										)
									: __(
											'We’re copying your site into a private preview on WordPress.com. Your current site stays live and unchanged.'
										)
							}
						/>
						<StaticSiteImportStageProgress
							session={ siteImport?.session }
							isFinished={ isFinished }
							isPreview
						/>
						<Step.PrimaryButton
							className="static-site-import-progress-step__continue"
							disabled={ ! started?.previewSiteSlug || ( isFinished && hasSeenMoving ) }
							onClick={ () =>
								submit( isFinished ? { action: 'finished', previewUrl } : { action: 'continue' } )
							}
						>
							{ isFinished ? __( 'Continue' ) : __( 'Continue while we’re copying' ) }
						</Step.PrimaryButton>
					</VStack>
					<aside className="static-site-import-progress-step__panel">
						<StaticSiteImportPreviewWindow session={ siteImport?.session } sourceUrl={ from } />
					</aside>
				</div>
			</Step.WideLayout>
		</>
	);
};

export default StaticSiteImportProgressStep;
