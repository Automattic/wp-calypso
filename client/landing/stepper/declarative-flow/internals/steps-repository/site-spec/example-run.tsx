import { browserLocation } from '@automattic/calypso-url';
import { Step } from '@automattic/onboarding';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import {
	parseAllowedHandoffUrl,
	type ExampleRunEntry,
	type ExampleRunEntryRefusalReason,
} from 'calypso/landing/stepper/utils/example-run-entry';
import {
	clearStarterDetails,
	readStarterDetails,
	type StarterDetails,
} from 'calypso/landing/stepper/utils/starter-handoff';
import {
	createExampleRunProvider,
	createOperationId,
	fetchExampleRunsList,
	isTerminalExampleRunSnapshot,
	requestExampleRunIntent,
	startExampleRun,
	useSiteSpec,
	type ExampleRunError,
	type ExampleRunProvider,
	type ExampleRunProviderController,
	type ExampleRunSite,
	type ExampleRunSnapshot,
	type ExampleSummary,
} from 'calypso/lib/site-spec';
import { loadSiteSpecScriptAndCSS } from 'calypso/lib/site-spec/script-loader';
import { getExampleRunSiteSpecConfig } from 'calypso/lib/site-spec/utils';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';

const PENDING_START_STORAGE_KEY = 'wpcom_site_spec_example_pending_start';

interface PendingExampleStart {
	userId: number;
	exampleKey: string;
	siteId: number | null;
	operationId: string;
	intent: string;
	details: StarterDetails;
}

interface PendingSiteConfirmation {
	intent: string;
	site: ExampleRunSite;
}

type WidgetStatus = 'loading' | 'ready' | 'unavailable';

function readPendingStart(
	userId: number | null | undefined,
	exampleKey: string,
	siteId: number | null,
	details: StarterDetails
): PendingExampleStart | null {
	if ( typeof userId !== 'number' || ! Number.isSafeInteger( userId ) || userId <= 0 ) {
		return null;
	}

	try {
		const raw = window.sessionStorage.getItem( PENDING_START_STORAGE_KEY );
		if ( ! raw ) {
			return null;
		}
		const parsed = JSON.parse( raw ) as Partial< PendingExampleStart >;
		if (
			parsed.userId === userId &&
			parsed.exampleKey === exampleKey &&
			parsed.siteId === siteId &&
			typeof parsed.operationId === 'string' &&
			parsed.operationId.length > 0 &&
			typeof parsed.intent === 'string' &&
			parsed.intent.length > 0 &&
			// The service refuses a repeated operation ID with a different body.
			JSON.stringify( parsed.details ) === JSON.stringify( details )
		) {
			return {
				userId: parsed.userId,
				exampleKey: parsed.exampleKey,
				siteId: parsed.siteId,
				operationId: parsed.operationId,
				intent: parsed.intent,
				details,
			};
		}
	} catch {
		return null;
	}

	return null;
}

function writePendingStart( pending: PendingExampleStart ): void {
	if (
		typeof pending.userId !== 'number' ||
		! Number.isSafeInteger( pending.userId ) ||
		pending.userId <= 0
	) {
		return;
	}

	try {
		window.sessionStorage.setItem( PENDING_START_STORAGE_KEY, JSON.stringify( pending ) );
	} catch {
		// Ignore storage failures in restricted browsing contexts.
	}
}

function clearPendingStart(): void {
	try {
		window.sessionStorage.removeItem( PENDING_START_STORAGE_KEY );
	} catch {
		// Ignore storage failures in restricted browsing contexts.
	}
}

function clearPendingStartForSite( siteId: number | null ): void {
	try {
		const raw = window.sessionStorage.getItem( PENDING_START_STORAGE_KEY );
		if ( ! raw ) {
			return;
		}
		const parsed = JSON.parse( raw ) as Partial< PendingExampleStart >;
		if ( parsed.siteId === siteId ) {
			window.sessionStorage.removeItem( PENDING_START_STORAGE_KEY );
		}
	} catch {
		clearPendingStart();
	}
}

function replaceUrlWithExampleRun( runId: string, fallbackQueryParams: URLSearchParams ): void {
	const baseSearch = window.location.search
		? window.location.search
		: fallbackQueryParams.toString();
	const params = new URLSearchParams( baseSearch );

	if (
		params.get( 'example_run' ) === runId &&
		! params.has( 'starter' ) &&
		! params.has( 'site_id' ) &&
		! params.has( 'siteId' )
	) {
		return;
	}

	params.delete( 'starter' );
	params.delete( 'site_id' );
	params.delete( 'siteId' );
	params.set( 'example_run', runId );

	const nextSearch = params.toString();
	const nextUrl = `${ window.location.pathname }${ nextSearch ? `?${ nextSearch }` : '' }${
		window.location.hash
	}`;

	window.history.replaceState( window.history.state, '', nextUrl );
}

function ExampleRunWidget( { provider }: { provider: ExampleRunProvider } ) {
	const siteSpecConfig = useMemo( () => getExampleRunSiteSpecConfig( provider ), [ provider ] );

	useSiteSpec( { siteSpecConfig } );

	return <div id="site-spec-container" className="site-spec-step__container" />;
}

function ExampleRunMessageLayout( {
	title,
	heading,
	children,
}: {
	title: string;
	heading: string;
	children: React.ReactNode;
} ) {
	return (
		<>
			<DocumentHead title={ title } />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={ <Step.TopBar /> }
				heading={ <Step.Heading text={ heading } /> }
			>
				<div className="site-spec-example-run">{ children }</div>
			</Step.CenteredColumnLayout>
		</>
	);
}

function RefusedEntryView( { reason }: { reason: ExampleRunEntryRefusalReason } ) {
	const translate = useTranslate();

	let detail: string;
	switch ( reason ) {
		case 'incompatible_parameters':
			detail = translate( 'This link combines setup options that cannot be used together.' );
			break;
		case 'invalid_site_id':
			detail = translate( 'This link contains an invalid or conflicting site identifier.' );
			break;
		case 'invalid_run_id':
			detail = translate( 'This link contains an invalid run identifier.' );
			break;
		case 'invalid_example':
		default:
			detail = translate( 'This link does not contain a valid starter.' );
			break;
	}

	const heading = translate( 'This starter link cannot be opened' );

	return (
		<ExampleRunMessageLayout title={ heading } heading={ heading }>
			<p>{ detail }</p>
		</ExampleRunMessageLayout>
	);
}

function ExampleRunActive( {
	entry,
	queryParams,
}: {
	entry: Exclude< ExampleRunEntry, { kind: 'none' | 'refused' } >;
	queryParams: URLSearchParams;
} ) {
	const translate = useTranslate();
	const currentUserId = useSelector( getCurrentUserId );

	const [ widgetStatus, setWidgetStatus ] = useState< WidgetStatus >( 'loading' );
	const [ exampleSummary, setExampleSummary ] = useState< ExampleSummary | null >( null );
	const [ catalogStatus, setCatalogStatus ] = useState<
		'idle' | 'loading' | 'ready' | 'unavailable' | 'error'
	>( entry.kind === 'start' ? 'loading' : 'idle' );

	const [ controller, setController ] = useState< ExampleRunProviderController | null >( null );
	const [ activeSnapshot, setActiveSnapshot ] = useState< ExampleRunSnapshot | null >( null );
	const [ resumeForbidden, setResumeForbidden ] = useState( false );
	const [ pendingConfirmation, setPendingConfirmation ] =
		useState< PendingSiteConfirmation | null >( null );
	const [ destinationUnavailable, setDestinationUnavailable ] = useState( false );
	const [ actionError, setActionError ] = useState< string | null >( null );
	const [ isSubmitting, setIsSubmitting ] = useState( false );
	const [ closedHandoffUrl, setClosedHandoffUrl ] = useState< string | null >( null );
	const [ handoffRefused, setHandoffRefused ] = useState( false );

	const mountedRef = useRef( true );
	const inFlightRef = useRef( false );
	const controllerRef = useRef< ExampleRunProviderController | null >( null );
	const sawOpenRunRef = useRef( false );
	const hasFollowedHandoffRef = useRef( false );
	const hasReplacedUrlRef = useRef( false );
	const queryParamsRef = useRef( queryParams );
	queryParamsRef.current = queryParams;

	useEffect( () => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			controllerRef.current?.destroy();
			controllerRef.current = null;
		};
	}, [] );

	const handleAcceptedSnapshot = useCallback( ( nextSnapshot: ExampleRunSnapshot ) => {
		if ( ! mountedRef.current ) {
			return;
		}

		clearPendingStart();
		setActiveSnapshot( nextSnapshot );

		if ( ! hasReplacedUrlRef.current ) {
			hasReplacedUrlRef.current = true;
			replaceUrlWithExampleRun( nextSnapshot.run_id, queryParamsRef.current );
		}

		const handoffUrl = nextSnapshot.handoff?.url;
		if ( ! handoffUrl ) {
			if ( ! isTerminalExampleRunSnapshot( nextSnapshot ) ) {
				sawOpenRunRef.current = true;
			}
			return;
		}

		const allowedUrl = parseAllowedHandoffUrl( handoffUrl, nextSnapshot.site?.address );
		if ( ! allowedUrl ) {
			setHandoffRefused( true );
			return;
		}

		if ( sawOpenRunRef.current ) {
			if ( ! hasFollowedHandoffRef.current ) {
				hasFollowedHandoffRef.current = true;
				browserLocation.assign( allowedUrl.href );
			}
			return;
		}

		setClosedHandoffUrl( allowedUrl.href );
	}, [] );

	const attachController = useCallback(
		( nextController: ExampleRunProviderController ) => {
			controllerRef.current?.destroy();
			controllerRef.current = nextController;
			setController( nextController );

			const initial = nextController.provider.getSnapshot();
			if ( initial ) {
				handleAcceptedSnapshot( initial );
			}

			nextController.provider.subscribe( () => {
				if ( ! mountedRef.current || controllerRef.current !== nextController ) {
					return;
				}
				const latestSnapshot = nextController.provider.getSnapshot();
				if ( latestSnapshot ) {
					handleAcceptedSnapshot( latestSnapshot );
				}
				const latestError = nextController.provider.getError();
				if ( latestError?.status === 403 ) {
					setResumeForbidden( true );
				}
			} );
		},
		[ handleAcceptedSnapshot ]
	);

	// Load SiteSpec assets and verify example-run capability before starting or mounting.
	useEffect( () => {
		let cancelled = false;

		loadSiteSpecScriptAndCSS()
			.then( () => {
				if ( cancelled ) {
					return;
				}
				setWidgetStatus( window.SiteSpec?.supportsExampleRun === true ? 'ready' : 'unavailable' );
			} )
			.catch( () => {
				if ( cancelled ) {
					return;
				}
				setWidgetStatus( 'unavailable' );
			} );

		return () => {
			cancelled = true;
		};
	}, [] );

	// If the widget cannot support example runs, stop any active polling immediately.
	useEffect( () => {
		if ( widgetStatus === 'unavailable' && controllerRef.current ) {
			controllerRef.current.destroy();
			controllerRef.current = null;
			setController( null );
		}
	}, [ widgetStatus ] );

	// Start mode: fetch available examples on mount without sending any POST.
	const startExampleKey = entry.kind === 'start' ? entry.exampleKey : null;
	const starterDetails = useMemo(
		() => readStarterDetails( startExampleKey ?? '' ),
		[ startExampleKey ]
	);
	const loadExamples = useCallback( () => {
		if ( ! startExampleKey || controllerRef.current ) {
			return () => {};
		}

		let cancelled = false;
		setCatalogStatus( 'loading' );
		setActionError( null );

		fetchExampleRunsList()
			.then( ( examples ) => {
				if ( cancelled ) {
					return;
				}
				const matched = examples.find( ( item ) => item.key === startExampleKey );
				if ( ! matched ) {
					setExampleSummary( null );
					setCatalogStatus( 'unavailable' );
					return;
				}
				setExampleSummary( matched );
				setCatalogStatus( 'ready' );
			} )
			.catch( ( error: ExampleRunError ) => {
				if ( cancelled ) {
					return;
				}
				if ( error.code === 'examples_disabled' || error.status === 404 ) {
					setCatalogStatus( 'unavailable' );
					return;
				}
				setCatalogStatus( 'error' );
			} );

		return () => {
			cancelled = true;
		};
	}, [ startExampleKey ] );

	useEffect( () => {
		if ( entry.kind !== 'start' || controllerRef.current ) {
			return;
		}
		return loadExamples();
	}, [ entry.kind, loadExamples ] );

	// Resume mode: immediately fetch GET /{run_id} without `since` and send no POST.
	const resumeRunId = entry.kind === 'resume' ? entry.runId : null;
	useEffect( () => {
		if ( ! resumeRunId || controllerRef.current ) {
			return;
		}

		const nextController = createExampleRunProvider( { runId: resumeRunId } );
		attachController( nextController );
	}, [ resumeRunId, attachController ] );

	const handleStartError = useCallback(
		( error: ExampleRunError ) => {
			if ( error.code === 'intent_required' && error.status === 403 ) {
				clearPendingStart();
				setPendingConfirmation( null );
				setDestinationUnavailable( false );
				setActionError(
					translate( 'Your confirmation expired. Select "Use this starter" to try again.' )
				);
				return;
			}

			if ( error.code === 'destination_unavailable' ) {
				clearPendingStartForSite( entry.kind === 'start' ? entry.siteId : null );
				setPendingConfirmation( null );
				setDestinationUnavailable( true );
				setActionError( null );
				return;
			}

			if ( error.code === 'examples_disabled' ) {
				clearPendingStart();
				setPendingConfirmation( null );
				setCatalogStatus( 'unavailable' );
				return;
			}

			if ( error.status !== null && ! error.retryable ) {
				clearPendingStart();
			}

			setActionError(
				translate( 'Something went wrong starting from this starter. Please try again.' )
			);
		},
		[ entry, translate ]
	);

	const executeStart = useCallback(
		async ( params: {
			exampleKey: string;
			siteId: number | null;
			operationId: string;
			intent: string;
		} ) => {
			writePendingStart( {
				userId: currentUserId ?? 0,
				exampleKey: params.exampleKey,
				siteId: params.siteId,
				operationId: params.operationId,
				intent: params.intent,
				details: starterDetails,
			} );

			const initialSnapshot = await startExampleRun( {
				operationId: params.operationId,
				exampleKey: params.exampleKey,
				intent: params.intent,
				answers: starterDetails.answers,
				prompt: starterDetails.prompt,
				...( params.siteId !== null ? { siteId: params.siteId } : {} ),
			} );

			if ( ! mountedRef.current ) {
				return;
			}

			clearPendingStart();
			clearStarterDetails();
			setPendingConfirmation( null );
			setDestinationUnavailable( false );
			setActionError( null );

			const nextController = createExampleRunProvider( {
				runId: initialSnapshot.run_id,
				initialSnapshot,
			} );
			attachController( nextController );
		},
		[ attachController, currentUserId, starterDetails ]
	);

	const handleUseExampleClick = useCallback( async () => {
		if ( entry.kind !== 'start' || inFlightRef.current || widgetStatus !== 'ready' ) {
			return;
		}

		inFlightRef.current = true;
		setIsSubmitting( true );
		setActionError( null );

		try {
			const pending = readPendingStart(
				currentUserId,
				entry.exampleKey,
				entry.siteId,
				starterDetails
			);
			if ( pending ) {
				await executeStart( {
					exampleKey: pending.exampleKey,
					siteId: pending.siteId,
					operationId: pending.operationId,
					intent: pending.intent,
				} );
				return;
			}

			const intentResponse = await requestExampleRunIntent( {
				operationId: createOperationId(),
				exampleKey: entry.exampleKey,
				...( entry.siteId !== null ? { siteId: entry.siteId } : {} ),
			} );

			if ( ! mountedRef.current ) {
				return;
			}

			if ( entry.siteId !== null ) {
				if (
					! intentResponse.site ||
					intentResponse.site.id !== entry.siteId ||
					typeof intentResponse.site.address !== 'string' ||
					! intentResponse.site.address
				) {
					setActionError(
						translate(
							'We could not verify the selected site. Please check your link and try again.'
						)
					);
					return;
				}

				setPendingConfirmation( {
					intent: intentResponse.intent,
					site: intentResponse.site,
				} );
				return;
			}

			await executeStart( {
				exampleKey: entry.exampleKey,
				siteId: null,
				operationId: createOperationId(),
				intent: intentResponse.intent,
			} );
		} catch ( error ) {
			if ( mountedRef.current ) {
				handleStartError( error as ExampleRunError );
			}
		} finally {
			inFlightRef.current = false;
			if ( mountedRef.current ) {
				setIsSubmitting( false );
			}
		}
	}, [
		currentUserId,
		entry,
		executeStart,
		handleStartError,
		starterDetails,
		translate,
		widgetStatus,
	] );

	const handleConfirmSuppliedSite = useCallback( async () => {
		if (
			entry.kind !== 'start' ||
			! pendingConfirmation ||
			inFlightRef.current ||
			widgetStatus !== 'ready'
		) {
			return;
		}

		inFlightRef.current = true;
		setIsSubmitting( true );
		setActionError( null );

		try {
			const pending = readPendingStart(
				currentUserId,
				entry.exampleKey,
				pendingConfirmation.site.id,
				starterDetails
			);
			const operationId =
				pending && pending.intent === pendingConfirmation.intent
					? pending.operationId
					: createOperationId();

			await executeStart( {
				exampleKey: entry.exampleKey,
				siteId: pendingConfirmation.site.id,
				operationId,
				intent: pendingConfirmation.intent,
			} );
		} catch ( error ) {
			if ( mountedRef.current ) {
				handleStartError( error as ExampleRunError );
			}
		} finally {
			inFlightRef.current = false;
			if ( mountedRef.current ) {
				setIsSubmitting( false );
			}
		}
	}, [
		currentUserId,
		entry,
		executeStart,
		handleStartError,
		pendingConfirmation,
		starterDetails,
		widgetStatus,
	] );

	const handleStartPreviewInstead = useCallback( async () => {
		if ( entry.kind !== 'start' || inFlightRef.current || widgetStatus !== 'ready' ) {
			return;
		}

		inFlightRef.current = true;
		setIsSubmitting( true );
		setActionError( null );

		try {
			const pending = readPendingStart( currentUserId, entry.exampleKey, null, starterDetails );
			if ( pending ) {
				await executeStart( {
					exampleKey: pending.exampleKey,
					siteId: null,
					operationId: pending.operationId,
					intent: pending.intent,
				} );
				return;
			}

			const intentResponse = await requestExampleRunIntent( {
				operationId: createOperationId(),
				exampleKey: entry.exampleKey,
			} );

			if ( ! mountedRef.current ) {
				return;
			}

			await executeStart( {
				exampleKey: entry.exampleKey,
				siteId: null,
				operationId: createOperationId(),
				intent: intentResponse.intent,
			} );
		} catch ( error ) {
			if ( mountedRef.current ) {
				handleStartError( error as ExampleRunError );
			}
		} finally {
			inFlightRef.current = false;
			if ( mountedRef.current ) {
				setIsSubmitting( false );
			}
		}
	}, [ currentUserId, entry, executeStart, handleStartError, starterDetails, widgetStatus ] );

	const pageTitle = translate( 'Build Your Site with AI' );

	if ( widgetStatus === 'unavailable' || catalogStatus === 'unavailable' ) {
		const heading = translate( 'Starters are currently unavailable' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>{ translate( 'This starter cannot be used right now. Please try again later.' ) }</p>
			</ExampleRunMessageLayout>
		);
	}

	if ( resumeForbidden ) {
		const heading = translate( 'This site build is not available' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>
					{ translate(
						'You do not have access to this site build, or it can no longer be opened.'
					) }
				</p>
			</ExampleRunMessageLayout>
		);
	}

	if ( handoffRefused ) {
		const heading = translate( 'Unable to open destination' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>
					{ translate(
						'We could not open your site automatically because the destination link is not allowed.'
					) }
				</p>
			</ExampleRunMessageLayout>
		);
	}

	if ( closedHandoffUrl ) {
		const heading = translate( 'Your site is ready' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>
					{ translate( 'This site build has already finished. You can open your site below.' ) }
				</p>
				<div className="site-spec-example-run__actions">
					<a className="components-button is-primary" href={ closedHandoffUrl }>
						{ translate( 'Open your site' ) }
					</a>
				</div>
			</ExampleRunMessageLayout>
		);
	}

	if ( controller && activeSnapshot && widgetStatus === 'ready' ) {
		return (
			<div
				className="site-spec-example-run__widget"
				data-example-run-id={ activeSnapshot.run_id }
				data-example-site-id={ activeSnapshot.site_id ?? '' }
			>
				<DocumentHead title={ pageTitle } />
				<ExampleRunWidget provider={ controller.provider } />
			</div>
		);
	}

	if ( entry.kind === 'resume' || controller ) {
		return (
			<>
				<DocumentHead title={ pageTitle } />
				<Step.Loading />
			</>
		);
	}

	if ( widgetStatus === 'loading' || catalogStatus === 'loading' ) {
		return (
			<>
				<DocumentHead title={ pageTitle } />
				<Step.Loading />
			</>
		);
	}

	if ( catalogStatus === 'error' ) {
		const heading = translate( 'Could not load the starter' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>{ translate( 'Please try again to load this starter.' ) }</p>
				<div className="site-spec-example-run__actions">
					<Step.PrimaryButton onClick={ () => loadExamples() }>
						{ translate( 'Try again' ) }
					</Step.PrimaryButton>
				</div>
			</ExampleRunMessageLayout>
		);
	}

	if ( destinationUnavailable ) {
		const heading = translate( 'This site cannot be used for this starter' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>
					{ translate(
						'The selected site is not available for this starter. You can start a preview instead without changing that site.'
					) }
				</p>
				{ actionError && <p role="alert">{ actionError }</p> }
				<div className="site-spec-example-run__actions">
					<Step.PrimaryButton onClick={ handleStartPreviewInstead } disabled={ isSubmitting }>
						{ translate( 'Start a preview instead' ) }
					</Step.PrimaryButton>
				</div>
			</ExampleRunMessageLayout>
		);
	}

	if ( pendingConfirmation ) {
		const heading = translate( 'Confirm your site' );
		return (
			<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
				<p>{ translate( 'This starter will be applied to the following site:' ) }</p>
				<p className="site-spec-example-run__site-address">
					<strong>{ pendingConfirmation.site.address }</strong>
				</p>
				{ actionError && <p role="alert">{ actionError }</p> }
				<div className="site-spec-example-run__actions">
					<Step.PrimaryButton onClick={ handleConfirmSuppliedSite } disabled={ isSubmitting }>
						{ translate( 'Confirm and use this site' ) }
					</Step.PrimaryButton>
					<Step.SecondaryButton
						onClick={ () => {
							setPendingConfirmation( null );
							setActionError( null );
						} }
						disabled={ isSubmitting }
					>
						{ translate( 'Go back' ) }
					</Step.SecondaryButton>
				</div>
			</ExampleRunMessageLayout>
		);
	}

	const heading = exampleSummary?.title || translate( 'Use a starter' );
	return (
		<ExampleRunMessageLayout title={ pageTitle } heading={ heading }>
			{ exampleSummary?.description && <p>{ exampleSummary.description }</p> }
			{ actionError && <p role="alert">{ actionError }</p> }
			<div className="site-spec-example-run__actions">
				<Step.PrimaryButton onClick={ handleUseExampleClick } disabled={ isSubmitting }>
					{ translate( 'Use this starter' ) }
				</Step.PrimaryButton>
			</div>
		</ExampleRunMessageLayout>
	);
}

export default function ExampleRunStep( {
	entry,
	queryParams,
}: {
	entry: Exclude< ExampleRunEntry, { kind: 'none' } >;
	queryParams: URLSearchParams;
} ) {
	if ( entry.kind === 'refused' ) {
		return <RefusedEntryView reason={ entry.reason } />;
	}

	return <ExampleRunActive entry={ entry } queryParams={ queryParams } />;
}
