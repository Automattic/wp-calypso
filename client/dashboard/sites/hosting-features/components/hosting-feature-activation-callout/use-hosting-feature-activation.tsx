import { siteAutomatedTransfersEligibilityQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { lazy, Suspense, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { getCurrentDashboard } from '../../../../app/routing';
import { isDashboardBackport } from '../../../../utils/is-dashboard-backport';
import { redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import HostingFeatureActivationModal from '../hosting-feature-activation-modal';
import type { HostingFeatureSlug, Site } from '@automattic/api-core';
import type { ReactNode } from 'react';

const EligibilityWarnings = lazy( () => import( 'calypso/blocks/eligibility-warnings' ) );

interface HostingFeatureActivationOptions {
	site: Site;
	/** Feature the transfer waits for; omit to return once the site is Atomic. */
	feature?: HostingFeatureSlug;
	tracksFeatureId: string;
	/** Defaults to the current page. */
	redirectTo?: string;
	/** Whether to fetch eligibility. */
	enabled?: boolean;
}

/**
 * Starts the Atomic transfer, or opens the eligibility modal when there is something to show.
 */
export function useHostingFeatureActivation( {
	site,
	feature,
	tracksFeatureId,
	redirectTo,
	enabled = true,
}: HostingFeatureActivationOptions ): { activate: () => void; modal: ReactNode } {
	const { recordTracksEvent } = useAnalytics();
	const [ isModalOpen, setIsModalOpen ] = useState( false );
	const isBackport = isDashboardBackport();

	// Fetch eligibility early so a click can skip the modal when there is nothing
	// to show. The modal reuses this cached query, so it opens instantly.
	const { data: eligibility } = useQuery( {
		...siteAutomatedTransfersEligibilityQuery( site.ID ),
		enabled,
	} );

	const hasErrors = ( eligibility?.errors.length ?? 0 ) > 0;

	// Show the modal only for errors or warnings. Otherwise start the transfer
	// directly in the default data center. The backport always shows the modal.
	const canStartTransferDirectly =
		! isBackport &&
		!! eligibility &&
		eligibility.is_eligible &&
		eligibility.errors.length === 0 &&
		Object.values( eligibility.warnings ).flat().length === 0;

	const handleConfirm = ( options: { geo_affinity?: string } ) => {
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_confirm', {
			feature_id: tracksFeatureId,
		} );

		window.location.href = addQueryArgs( wpcomLink( '/setup/transferring-hosted-site' ), {
			siteId: String( site.ID ),
			...( feature && { feature } ),
			initiate_transfer_context: 'hosting',
			initiate_transfer_geo_affinity: options.geo_affinity || '',
			redirect_to: redirectTo ?? redirectToDashboardLink( { supportBackport: true } ),
			dashboard: getCurrentDashboard(),
		} );
	};

	const activate = () => {
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_click', {
			feature_id: tracksFeatureId,
			show_modal: ! canStartTransferDirectly,
		} );

		if ( canStartTransferDirectly ) {
			handleConfirm( {} );
			return;
		}

		setIsModalOpen( true );
	};

	const renderModal = () => {
		if ( ! isModalOpen ) {
			return null;
		}

		if ( isBackport ) {
			return (
				<Suspense fallback={ null }>
					<Modal
						className="hosting-feature-activation-modal"
						title={ __( 'One more step' ) }
						onRequestClose={ () => setIsModalOpen( false ) }
						size="medium"
					>
						<EligibilityWarnings
							onDismiss={ () => setIsModalOpen( false ) }
							onProceed={ handleConfirm }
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
					onRequestClose={ () => setIsModalOpen( false ) }
					size="medium"
				>
					<HostingFeatureActivationModal siteId={ site.ID } onProceed={ handleConfirm } />
				</Modal>
			</Suspense>
		);
	};

	return { activate, modal: renderModal() };
}
