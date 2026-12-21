import { StepType, type ProgressStepList, type DomainTransferStepsMap } from '../types';
import type { DomainConnectionSetupModeValue } from '@automattic/api-core';

export const getProgressStepList = (
	mode: DomainConnectionSetupModeValue,
	stepsDefinition: DomainTransferStepsMap
): ProgressStepList => {
	const modeSteps = Object.fromEntries(
		Object.entries( stepsDefinition ).filter(
			( [ , pageDefinition ] ) => pageDefinition.mode === mode
		)
	);

	let step = Object.values( modeSteps ).find(
		( pageDefinition ) => pageDefinition.stepType === StepType.START
	);

	const stepList = [];
	while ( step?.next ) {
		const found = Object.entries( modeSteps ).find( ( [ slug ] ) => slug === step?.next );

		if ( ! found ) {
			break;
		}

		const [ nextSlug, nextStep ] = found;
		stepList.push( [ nextSlug, nextStep.name ] );

		step = nextStep;
	}

	return Object.fromEntries( stepList );
};
