import { Icon } from '@wordpress/components';
import { check } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Text } from '../../../../components/text';
import type { ProgressStepList, StepNameValue } from '../../types';

import './style.scss';

interface ProgressProps {
	steps: ProgressStepList;
	currentStepName: StepNameValue;
}

export default function Progress( { steps, currentStepName }: ProgressProps ) {
	const stepEntries = Object.entries( steps );
	const currentStepIndex = stepEntries.findIndex( ( [ slug ] ) => slug === currentStepName );

	if ( stepEntries.length === 0 ) {
		return null;
	}

	return (
		<Stack gap="lg" align="center" justify="flex-start">
			{ stepEntries.map( ( [ slug, name ], index ) => {
				const isCompleted = index < currentStepIndex;
				const isCurrent = index === currentStepIndex;

				return (
					<Stack
						gap="sm"
						align="center"
						justify="flex-start"
						className="progress-step"
						key={ slug }
					>
						<div
							className={ clsx( 'progress-step__circle', {
								'progress-step__circle--completed': isCompleted,
								'progress-step__circle--current': isCurrent,
							} ) }
						>
							{ isCompleted ? <Icon icon={ check } size={ 20 } /> : index + 1 }
						</div>
						<Text
							className={ clsx( 'progress-step__label', {
								'progress-step__label--current': isCurrent,
							} ) }
						>
							{ name }
						</Text>
					</Stack>
				);
			} ) }
		</Stack>
	);
}
