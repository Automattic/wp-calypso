import { siteAutomatedTransfersEligibilityQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useHelpCenter } from '../../../../app/help-center';
import { ButtonStack } from '../../../../components/button-stack';
import ComponentViewTracker from '../../../../components/component-view-tracker';
import { Text } from '../../../../components/text';
import { DataCenterForm } from './data-center-form';
import {
	hasAnyBlockingError as getHasAnyBlockingError,
	hasHoldingError as getHasHoldingError,
	EligibilityErrors,
	ErrorContentInfo,
} from './error-content-info';
import { WarningContentInfo } from './warning-content-info';

import './style.scss';

export default function HostingFeatureActivationModal( {
	siteId,
	onProceed,
	isProceeding = false,
}: {
	siteId: number;
	onProceed: ( options: { geo_affinity?: string } ) => void;
	isProceeding?: boolean;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { data } = useSuspenseQuery( siteAutomatedTransfersEligibilityQuery( siteId ) );
	const { setShowHelpCenter } = useHelpCenter();
	const [ selectedGeoAffinity, setSelectedGeoAffinity ] = useState( '' );

	if ( ! data ) {
		return null;
	}

	const errors = data.errors;
	const warnings = data.warnings;
	const isEligible = data.is_eligible;
	const needsPlanUpgrade = getHasHoldingError( errors, EligibilityErrors.NO_BUSINESS_PLAN );
	const hasAnyBlockingError = getHasAnyBlockingError( errors );
	const cannotActivate = ! isEligible && ! needsPlanUpgrade;

	function handleGetHelp() {
		setShowHelpCenter( true );
		recordTracksEvent( 'calypso_dashboard_hosting_feature_activation_modal_help_center_click' );
	}

	function getContent() {
		const flattenedWarnings = Object.values( warnings ).flat();
		return (
			<>
				{ errors.length > 0 && <ErrorContentInfo errors={ errors } /> }
				{ flattenedWarnings.length > 0 && ! hasAnyBlockingError && (
					<WarningContentInfo warnings={ warnings } />
				) }
			</>
		);
	}

	function handleClick() {
		onProceed( { geo_affinity: selectedGeoAffinity } );
	}

	return (
		<>
			<ComponentViewTracker eventName="calypso_dashboard_hosting_feature_activation_modal_impression" />
			<Stack direction="column" gap="xl">
				<Stack direction="column" gap="md">
					{ isEligible && ! hasAnyBlockingError && (
						<Text>
							{ __(
								'To turn hosting features on, we’ll need to move your site over to WordPress.com’s advanced managed cloud hosting.'
							) }
						</Text>
					) }
					{ getContent() }
				</Stack>
				{ isEligible && ! hasAnyBlockingError && (
					<DataCenterForm
						value={ selectedGeoAffinity }
						onChange={ ( value ) => setSelectedGeoAffinity( value ) }
					/>
				) }
				<ButtonStack justify="space-between">
					<Button variant="link" onClick={ handleGetHelp }>
						{ __( 'Need help?' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isProceeding }
						disabled={ cannotActivate || isProceeding }
						onClick={ handleClick }
					>
						{ needsPlanUpgrade ? __( 'Upgrade and continue' ) : __( 'Activate hosting features' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</>
	);
}
