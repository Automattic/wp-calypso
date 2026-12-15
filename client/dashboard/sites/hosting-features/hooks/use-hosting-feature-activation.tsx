import { siteAutomatedTransfersEligibilityQuery } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { lazy, Suspense, useCallback, useState } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { getCurrentDashboard } from '../../../app/routing';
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
	const isBackport = isDashboardBackport();
	const openModal = useCallback( () => setIsModalOpen( true ), [] );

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
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_confirm', {
			feature_id: tracksFeatureId,
		} );

		browserLocation.assign(
			addQueryArgs( wpcomLink( '/setup/transferring-hosted-site' ), {
				siteId: String( site.ID ),
				...( feature && { feature } ),
				initiate_transfer_context: 'hosting',
				initiate_transfer_geo_affinity: options.geo_affinity || '',
				redirect_to: redirectTo ?? redirectToDashboardLink( { supportBackport: true } ),
				dashboard: getCurrentDashboard(),
			} )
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
					<HostingFeatureActivationModal siteId={ site.ID } onProceed={ startTransfer } />
				</Modal>
			</Suspense>
		);
	};

	return {
		isEligibilityPending,
		canStartTransferDirectly,
		startTransfer,
		openModal,
		activationModal: renderActivationModal(),
	};
}
