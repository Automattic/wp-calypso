import { Button, Modal, Spinner, TextControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { useEffect, useState, type FormEvent } from 'react';
import { getPreviewUrlFromStatus } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-generation/editor-url';
import {
	fetchSiteEndpoint,
	getBuildWowApiOverride,
} from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-generation/poller';

import './style.scss';

type BuildStepState = 'pending' | 'active' | 'done';

type BuildStatus = {
	build_status?: unknown;
	starter_home_url?: unknown;
	ui?: {
		state?: string;
		detail?: string;
		is_terminal?: boolean;
		steps?: { id: string; state: BuildStepState }[];
	};
};

/**
 * Whether the build is over, by the setup flow's rules: the server's `ui` verdict, or the raw
 * `build_status` when there is no `ui`. A finished build with no home URL to visit has failed.
 */
export function getBuildOutcome( status: BuildStatus | null ): 'ready' | 'failed' | null {
	const buildStatus = typeof status?.build_status === 'string' ? status.build_status : '';
	if ( status?.ui?.state === 'failed' || buildStatus.startsWith( 'failed:' ) ) {
		return 'failed';
	}
	if ( status?.ui?.state === 'ready' || status?.ui?.is_terminal || buildStatus === 'live' ) {
		return getHomeUrl( status ) ? 'ready' : 'failed';
	}
	return null;
}

/**
 * The finished site's home page: only over HTTPS, as in the setup flow, except against the local
 * replay server, which the setup flow doesn't check either.
 */
function getHomeUrl( status: BuildStatus | null ): string | null {
	const url = status?.starter_home_url;
	if ( getBuildWowApiOverride() ) {
		return typeof url === 'string' && url ? url : null;
	}
	return getPreviewUrlFromStatus( url );
}

const POLL_MS = 2000;
/** Requests that can fail in a row, such as on a flaky connection, before the modal says so. */
const MAX_POLL_ERRORS = 5;

/**
 * Where an address to email goes. Only the replay server takes one so far; WordPress.com has no
 * route for it yet, so the field shows only against the replay.
 */
function getNotifyUrl( siteId: string ): string | null {
	const apiOverride = getBuildWowApiOverride();
	return apiOverride
		? `${ apiOverride }/sites/${ encodeURIComponent( siteId ) }/big-sky/build-wow/notify`
		: null;
}

/**
 * The build's own steps, grouped into the three a person cares about.
 */
function useStepGroups() {
	return [
		{ label: __( 'Setting up your site' ), ids: [ 'prepare', 'design', 'details' ] },
		{ label: __( 'Writing your pages' ), ids: [ 'pages', 'images' ], showsDetail: true },
		{ label: __( 'Finishing up' ), ids: [ 'polish', 'publish' ] },
	];
}

function groupState( ids: string[], status: BuildStatus | null ): BuildStepState {
	const steps = ( status?.ui?.steps ?? [] ).filter( ( step ) => ids.includes( step.id ) );
	if ( steps.length && steps.every( ( step ) => step.state === 'done' ) ) {
		return 'done';
	}
	if ( steps.some( ( step ) => step.state !== 'pending' ) ) {
		return 'active';
	}
	return 'pending';
}

/**
 * Asks for an address to email when the site is ready, so nobody has to wait with the page open.
 */
function NotifyForm( { notifyUrl }: { notifyUrl: string } ) {
	const [ email, setEmail ] = useState( '' );
	const [ savedEmail, setSavedEmail ] = useState< string | null >( null );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );

	const onSubmit = async ( event: FormEvent ) => {
		event.preventDefault();
		setIsSaving( true );
		setError( null );
		try {
			const response = await fetch( notifyUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( { email: email.trim() } ),
			} );
			if ( ! response.ok ) {
				throw new Error( String( response.status ) );
			}
			setSavedEmail( email.trim() );
		} catch {
			setError( __( 'We couldn’t save your email. Try again.' ) );
		} finally {
			setIsSaving( false );
		}
	};

	if ( savedEmail ) {
		return (
			<p className="site-starter-build-modal__notify-saved" role="status">
				{ sprintf(
					/* translators: %s is an email address. */
					__( 'We’ll email %s when your site is ready. You can close this page.' ),
					savedEmail
				) }
			</p>
		);
	}

	return (
		<form className="site-starter-build-modal__notify" onSubmit={ onSubmit }>
			<label className="site-starter-build-modal__notify-label" htmlFor="site-starter-build-email">
				{ __( 'We’ll email you when your site is ready.' ) }
			</label>
			<div className="site-starter-build-modal__notify-row">
				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					id="site-starter-build-email"
					className="site-starter-build-modal__notify-input"
					type="email"
					autoComplete="email"
					required
					placeholder={ __( 'Your email' ) }
					value={ email }
					onChange={ setEmail }
				/>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					type="submit"
					isBusy={ isSaving }
					disabled={ isSaving }
				>
					{ __( 'Email me' ) }
				</Button>
			</div>
			{ error && (
				<p className="site-starter-build-modal__notify-error" role="alert">
					{ error }
				</p>
			) }
		</form>
	);
}

type StarterBuildModalProps = {
	title: string;
	/** The new site, once the starter is copied and its build queued. */
	siteId: string | null;
	/** Why the build couldn't start. */
	startError?: string | null;
};

/**
 * Shown over the starter's page while its site is built: the three steps, then a way in.
 */
export function StarterBuildModal( { title, siteId, startError }: StarterBuildModalProps ) {
	const groups = useStepGroups();
	const [ status, setStatus ] = useState< BuildStatus | null >( null );
	const [ lostTouch, setLostTouch ] = useState( false );
	const outcome = getBuildOutcome( status );
	const isReady = outcome === 'ready';
	const buildFailed = outcome === 'failed';
	const error =
		startError || ( buildFailed && __( 'Something went wrong while building your site.' ) );
	const notifyUrl = siteId ? getNotifyUrl( siteId ) : null;
	const waitMessage = notifyUrl
		? __(
				'This usually takes about five minutes. Wait here, or leave your email and close this tab.'
			)
		: __( 'This usually takes about five minutes. Keep this tab open until it’s done.' );

	useEffect( () => {
		if ( ! siteId ) {
			return;
		}
		let timer: ReturnType< typeof setTimeout >;
		const abort = new AbortController();
		let errors = 0;
		const poll = async () => {
			try {
				const next =
					( await fetchSiteEndpoint< BuildStatus >( siteId, 'build-wow/status', abort.signal ) ) ??
					{};
				if ( abort.signal.aborted ) {
					return;
				}
				errors = 0;
				setLostTouch( false );
				setStatus( next );
				if ( getBuildOutcome( next ) ) {
					return;
				}
			} catch {
				if ( abort.signal.aborted ) {
					return;
				}
				errors += 1;
				if ( errors >= MAX_POLL_ERRORS ) {
					setLostTouch( true );
				}
			}
			timer = setTimeout( poll, POLL_MS );
		};
		poll();
		return () => {
			abort.abort();
			clearTimeout( timer );
		};
	}, [ siteId ] );

	return (
		<Modal
			className="site-starter-build-modal"
			overlayClassName="site-starter-build-modal__overlay"
			__experimentalHideHeader
			isDismissible={ false }
			shouldCloseOnEsc={ false }
			shouldCloseOnClickOutside={ false }
			onRequestClose={ () => {} }
			contentLabel={ sprintf(
				/* translators: %s is the starter's name, e.g. "Design studio". */
				__( 'Building your %s site' ),
				title
			) }
		>
			<h2 className="site-starter-build-modal__title">
				{ isReady && __( 'Your site is ready' ) }
				{ ! isReady && error && __( 'We couldn’t build your site' ) }
				{ ! isReady && ! error && __( 'Building your site' ) }
			</h2>
			{ ! isReady && (
				<p className="site-starter-build-modal__subtitle">
					{ error ||
						( lostTouch
							? __( 'We lost touch with your site. It’s still being built.' )
							: waitMessage ) }
				</p>
			) }

			<ol className="site-starter-build-modal__steps" aria-live="polite">
				{ groups.map( ( group, index ) => {
					// Copying the starter comes before the build has a status: that's setting up too.
					const state =
						! status && index === 0 && ! error ? 'active' : groupState( group.ids, status );
					const detail = group.showsDetail && state === 'active' ? status?.ui?.detail : '';
					return (
						<li key={ group.label } className={ `site-starter-build-modal__step is-${ state }` }>
							<span className="site-starter-build-modal__marker" aria-hidden="true">
								{ state === 'done' && (
									<span className="site-starter-build-modal__done">
										<Icon icon={ check } size={ 18 } />
									</span>
								) }
								{ state === 'active' && <Spinner /> }
								{ state === 'pending' && <span className="site-starter-build-modal__dot" /> }
							</span>
							<span className="site-starter-build-modal__label">{ group.label }</span>
							{ detail && <span className="site-starter-build-modal__detail">{ detail }</span> }
						</li>
					);
				} ) }
			</ol>

			{ ! isReady && ! error && notifyUrl && <NotifyForm notifyUrl={ notifyUrl } /> }

			{ error && (
				<Button
					__next40pxDefaultSize
					className="site-starter-build-modal__visit"
					variant="primary"
					onClick={ () => window.location.reload() }
				>
					{ __( 'Try again' ) }
				</Button>
			) }

			{ isReady && (
				<Button
					__next40pxDefaultSize
					className="site-starter-build-modal__visit"
					variant="primary"
					href={ getHomeUrl( status ) ?? undefined }
				>
					{ __( 'Visit your site' ) }
				</Button>
			) }
		</Modal>
	);
}
