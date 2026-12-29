import { Stack } from '@wordpress/ui';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import type { ReactNode } from 'react';

export default function StepHeading( { step, children }: { step: number; children: ReactNode } ) {
	return (
		<Stack gap="md" align="center" justify="flex-start">
			<Stack
				gap="sm"
				align="center"
				justify="center"
				className="dashboard-marketplace-hosting__step-number"
				aria-hidden="true"
			>
				<Text variant="body-sm" className="dashboard-marketplace-hosting__step-number-label">
					{ step }
				</Text>
			</Stack>
			<Heading level={ 3 } variant="heading-lg">
				{ children }
			</Heading>
		</Stack>
	);
}
