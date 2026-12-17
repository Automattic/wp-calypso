import { __experimentalHeading as Heading } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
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
			<Heading level={ 3 } size={ 15 } weight={ 500 }>
				{ children }
			</Heading>
		</Stack>
	);
}
