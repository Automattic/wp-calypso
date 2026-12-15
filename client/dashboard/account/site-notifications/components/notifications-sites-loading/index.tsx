import { Spinner } from '@wordpress/components';
import { Stack } from '@wordpress/ui';

export const Loading = ( { style }: { style?: React.CSSProperties } ) => {
	return (
		<Stack gap="sm" align="center" justify="center" style={ style }>
			<Spinner />
		</Stack>
	);
};
