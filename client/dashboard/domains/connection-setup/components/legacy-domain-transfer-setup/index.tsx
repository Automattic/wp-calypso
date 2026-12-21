import { domainInboundTransferStatusQuery, domainQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import {
	transferLockedDomainStepsDefinition,
	transferUnlockedDomainStepsDefinition,
} from '../../constants';
import { DomainTransferStepsMap, StepName, type StepNameValue } from '../../types';
import { getProgressStepList } from '../../utils/progress-step-list';
import Progress from '../progress';

/**
 * The step-by-step transfer setup that the `domain-transfer-redesign` flag replaces.
 */
export default function LegacyDomainTransferSetup( {
	domainName,
	initialStepName,
}: {
	domainName: string;
	initialStepName?: string;
} ) {
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );

	const { data: inboundTransferStatusInfo } = useSuspenseQuery(
		domainInboundTransferStatusQuery( domainName )
	);

	const [ currentStepName, setCurrentStepName ] = useState< StepNameValue >( () =>
		initialStepName ? ( initialStepName as StepNameValue ) : StepName.TRANSFER_START
	);

	const [ stepsDefinition ] = useState< DomainTransferStepsMap >( () =>
		inboundTransferStatusInfo.unlocked === true
			? transferUnlockedDomainStepsDefinition
			: transferLockedDomainStepsDefinition
	);

	const currentStep = stepsDefinition[ currentStepName as StepNameValue ];
	if ( ! currentStep ) {
		return null;
	}

	const setNextStepName = () => {
		const next = stepsDefinition[ currentStepName as StepNameValue ]?.next;
		if ( next ) {
			setCurrentStepName( next );
		}
	};

	const goBack = () => {
		if ( currentStep.prev ) {
			setCurrentStepName( currentStep.prev );
		}
	};

	const showProgress = Object.keys(
		getProgressStepList( currentStep.mode, stepsDefinition )
	).includes( currentStepName as string );

	const StepsComponent = currentStep.component;

	if ( StepsComponent === null ) {
		return null;
	}

	return (
		<PageLayout size="small" header={ <PageHeader title={ __( 'Domain name transfer setup' ) } /> }>
			{ currentStep.prev && (
				<Stack gap="sm" align="center" justify="space-between">
					<Button icon={ isRTL() ? chevronRight : chevronLeft } onClick={ goBack }>
						{ __( 'Back' ) }
					</Button>
				</Stack>
			) }
			{ showProgress && (
				<Progress
					steps={ getProgressStepList( currentStep.mode, stepsDefinition ) }
					currentStepName={ currentStepName }
				/>
			) }
			<Stack direction="column" gap="xl">
				<StepsComponent
					domainName={ domainName }
					stepName={ currentStepName }
					stepType={ currentStep.stepType }
					mode={ currentStep.mode }
					onNextStep={ setNextStepName }
					inboundTransferStatusInfo={ inboundTransferStatusInfo }
					siteId={ domain.blog_id }
				/>
			</Stack>
		</PageLayout>
	);
}
