import { InputLayout, ValidatedInputControl } from '@wordpress/ui';
import { Text } from '../../components/text';
import type React from 'react';

export default function SuffixInputControl( {
	suffix,
	...props
}: React.ComponentProps< typeof ValidatedInputControl > ) {
	return (
		<ValidatedInputControl
			{ ...props }
			suffix={
				<InputLayout.Slot>
					<Text variant="muted" style={ { whiteSpace: 'nowrap' } }>
						{ suffix }
					</Text>
				</InputLayout.Slot>
			}
		/>
	);
}
