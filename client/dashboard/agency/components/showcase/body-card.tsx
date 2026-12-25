import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../components/card';
import { Text } from '../../../components/text';
import type { ReactNode } from 'react';

import './accents.scss';
import './body-card.scss';

export default function BodyCard( {
	title,
	byline,
	description,
	tile,
	actions,
}: {
	title: string;
	byline: ReactNode;
	description?: string;
	tile: ReactNode;
	actions?: ReactNode;
} ) {
	return (
		<Card className="dashboard-body-card">
			<CardBody className="dashboard-body-card__body">
				<Stack
					direction="column"
					gap="md"
					justify="flex-start"
					className="dashboard-body-card__stack"
				>
					<Stack gap="md" align="center" justify="flex-start">
						{ tile }
						<Stack direction="column" className="dashboard-body-card__heading">
							<Text variant="heading-lg">{ title }</Text>
							<Text tone="muted" truncate className="dashboard-body-card__byline">
								{ byline }
							</Text>
						</Stack>
					</Stack>
					{ description && (
						<Text tone="muted" className="dashboard-body-card__description">
							{ description }
						</Text>
					) }
					{ actions && (
						<Stack
							direction="column"
							gap="md"
							align="flex-start"
							justify="flex-start"
							className="dashboard-body-card__foot"
						>
							{ actions }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
