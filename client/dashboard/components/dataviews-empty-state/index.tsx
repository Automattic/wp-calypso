import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../button-stack';
import './style.scss';
import { Text } from '../text';
import type { ReactNode } from 'react';

interface DataViewsEmptyStateProps {
	actions?: ReactNode;
	description: string;
	illustration?: ReactNode;
	title: string;
}

export function DataViewsEmptyState( {
	actions,
	title,
	illustration,
	description,
}: DataViewsEmptyStateProps ) {
	return (
		<Stack
			direction="column"
			gap="xl"
			align="center"
			justify="center"
			className="dashboard-dataviews-empty-state"
		>
			{ illustration }
			<Stack direction="column" gap="sm" align="center" justify="center">
				<div className="dashboard-dataviews-empty-state__heading">{ title }</div>
				<Text align="center" className="dashboard-dataviews-empty-state__sub-heading">
					{ description }
				</Text>
			</Stack>
			{ actions && (
				<ButtonStack justify="center" wrap>
					{ actions }
				</ButtonStack>
			) }
		</Stack>
	);
}
