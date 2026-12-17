import { __experimentalText as Text } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { Stack } from '@wordpress/ui';

function Column( { title, children }: { title?: string; children: React.ReactNode } ) {
	const isDesktop = useViewportMatch( 'medium' );
	return (
		<Stack
			direction="column"
			gap="lg"
			justify="flex-start"
			style={ { width: isDesktop ? '260px' : '100%' } }
		>
			{ title && (
				<Text variant="muted" size="subheadline" upperCase weight={ 500 }>
					{ title }
				</Text>
			) }
			{ children }
		</Stack>
	);
}

export default Column;
