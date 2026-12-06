import { __experimentalText as Text, Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { Callout } from '../../../../components/callout';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import HostingFeatureList from '../hosting-feature-list';
import illustrationDarkUrl from '../upsell-illustration/upsell-illustration-dark.svg';
import illustrationUrl from '../upsell-illustration/upsell-illustration.svg';
import { useHostingFeatureActivation } from './use-hosting-feature-activation';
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
	const { activate, modal } = useHostingFeatureActivation( { site, feature, tracksFeatureId } );

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_impression', {
			feature_id: tracksFeatureId,
		} );
	}, [ recordTracksEvent, tracksFeatureId ] );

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
				<Button variant="primary" size="compact" onClick={ activate }>
					{ __( 'Activate' ) }
				</Button>
			}
		/>
	);

	return (
		<>
			{ callout }
			{ modal }
		</>
	);
}
