import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Callout } from '../../../../components/callout';
import { Text } from '../../../../components/text';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import { useHostingFeatureActivation } from '../../hooks/use-hosting-feature-activation';
import illustrationDarkUrl from '../../images/upsell-illustration-dark.svg';
import illustrationUrl from '../../images/upsell-illustration.svg';
import { DataCenterForm } from '../hosting-feature-activation-modal/data-center-form';
import HostingFeatureList from '../hosting-feature-list';
import type { HostingFeatureSlug, Site } from '@automattic/api-core';

interface ActivationCalloutProps {
	site: Site;
	feature: HostingFeatureSlug;
	tracksFeatureId: string;
}

export default function ActivationCallout( {
	site,
	feature,
	tracksFeatureId,
}: ActivationCalloutProps ) {
	const { recordTracksEvent } = useAnalytics();
	const { canStartTransferDirectly, startTransfer, openModal, activationModal } =
		useHostingFeatureActivation( { site, feature, tracksFeatureId } );
	const [ geoAffinity, setGeoAffinity ] = useState( '' );

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_impression', {
			feature_id: tracksFeatureId,
		} );
	}, [ recordTracksEvent, tracksFeatureId ] );

	const handleClick = () => {
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_click', {
			feature_id: tracksFeatureId,
			show_modal: ! canStartTransferDirectly,
		} );

		if ( canStartTransferDirectly ) {
			startTransfer( { geo_affinity: geoAffinity } );
			return;
		}

		openModal();
	};

	const callout = (
		<Callout
			image={ <ThemedIllustration light={ illustrationUrl } dark={ illustrationDarkUrl } /> }
			title={ __( 'Activate hosting features' ) }
			description={
				<>
					<Text tone="muted">
						{ __(
							'Your plan includes a range of powerful hosting features. Activate them to get started.'
						) }
					</Text>

					<HostingFeatureList site={ site } />

					{ /* Otherwise the button opens the modal, which has its own form. */ }
					{ canStartTransferDirectly && (
						<DataCenterForm
							value={ geoAffinity }
							onChange={ setGeoAffinity }
							tracksLocation="callout"
						/>
					) }
				</>
			}
			actions={
				<Button variant="primary" size="compact" onClick={ handleClick }>
					{ __( 'Activate' ) }
				</Button>
			}
		/>
	);

	return (
		<>
			{ callout }
			{ activationModal }
		</>
	);
}
