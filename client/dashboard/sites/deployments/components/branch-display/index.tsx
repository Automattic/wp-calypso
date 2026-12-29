import { Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import BranchIcon from '../branch-icon';

interface BranchDisplayProps {
	branchName: string;
	color?: string;
}

export function BranchDisplay( {
	branchName,
	color = 'var( --dashboard-subtle__color, #3b3b3b )',
}: BranchDisplayProps ) {
	return (
		<Stack gap="xs" align="center" justify="flex-start" style={ { color } }>
			<BranchIcon width={ 16 } height={ 16 } style={ { flexShrink: 0 } } />
			<Text
				variant="body-sm"
				truncate
				render={ <code /> }
				style={ {
					color: 'currentColor',
				} }
			>
				{ branchName }
			</Text>
		</Stack>
	);
}
