import { Stack } from '@wordpress/ui';
import { Fragment } from 'react';
import Divider from '../../../../components/divider';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';

interface Stat {
	label: string;
	value: string;
}

export default function StatList( { stats, isLoading }: { stats: Stat[]; isLoading?: boolean } ) {
	return (
		<Stack direction="column" gap="sm">
			{ stats.map( ( stat ) => (
				<Fragment key={ stat.label }>
					<Stack gap="sm" align="center" justify="space-between">
						<Text tone="muted">{ stat.label }</Text>
						<Text variant="heading-md">
							<TextBlur isBlurred={ !! isLoading } length={ 5 }>
								{ stat.value }
							</TextBlur>
						</Text>
					</Stack>
					<Divider style={ { color: 'var(--dashboard-header__divider-color)' } } />
				</Fragment>
			) ) }
		</Stack>
	);
}
