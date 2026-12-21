import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import type { ReactNode } from 'react';

export default function NewTabLabel( {
	children,
	justify = 'center',
}: {
	children: ReactNode;
	justify?: 'center' | 'flex-start';
} ) {
	return (
		<Stack gap="xs" align="center" justify={ justify } render={ <span /> }>
			<span>{ children }</span>
			<span aria-label={ __( '(opens in a new tab)' ) }>&#8599;</span>
		</Stack>
	);
}
