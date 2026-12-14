import { Stack } from '@wordpress/ui';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { TextSkeleton } from '../../../../components/text-skeleton';

export function BackupDetailsSkeleton() {
	return (
		<Card>
			<CardHeader direction="column" expanded={ false }>
				<SectionHeader title={ <TextSkeleton length={ 20 } /> } />
			</CardHeader>
			<CardBody style={ { minHeight: '300px' } }>
				<Stack direction="column" gap="lg">
					<TextSkeleton length={ 35 } />
					<Stack gap="xs" align="center" justify="space-between">
						<TextSkeleton length={ 25 } />
					</Stack>
					<Stack direction="column" gap="sm">
						<TextSkeleton length={ 15 } />
						<TextSkeleton length={ 18 } />
						<TextSkeleton length={ 12 } />
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}
