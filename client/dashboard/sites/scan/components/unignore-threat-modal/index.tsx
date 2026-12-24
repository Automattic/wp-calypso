import { unignoreThreatMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Notice } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { CODEABLE_JETPACK_SCAN_URL } from '../../constants';
import { ThreatDescription } from '../threat-description';
import { ThreatsDetailCard } from '../threats-detail-card';
import type { Threat, Site } from '@automattic/api-core';
import type { RenderModalProps } from '@wordpress/dataviews';

interface UnignoreThreatModalProps extends RenderModalProps< Threat > {
	site: Site;
}

export function UnignoreThreatModal( { items, closeModal, site }: UnignoreThreatModalProps ) {
	const threat = items[ 0 ];
	const { recordTracksEvent } = useAnalytics();
	const unignoreThreat = useMutation(
		withSnackbar( unignoreThreatMutation( site.ID ), {
			success: __( 'Threat unignored.' ),
			error: __( 'Failed to unignore threat. Please try again.' ),
		} )
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_scan_unignore_threat_modal_open' );
	}, [ recordTracksEvent ] );

	const handleUnignoreThreat = () => {
		recordTracksEvent( 'calypso_dashboard_scan_unignore_threat_click' );
		unignoreThreat.mutate( threat.id, {
			onSuccess: () => {
				closeModal?.();
				recordTracksEvent( 'calypso_dashboard_scan_unignore_threat_success' );
			},
			onError: () => {
				closeModal?.();
				recordTracksEvent( 'calypso_dashboard_scan_unignore_threat_failed' );
			},
		} );
	};

	const handleCodeableClick = () => {
		recordTracksEvent( 'calypso_dashboard_scan_codeable_estimate_click' );
	};

	return (
		<Stack direction="column" gap="lg">
			<Text tone="muted">{ __( 'Jetpack will be unignoring the following threat:' ) }</Text>
			<ThreatsDetailCard threats={ [ threat ] } />
			<ThreatDescription threat={ threat } site={ site } />
			<Notice variant="warning">
				{ createInterpolateElement(
					__(
						'By unignoring this threat you confirm that you have reviewed the detected code and assume the risks of keeping a potentially malicious file on your site as an active threat. If you are unsure please request an estimate with <codeable />.'
					),
					{
						codeable: (
							<Link openInNewTab href={ CODEABLE_JETPACK_SCAN_URL } onClick={ handleCodeableClick }>
								Codeable
							</Link>
						),
					}
				) }
			</Notice>
			<ButtonStack justify="flex-end">
				<Button variant="tertiary" onClick={ closeModal }>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					variant="primary"
					onClick={ handleUnignoreThreat }
					isBusy={ unignoreThreat.isPending }
					disabled={ unignoreThreat.isPending }
				>
					{ __( 'Unignore threat' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
