import { __experimentalText as Text } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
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
				as="code"
				size="small"
				truncate
				numberOfLines={ 1 }
				style={ {
					color: 'currentColor',
				} }
			>
				{ branchName }
			</Text>
		</Stack>
	);
}
