import { Stack } from '@wordpress/ui';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { TextSkeleton } from '../../../../components/text-skeleton';

/**
 * A group of rules while the list loads.
 */
export default function RulesSkeleton() {
	return (
		<Card>
			<CardHeader>
				<Stack direction="column" gap="xs">
					<TextSkeleton length={ 12 } />
					<TextSkeleton length={ 40 } />
				</Stack>
			</CardHeader>
			<CardBody>
				<Stack direction="column" gap="xs">
					<TextSkeleton length={ 40 } />
					<TextSkeleton length={ 25 } />
				</Stack>
			</CardBody>
		</Card>
	);
}
