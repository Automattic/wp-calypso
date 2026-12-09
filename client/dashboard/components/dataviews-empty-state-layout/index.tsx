import { __experimentalVStack as VStack } from '@wordpress/components';
import { EmptyState as DesignSystemEmptyState } from '@wordpress/ui';
import { Card, CardBody } from '../card';
import EmptyState from '../empty-state';
import type { ReactNode } from 'react';

interface DataViewsEmptyStateLayoutProps {
	title: string;
	description: ReactNode;
	children?: ReactNode;
	isBorderless?: boolean;
	/**
	 * Renders a card that is only as tall as its content, for screens where
	 * the empty state should not fill the page.
	 */
	isCompact?: boolean;
}

export function DataViewsEmptyStateLayout( {
	title,
	description,
	isBorderless,
	isCompact,
	children,
}: DataViewsEmptyStateLayoutProps ) {
	if ( isCompact ) {
		return (
			<Card isBorderless={ isBorderless }>
				<CardBody>
					<VStack alignment="center">
						<DesignSystemEmptyState.Root>
							<DesignSystemEmptyState.Title>{ title }</DesignSystemEmptyState.Title>
							<DesignSystemEmptyState.Description>
								{ description }
							</DesignSystemEmptyState.Description>
							{ !! children && (
								<DesignSystemEmptyState.Actions>{ children }</DesignSystemEmptyState.Actions>
							) }
						</DesignSystemEmptyState.Root>
					</VStack>
				</CardBody>
			</Card>
		);
	}

	return (
		<EmptyState.Wrapper isBorderless={ isBorderless }>
			<EmptyState>
				<EmptyState.Header>
					<EmptyState.Title>{ title }</EmptyState.Title>
					<EmptyState.Description>{ description }</EmptyState.Description>
				</EmptyState.Header>
				{ !! children && <EmptyState.Content>{ children }</EmptyState.Content> }
			</EmptyState>
		</EmptyState.Wrapper>
	);
}
