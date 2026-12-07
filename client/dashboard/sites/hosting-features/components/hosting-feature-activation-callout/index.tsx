import { __experimentalText as Text, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Callout } from '../../../../components/callout';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import { useHostingFeatureActivation } from '../../hooks/use-hosting-feature-activation';
import HostingFeatureList from '../hosting-feature-list';
import illustrationDarkUrl from '../upsell-illustration/upsell-illustration-dark.svg';
import illustrationUrl from '../upsell-illustration/upsell-illustration.svg';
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
	const {
		canStartTransferDirectly,
		isStartingTransfer,
		startTransfer,
		openModal,
		activationModal,
	} = useHostingFeatureActivation( { site, feature, tracksFeatureId } );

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
			startTransfer( {} );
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
					<Text variant="muted">
						{ __(
							'Your plan includes a range of powerful hosting features. Activate them to get started.'
						) }
					</Text>

					<HostingFeatureList site={ site } />
				</>
			}
			actions={
				<Button
					variant="primary"
					size="compact"
					isBusy={ isStartingTransfer }
					disabled={ isStartingTransfer }
					onClick={ handleClick }
				>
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
