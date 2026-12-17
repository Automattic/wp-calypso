import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { TextSkeleton } from '../../../../components/text-skeleton';

import '../../../components/showcase/body-card.scss';

// Matches the store card's shape so the grid doesn't jump once products load.
export default function ProductCardSkeleton() {
	return (
		<Card className="dashboard-body-card" aria-hidden="true">
			<CardBody className="dashboard-body-card__body">
				<Stack
					direction="column"
					gap="md"
					justify="flex-start"
					className="dashboard-body-card__stack"
				>
					<Stack gap="md" align="center" justify="flex-start">
						<span className="dashboard-marketplace-products__skeleton-tile" />
						<Stack direction="column" gap="xs">
							<TextSkeleton length={ 14 } />
							<TextSkeleton length={ 8 } />
						</Stack>
					</Stack>
					<Stack direction="column" gap="xs">
						<TextSkeleton length={ 30 } />
						<TextSkeleton length={ 22 } />
					</Stack>
					<TextSkeleton length={ 12 } />
					<Stack gap="md" align="center" justify="flex-start">
						<TextSkeleton length={ 10 } />
						<TextSkeleton length={ 10 } />
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}
