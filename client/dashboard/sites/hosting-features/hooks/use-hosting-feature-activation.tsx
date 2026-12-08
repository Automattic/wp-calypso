import {
	siteAtomicTransferInitiateMutation,
	siteAutomatedTransfersEligibilityQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { lazy, Suspense, useCallback, useState } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { getCurrentDashboard } from '../../../app/routing';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { isDashboardBackport } from '../../../utils/is-dashboard-backport';
import { redirectToDashboardLink, wpcomLink } from '../../../utils/link';
import HostingFeatureActivationModal from '../components/hosting-feature-activation-modal';
import type { HostingFeatureSlug, Site } from '@automattic/api-core';

const EligibilityWarnings = lazy( () => import( 'calypso/blocks/eligibility-warnings' ) );

interface UseHostingFeatureActivationOptions {
	site: Site;
	/**
	 * The feature the transfer flow waits for before redirecting back. Omit it when the plan may
	 * not grant any specific hosting feature, or the flow waits forever.
	 */
	feature?: HostingFeatureSlug;
	tracksFeatureId: string;
	onClose?: () => void;
}

export function useHostingFeatureActivation( {
	site,
	feature,
	tracksFeatureId,
	onClose,
}: UseHostingFeatureActivationOptions ) {
	const { recordTracksEvent } = useAnalytics();
	const [ isModalOpen, setIsModalOpen ] = useState( false );
	const isBackport = isDashboardBackport();
	const openModal = useCallback( () => setIsModalOpen( true ), [] );
	const initiateMutation = withSnackbar( siteAtomicTransferInitiateMutation( site.ID ), {
		error: __( 'We couldn’t start moving your site. Please try again.' ),
	} );
	// The callbacks live on the mutation, not on `mutate()`, because TanStack Query drops the latter
	// once the component unmounts, and closing the deep-linked modal unmounts this hook.
	const {
		mutate: initiateTransfer,
		isPending,
		isSuccess,
	} = useMutation( {
		...initiateMutation,
		onSuccess: async ( ...args ) => {
			await initiateMutation.onSuccess?.( ...args );
			recordTracksEvent( 'calypso_automated_transfer_initiate_success', { context: 'hosting' } );
			window.location.href = addQueryArgs( wpcomLink( '/setup/transferring-hosted-site' ), {
				siteId: String( site.ID ),
				...( feature && { feature } ),
				redirect_to: redirectToDashboardLink( { supportBackport: true } ),
				dashboard: getCurrentDashboard(),
			} );
		},
		onError: () => {
			recordTracksEvent( 'calypso_automated_transfer_initiate_failure', { context: 'hosting' } );
		},
	} );
	// Stays busy after success too, until the redirect below unloads the page.
	const isStartingTransfer = isPending || isSuccess;

	// Resolve eligibility up front so a click can skip the modal when there is
	// nothing to surface. The modal reuses this cached query, so it also opens
	// instantly when it is shown.
	const { data: eligibility, isPending: isEligibilityPending } = useQuery(
		siteAutomatedTransfersEligibilityQuery( site.ID )
	);

	const hasErrors = ( eligibility?.errors.length ?? 0 ) > 0;

	// The modal only has something to show when there are blocking errors or
	// warnings to surface. A cleanly eligible site can start the transfer
	// directly, using the optimal (default) data center. The backport modal
	// keeps its existing behavior.
	const canStartTransferDirectly =
		! isBackport &&
		!! eligibility &&
		eligibility.is_eligible &&
		eligibility.errors.length === 0 &&
		Object.values( eligibility.warnings ).flat().length === 0;

	const startTransfer = ( options: { geo_affinity?: string } ) => {
		if ( isStartingTransfer ) {
			return;
		}

		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_confirm', {
			feature_id: tracksFeatureId,
		} );

		// The transfer starts here, from the customer's click, because the page that waits for it
		// doesn't start one that a link asks for without confirming first.
		recordTracksEvent( 'calypso_automated_transfer_initiate_transfer', { context: 'hosting' } );
		initiateTransfer( { context: 'hosting', geo_affinity: options.geo_affinity } );
	};

	const closeModal = () => {
		setIsModalOpen( false );
		onClose?.();
	};

	const renderActivationModal = () => {
		if ( ! isModalOpen ) {
			return null;
		}

		if ( isBackport ) {
			return (
				<Suspense fallback={ null }>
					<Modal
						className="hosting-feature-activation-modal"
						title={ __( 'One more step' ) }
						onRequestClose={ closeModal }
						size="medium"
					>
						<EligibilityWarnings
							onDismiss={ closeModal }
							onProceed={ startTransfer }
							showDataCenterPicker
							standaloneProceed
							context="hosting-features"
							inModal
							atomicTransferAction="hosting-features"
							disableContinueButton={ isStartingTransfer }
						/>
					</Modal>
				</Suspense>
			);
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
		canStartTransferDirectly,
		isStartingTransfer,
		startTransfer,
		openModal,
		activationModal: renderActivationModal(),
	};
}
