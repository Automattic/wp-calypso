import { useViewportMatch } from '@wordpress/compose';
import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';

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
				<Text variant="heading-sm" tone="muted">
					{ title }
				</Text>
			) }
			{ children }
		</Stack>
	);
}

export default Column;
