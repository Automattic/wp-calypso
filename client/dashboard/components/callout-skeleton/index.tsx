import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../card';
import { TextSkeleton } from '../text-skeleton';

export function CalloutSkeleton() {
	return (
		<Card>
			<CardBody style={ { padding: '24px' } }>
				<Stack direction="column" gap="lg">
					<TextSkeleton length={ 15 } />
					<TextSkeleton length={ 30 } />
				</Stack>
			</CardBody>
		</Card>
	);
}
