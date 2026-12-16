import {
	__experimentalHeading as Heading,
	__experimentalText as Text,
} from '@wordpress/components';
import { Stack } from '@wordpress/ui';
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
				<Text size={ 12 } weight={ 500 } color="inherit">
					{ step }
				</Text>
			</Stack>
			<Heading level={ 3 } size={ 15 } weight={ 500 }>
				{ children }
			</Heading>
		</Stack>
	);
}
