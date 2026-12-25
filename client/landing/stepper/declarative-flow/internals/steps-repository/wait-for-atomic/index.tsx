/* eslint-disable no-console */
import config from '@automattic/calypso-config';
import { isTransferringHostedSiteCreationFlow, Step } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DocumentHead from 'calypso/components/data/document-head';
import { parseTransferCreatedAt } from 'calypso/components/transfer-wait/transfer-created-at';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { logToLogstash } from 'calypso/lib/logstash';
import { useWaitForAtomic, FailureInfo } from '../../../../hooks/use-wait-for-atomic';
import { ONBOARD_STORE } from '../../../../stores';
import { shouldUseStepContainerV2 } from '../../../helpers/should-use-step-container-v2';
import { getTransferRedirectTo } from './redirect-to';
import type { Step as StepType } from '../../types';
import type { OnboardSelect } from '@automattic/data-stores';

const WaitForAtomic: StepType = function WaitForAtomic( { navigation, data, flow } ) {
	const { __ } = useI18n();
	const [ searchParams ] = useSearchParams();
	const { submit } = navigation;
	const [ isAwaitingConfirmation, setIsAwaitingConfirmation ] = useState( false );
	const {
		setPendingAction,
		setProgress: setProgressAction,
		setTransferStartedAt,
		setTransferStatus,
		setTransferTimedOut,
	} = useDispatch( ONBOARD_STORE );
	const site = useSite();

	let siteId = site?.ID as number;
	// In some cases, we get the siteId from the navigation extra data rather than the SITE_STORE.
	if ( data?.siteId ) {
		siteId = data?.siteId as number;
	}

	const { getIntent } = useSelect( ( select ) => select( ONBOARD_STORE ) as OnboardSelect, [] );

	const handleTransferFailure = ( failureInfo: FailureInfo ) => {
		recordTracksEvent( 'calypso_woocommerce_dashboard_snag_error', {
			action: failureInfo.type,
			site: site?.URL,
			code: failureInfo.code,
			error: failureInfo.error,
			intent: getIntent(),
			recoverable: !! failureInfo.recoverable,
		} );

		logToLogstash( {
			feature: 'calypso_client',
			message: failureInfo.error,
			// A wait that carried on is not a production error, whatever the event is called.
			severity:
				config( 'env_id' ) === 'production' && ! failureInfo.recoverable ? 'error' : 'debug',
			blog_id: siteId,
			properties: {
				env: config( 'env_id' ),
				type: 'calypso_woocommerce_dashboard_snag_error',
				action: failureInfo.type,
				site: site?.URL,
				code: failureInfo.code,
				recoverable: !! failureInfo.recoverable,
			},
		} );
	};

	const {
		needsTransferConfirmation,
		requireEligiblePlan,
		waitForInitiateTransfer,
		waitForTransfer,
		waitForFeature,
		waitForLatestSiteData,
	} = useWaitForAtomic( { handleTransferFailure, siteId } );

	// Only the customer's click on the confirmation starts a transfer. Without it the step only
	// waits, because what the check above saw in flight can revert before a second check runs.
	const startWaiting = ( { isConfirmed = false }: { isConfirmed?: boolean } = {} ) => {
		const setProgress = ( progress: number ) => {
			if ( isTransferringHostedSiteCreationFlow( flow ) ) {
				return;
			}

			setProgressAction( progress );
		};

		setPendingAction( async () => {
			setProgress( 10 );
			if ( isConfirmed ) {
				await waitForInitiateTransfer();
			}
			setProgress( 25 );
			if ( isTransferringHostedSiteCreationFlow( flow ) ) {
				setTransferStatus( null );
				setTransferStartedAt( null );
				setTransferTimedOut( false );
				await waitForTransfer( {
					// Anchoring on the transfer's own start keeps the elapsed time honest across a
					// reload, where a client-side clock would restart a wait already minutes old.
					onTransferStatusChange: ( status, createdAt ) => {
						setTransferStatus( status );
						if ( createdAt ) {
							const startedAt = parseTransferCreatedAt( createdAt );
							setTransferStartedAt( Number.isNaN( startedAt ) ? null : startedAt );
						}
					},
					// The transfer is still running, so the wait says so and offers a way out rather
					// than sending a customer whose site is on its way to the error step.
					onDeadlineExceeded: () => setTransferTimedOut( true ),
				} );
			} else {
				await waitForTransfer();
			}
			setProgress( 50 );
			await waitForFeature();
			setProgress( 75 );
			const latestSite = await waitForLatestSiteData();
			setProgress( 100 );

			return {
				finishedWaitingForAtomic: true,
				siteId,
				siteSlug: data?.siteSlug,
				redirectTo: getTransferRedirectTo( searchParams.get( 'redirect_to' ), site, latestSite ),
			};
		} );

		submit?.();
	};

	useEffect( () => {
		if ( ! siteId ) {
			return;
		}

		let isCancelled = false;
		( async () => {
			const needsConfirmation = await needsTransferConfirmation();
			if ( isCancelled ) {
				return;
			}
			if ( needsConfirmation ) {
				try {
					await requireEligiblePlan();
				} catch ( error ) {
					if ( ! isCancelled ) {
						// The processing step sends a failed action to the error step, which offers an upgrade.
						setPendingAction( () => Promise.reject( error ) );
						submit?.();
					}
					return;
				}
				if ( ! isCancelled ) {
					setIsAwaitingConfirmation( true );
				}
				return;
			}
			startWaiting();
		} )();

		return () => {
			isCancelled = true;
		};

		// Only trigger when the siteId changes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ siteId ] );

	if ( isAwaitingConfirmation ) {
		const heading = __( 'Start the site transfer?' );
		const siteName = site?.name || site?.slug;
		const subText = siteName
			? sprintf(
					/* translators: %s is the name of the site, e.g. "My Blog" */
					__( 'This moves %s to our hosting infrastructure and takes a few minutes.' ),
					siteName
				)
			: __( 'This moves your site to our hosting infrastructure and takes a few minutes.' );

		return (
			<>
				<DocumentHead title={ heading } />
				<Step.CenteredColumnLayout
					columnWidth={ 6 }
					topBar={ <Step.TopBar /> }
					heading={ <Step.Heading text={ heading } subText={ subText } /> }
				>
					<HStack justify="center">
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => {
								setIsAwaitingConfirmation( false );
								startWaiting( { isConfirmed: true } );
							} }
						>
							{ __( 'Start transfer' ) }
						</Button>
					</HStack>
				</Step.CenteredColumnLayout>
			</>
		);
	}

	if ( shouldUseStepContainerV2( flow ) ) {
		return <Step.Loading />;
	}

	return null;
};

export default WaitForAtomic;
