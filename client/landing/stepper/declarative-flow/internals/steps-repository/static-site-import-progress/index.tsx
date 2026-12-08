import { getStaticSiteImportErrorCode, getStaticSiteImportHost } from '@automattic/api-core';
import {
	createStaticSiteImportSessionMutation,
	isPermanentStaticSiteImportError,
	useStaticSiteImport,
} from '@automattic/api-queries';
import {
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import { HelpCenter } from '@automattic/data-stores';
import { Step } from '@automattic/onboarding';
import { useMutation } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { startWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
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
	/** The customer would rather move another address. */
	| { action: 'change_source' }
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

// The import service failed or is switched off, rather than refusing this source, so another
// address wouldn't help.
const isServiceError = ( error: unknown ) =>
	! isPermanentStaticSiteImportError( error ) ||
	getStaticSiteImportErrorCode( error ) === 'static_site_import_disabled';

/** A move that couldn't start, laid out like the copy: the reason on the left, the site on the right. */
function StaticSiteImportErrorScreen( {
	title,
	subText,
	from,
	children,
}: {
	title: string;
	subText: string;
	from?: string;
	children: ReactNode;
} ) {
	return (
		<>
			<DocumentHead title={ title } />
			<Step.WideLayout
				className="static-site-import-progress-step is-error"
				topBar={ <Step.TopBar /> }
			>
				<div className="static-site-import-progress-step__split">
					<VStack spacing={ 8 } className="static-site-import-progress-step__main">
						<Step.Heading align="left" text={ title } subText={ subText } />
						<div className="static-site-import-progress-step__actions">{ children }</div>
					</VStack>
					<aside className="static-site-import-progress-step__panel">
						<StaticSiteImportPreviewWindow sourceUrl={ from } isStopped />
					</aside>
				</div>
			</Step.WideLayout>
		</>
	);
}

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
	const {
		mutate: createSession,
		error: sessionError,
		reset: resetSession,
	} = useMutation( createStaticSiteImportSessionMutation() );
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
				} catch {
					submit( { action: 'preview_failed' } );
				}
			},
			onError: ( error ) => isWordPressSourceError( error ) && submit( { action: 'migrate' } ),
		} );
	} );

	const hasStarted = useRef( false );
	const [ attempt, setAttempt ] = useState( 0 );
	useEffect( () => {
		if ( ! startedImport && ! hasStarted.current ) {
			hasStarted.current = true;
			start();
		}
	}, [ startedImport, attempt ] );

	const tryAgain = () => {
		resetSession();
		hasStarted.current = false;
		setAttempt( ( count ) => count + 1 );
	};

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
			<StaticSiteImportErrorScreen
				title={ __( 'We can’t import this site' ) }
				subText={ __( 'Its content isn’t allowed on WordPress.com.' ) }
				from={ from }
			>
				<Step.PrimaryButton
					className="static-site-import-progress-step__primary"
					onClick={ () => setShowHelpCenter( true ) }
				>
					{ __( 'Get help' ) }
				</Step.PrimaryButton>
			</StaticSiteImportErrorScreen>
		);
	}

	// No preview exists yet for the dashboard to explain this, so the step offers what can be done.
	if ( sessionError && ! isWordPressSourceError( sessionError ) ) {
		const isServiceProblem = isServiceError( sessionError );
		return (
			<StaticSiteImportErrorScreen
				title={ __( 'We couldn’t copy your site' ) }
				subText={
					isServiceProblem
						? __( 'Something went wrong on our side. Nothing has changed on your site.' )
						: __(
								'It may be offline, behind a login, or blocking automated visitors. Nothing has changed on your site.'
							)
				}
				from={ from }
			>
				<Step.PrimaryButton
					className="static-site-import-progress-step__primary"
					onClick={ tryAgain }
				>
					{ __( 'Try again' ) }
				</Step.PrimaryButton>
				{ isServiceProblem ? (
					<Step.LinkButton onClick={ () => setShowHelpCenter( true ) }>
						{ __( 'Get help' ) }
					</Step.LinkButton>
				) : (
					<Step.LinkButton onClick={ () => submit( { action: 'change_source' } ) }>
						{ __( 'Change address' ) }
					</Step.LinkButton>
				) }
			</StaticSiteImportErrorScreen>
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
							className="static-site-import-progress-step__primary"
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
