import {
	qrCodeAppLoginApproveMutation,
	qrCodeAppLoginStatusQuery,
	qrCodeAppLoginTokenMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Notice from '../../../../components/notice';
import { useCountdown } from '../../hooks/use-countdown';
import { useDocumentVisible } from '../../hooks/use-document-visible';
import { logQrCodeAppLoginError } from '../../utils';
import QRCode, { QRCodePlaceholder } from './qr-code';
import TimerBar from './timer-bar';
import type { QrCodeAppLoginError } from '../../utils';
import type { QrCodeAppLoginStatus } from '@automattic/api-core';

import './style.scss';

const POLL_INTERVAL_MS = 2000;

const TERMINAL_STATUSES: ReadonlyArray< QrCodeAppLoginStatus[ 'status' ] > = [
	'consumed',
	'expired',
	'rejected',
];

interface Props {
	disabled?: boolean;
}

export default function QRCodeAppLogin( { disabled = false }: Props ) {
	const { recordTracksEvent } = useAnalytics();
	const [ hasStarted, setHasStarted ] = useState( false );
	const {
		mutate: createToken,
		data: token,
		isPending: isCreatingToken,
		isError: isTokenError,
		reset: resetCreateToken,
	} = useMutation( {
		...qrCodeAppLoginTokenMutation(),
		onError: ( error: QrCodeAppLoginError ) => logQrCodeAppLoginError( 'create-token', error ),
	} );

	const isVisible = useDocumentVisible();
	const {
		data: statusData,
		isError: isStatusError,
		error: statusError,
	} = useQuery( {
		...qrCodeAppLoginStatusQuery( token?.token ?? '' ),
		enabled: !! token,
		refetchInterval: ( query ) => {
			if ( ! isVisible ) {
				return false;
			}
			const status = query.state.data?.status;
			if ( status && TERMINAL_STATUSES.includes( status ) ) {
				return false;
			}
			return POLL_INTERVAL_MS;
		},
		refetchIntervalInBackground: false,
		refetchOnWindowFocus: 'always',
		refetchOnMount: 'always',
	} );
	useEffect( () => {
		if ( statusError ) {
			logQrCodeAppLoginError( 'status', statusError );
		}
	}, [ statusError ] );

	const countdown = useCountdown( token?.expires );

	const [ wrongNumber, setWrongNumber ] = useState( false );
	const [ forcedExpired, setForcedExpired ] = useState( false );
	const [ approveError, setApproveError ] = useState< string | null >( null );
	const { mutate: approve, isPending: isApproving } = useMutation( {
		...qrCodeAppLoginApproveMutation(),
		onError: ( error: QrCodeAppLoginError ) => logQrCodeAppLoginError( 'approve', error ),
	} );

	const scannedHeadingRef = useRef< HTMLParagraphElement | null >( null );
	useEffect( () => {
		if ( statusData?.status === 'scanned' ) {
			scannedHeadingRef.current?.focus();
		}
	}, [ statusData?.status ] );

	const firedEventsRef = useRef< Set< string > >( new Set() );
	const recordOnce = useCallback(
		( name: string ) => {
			if ( firedEventsRef.current.has( name ) ) {
				return;
			}
			firedEventsRef.current.add( name );
			recordTracksEvent( name );
		},
		[ recordTracksEvent ]
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_qr_app_login_page_view' );
	}, [ recordTracksEvent ] );

	useEffect( () => {
		if ( token ) {
			recordOnce( 'calypso_qr_app_login_token_created' );
		}
	}, [ token, recordOnce ] );

	useEffect( () => {
		if ( isTokenError ) {
			recordOnce( 'calypso_qr_app_login_token_failed' );
		}
	}, [ isTokenError, recordOnce ] );

	const pollStatus = statusData?.status;
	useEffect( () => {
		if ( pollStatus ) {
			recordOnce( `calypso_qr_app_login_${ pollStatus }` );
		}
	}, [ pollStatus, recordOnce ] );

	const localExpired = forcedExpired || countdown?.hasExpired === true;
	const reachedTerminal = pollStatus === 'consumed' || pollStatus === 'approved';
	useEffect( () => {
		if ( localExpired && ! reachedTerminal ) {
			recordOnce( 'calypso_qr_app_login_expired' );
		}
	}, [ localExpired, reachedTerminal, recordOnce ] );

	const handleGenerate = () => {
		if ( disabled ) {
			return;
		}
		recordTracksEvent( 'calypso_qr_app_login_generate_clicked' );
		setHasStarted( true );
		createToken();
	};

	const startOver = () => {
		recordTracksEvent( 'calypso_qr_app_login_start_over' );
		setWrongNumber( false );
		setForcedExpired( false );
		setApproveError( null );
		resetCreateToken();
		setHasStarted( false );
		firedEventsRef.current = new Set();
	};

	if ( ! hasStarted ) {
		return (
			<div className="qr-code-app-login is-intent">
				<p className="qr-code-app-login__instructions">
					{ __(
						'Generate a one-time code to sign in to the WooCommerce app on your phone. The code expires in 2 minutes.'
					) }
				</p>
				<Button
					__next40pxDefaultSize
					variant="primary"
					disabled={ disabled }
					onClick={ handleGenerate }
				>
					{ __( 'Generate code' ) }
				</Button>
			</div>
		);
	}

	const handleApprove = ( chosenNumber: number ) => {
		if ( ! token ) {
			return;
		}
		recordTracksEvent( 'calypso_qr_app_login_approve_clicked' );
		setApproveError( null );
		approve(
			{ token: token.token, chosenNumber },
			{
				onError: ( error: QrCodeAppLoginError ) => {
					if ( error.code === 'wrong_number' ) {
						recordTracksEvent( 'calypso_qr_app_login_wrong_number' );
						setWrongNumber( true );
						return;
					}
					if ( error.code === 'token_expired' || error.code === 'expired' ) {
						setForcedExpired( true );
						return;
					}
					recordTracksEvent( 'calypso_qr_app_login_approve_error', {
						error_code: error.code ?? 'unknown',
					} );
					setApproveError( __( 'Could not confirm sign-in. Please try again.' ) );
				},
			}
		);
	};

	const status = statusData?.status;
	const isRejected = wrongNumber || status === 'rejected';

	if ( isRejected ) {
		return (
			<div className="qr-code-app-login">
				<div className="qr-code-app-login__notice">
					<Notice variant="error">
						{ __( 'Login was rejected — this sign-in attempt has been cancelled.' ) }
					</Notice>
				</div>
				<Button __next40pxDefaultSize variant="primary" onClick={ startOver }>
					{ __( 'Start over' ) }
				</Button>
			</div>
		);
	}

	if ( isTokenError ) {
		return (
			<div className="qr-code-app-login">
				<div className="qr-code-app-login__notice">
					<Notice variant="error">
						{ __( 'Could not generate a sign-in code. Please try again later.' ) }
					</Notice>
				</div>
				<Button __next40pxDefaultSize variant="primary" onClick={ startOver }>
					{ __( 'Start over' ) }
				</Button>
			</div>
		);
	}

	if ( status === 'consumed' ) {
		return (
			<div className="qr-code-app-login">
				<p className="qr-code-app-login__status" role="status" aria-live="polite">
					{ __( 'Sign-in complete.' ) }
				</p>
			</div>
		);
	}

	const connectionLost = isStatusError && (
		<p className="qr-code-app-login__error">{ __( 'Lost connection — retrying…' ) }</p>
	);

	if ( status === 'approved' ) {
		return (
			<div className="qr-code-app-login">
				<p className="qr-code-app-login__status" role="status" aria-live="polite">
					{ __( 'Approved — waiting for the app to finish signing in…' ) }
				</p>
				{ connectionLost }
			</div>
		);
	}

	const isExpired = forcedExpired || status === 'expired' || countdown?.hasExpired === true;

	if ( isExpired ) {
		return (
			<div className="qr-code-app-login">
				<div className="qr-code-app-login__notice">
					<Notice variant="warning">{ __( 'This sign-in attempt has expired.' ) }</Notice>
				</div>
				<Button __next40pxDefaultSize variant="primary" onClick={ startOver }>
					{ __( 'Start over' ) }
				</Button>
			</div>
		);
	}

	if ( statusData?.status === 'scanned' ) {
		return (
			<div className="qr-code-app-login">
				<p
					className="qr-code-app-login__status"
					role="status"
					aria-live="polite"
					tabIndex={ -1 }
					ref={ scannedHeadingRef }
				>
					{ sprintf(
						/* translators: %s is the device name reported by the mobile app, e.g. "Pixel 7" */
						__( 'Confirm sign-in on %s' ),
						statusData.device
					) }
				</p>
				<p className="qr-code-app-login__instructions">
					{ __( 'Tap the number shown on your phone.' ) }
				</p>
				{ approveError && (
					<div className="qr-code-app-login__notice">
						<Notice variant="error">{ approveError }</Notice>
					</div>
				) }
				<ul className="qr-code-app-login__numbers">
					{ statusData.numbers.map( ( n ) => (
						<li key={ n }>
							<Button
								__next40pxDefaultSize
								className="qr-code-app-login__number"
								variant="secondary"
								disabled={ isApproving }
								onClick={ () => handleApprove( n ) }
								aria-label={ sprintf(
									/* translators: %s is a number shown on the phone, e.g. 7 */
									__( 'Confirm sign-in by tapping %s' ),
									String( n )
								) }
							>
								{ n }
							</Button>
						</li>
					) ) }
				</ul>
				{ connectionLost }
			</div>
		);
	}

	const steps = [
		__( 'Open the WooCommerce app on your phone.' ),
		__( 'Start the login flow.' ),
		createInterpolateElement( __( 'Tap <strong>Scan QR code</strong>.' ), {
			strong: <strong />,
		} ),
		__( 'Point your phone at this screen to scan the code.' ),
	];

	return (
		<div className="qr-code-app-login is-pending">
			<div className="qr-code-app-login__token">
				{ token ? <QRCode token={ token } /> : <QRCodePlaceholder /> }
			</div>
			<div className="qr-code-app-login__instructions">
				<ol className="qr-code-app-login__steps">
					{ steps.map( ( step, index ) => (
						<li key={ index } className="qr-code-app-login__step">
							{ step }
						</li>
					) ) }
				</ol>
				{ countdown && (
					<TimerBar remainingMs={ countdown.remainingMs } totalMs={ countdown.totalMs } />
				) }
				{ isCreatingToken && (
					<p className="qr-code-app-login__status">{ __( 'Generating code…' ) }</p>
				) }
				{ connectionLost }
			</div>
		</div>
	);
}
