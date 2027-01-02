import {
	siteAtomicTransferInitiateMutation,
	siteAutomatedTransfersEligibilityQuery,
} from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { Suspense, useCallback, useState } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { getCurrentDashboard } from '../../../app/routing';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { redirectToDashboardLink, wpcomLink } from '../../../utils/link';
import HostingFeatureActivationModal from '../components/hosting-feature-activation-modal';
import {
	EligibilityErrors,
	hasHoldingError,
} from '../components/hosting-feature-activation-modal/error-content-info';
import { getHostingUpgradeUrl } from '../utils';
import type { HostingFeatureSlug, Site } from '@automattic/api-core';

interface UseHostingFeatureActivationOptions {
	site: Site;
	/**
	 * The feature the transfer flow waits for before redirecting back. Omit it when the plan may
	 * not grant any specific hosting feature, or the flow waits forever.
	 */
	feature?: HostingFeatureSlug;
	tracksFeatureId: string;
	redirectTo?: string;
	onClose?: () => void;
}

export function useHostingFeatureActivation( {
	site,
	feature,
	tracksFeatureId,
	redirectTo,
	onClose,
}: UseHostingFeatureActivationOptions ) {
	const { recordTracksEvent } = useAnalytics();
	const [ isModalOpen, setIsModalOpen ] = useState( false );
	const openModal = useCallback( () => setIsModalOpen( true ), [] );
	const initiateMutation = withSnackbar( siteAtomicTransferInitiateMutation( site.ID ), {
		error: __( 'We couldn’t start moving your site. Please try again.' ),
	} );
	const { mutateAsync: initiateTransfer, isSuccess } = useMutation( initiateMutation );
	// Unlike `isPending`, this still sees the request after leaving the site and coming back.
	const isPending = useIsMutating( { mutationKey: initiateMutation.mutationKey } ) > 0;
	// Stays busy after success too, until the redirect below unloads the page.
	const isStartingTransfer = isPending || isSuccess;

	// Resolve eligibility up front. The modal reuses this cached query, so it opens
	// instantly when it is shown.
	const { data: eligibility, isPending: isEligibilityPending } = useQuery(
		siteAutomatedTransfersEligibilityQuery( site.ID )
	);

	const hasErrors = ( eligibility?.errors.length ?? 0 ) > 0;

	const startTransfer = ( options: { geo_affinity?: string } ) => {
		if ( isStartingTransfer ) {
			return;
		}

		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_confirm', {
			feature_id: tracksFeatureId,
		} );

		// The modal offers an upgrade in this case, and the server would refuse the transfer.
		if ( hasHoldingError( eligibility?.errors ?? [], EligibilityErrors.NO_BUSINESS_PLAN ) ) {
			browserLocation.assign(
				getHostingUpgradeUrl( site, redirectTo ?? redirectToDashboardLink() )
			);
			return;
		}

		const waitUrl = addQueryArgs( wpcomLink( '/setup/transferring-hosted-site' ), {
			siteId: String( site.ID ),
			...( feature && { feature } ),
			redirect_to: redirectTo ?? redirectToDashboardLink(),
			dashboard: getCurrentDashboard(),
		} );

		// The transfer starts here, from the customer's click, because the page that waits for it
		// doesn't start one that a link asks for without confirming first.
		recordTracksEvent( 'calypso_automated_transfer_initiate_transfer', { context: 'hosting' } );
		// The promise, unlike `mutate()` callbacks, still settles after this hook unmounts or moves on
		// to another site.
		initiateTransfer( { context: 'hosting', geo_affinity: options.geo_affinity } ).then(
			() => {
				recordTracksEvent( 'calypso_automated_transfer_initiate_success', { context: 'hosting' } );
				browserLocation.assign( waitUrl );
			},
			() => {
				recordTracksEvent( 'calypso_automated_transfer_initiate_failure', { context: 'hosting' } );
			}
		);
	};

	const closeModal = () => {
		setIsModalOpen( false );
		onClose?.();
	};

	const renderActivationModal = () => {
		if ( ! isModalOpen ) {
			return null;
		}

		return (
			<Suspense fallback={ null }>
				<Modal
					className="hosting-feature-activation-modal"
					title={ hasErrors ? __( 'Hosting features cannot be activated' ) : __( 'One more step' ) }
					onRequestClose={ closeModal }
					size="medium"
				>
					<HostingFeatureActivationModal
						key={ site.ID }
						siteId={ site.ID }
						onProceed={ startTransfer }
						isProceeding={ isStartingTransfer }
					/>
				</Modal>
			</Suspense>
		);
	};

	return {
		isEligibilityPending,
		isStartingTransfer,
		openModal,
		activationModal: renderActivationModal(),
	};
}
