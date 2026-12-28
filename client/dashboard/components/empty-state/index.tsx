import { useViewportMatch } from '@wordpress/compose';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ActionList } from '../action-list';
import { Card, CardBody } from '../card';
import { Heading } from '../heading';
import { Text } from '../text';
import type { ActionItemProps } from '../action-list/types';

import './style.scss';

function EmptyState( { children }: { children?: ReactNode } ) {
	return (
		<Stack
			direction="column"
			gap="2xl"
			align="center"
			justify="center"
			className="dashboard-empty-state"
		>
			{ children }
		</Stack>
	);
}

function EmptyStateWrapper( {
	isBorderless = false,
	isCompact = false,
	children,
}: {
	isBorderless?: boolean;
	isCompact?: boolean;
	children: ReactNode;
} ) {
	const cardRef = useRef< HTMLDivElement >( null );

	// Calculate the vertical offset once on mount to set a consistent min-height.
	// This keeps the visual layout stable between view transitions. It's fine if
	// the wrapper expands beyond this initial calculation after layout changes.
	useLayoutEffect( () => {
		if ( isCompact || ! cardRef.current ) {
			return;
		}
		const rect = cardRef.current.getBoundingClientRect();
		cardRef.current.style.setProperty( '--dashboard-empty-state-offset', `${ rect.top }px` );
	}, [ isCompact ] );

	const className = clsx( 'dashboard-empty-state__wrapper', {
		'is-compact': isCompact,
	} );

	return (
		<Card ref={ cardRef } className={ className } isBorderless={ isBorderless }>
			<CardBody>
				<Stack
					direction="column"
					gap="2xl"
					align="center"
					justify="center"
					className="dashboard-empty-state__wrapper-content"
				>
					{ children }
				</Stack>
			</CardBody>
		</Card>
	);
}

function EmptyStateTitle( { children }: { children: ReactNode } ) {
	return (
		<Heading level={ 2 } variant="heading-xl" className="dashboard-empty-state__title">
			{ children }
		</Heading>
	);
}

function EmptyStateDescription( { children }: { children: ReactNode } ) {
	return (
		<Text tone="muted" className="dashboard-empty-state__description">
			{ children }
		</Text>
	);
}

function EmptyStateHeader( { children }: { children: ReactNode } ) {
	return (
		<Stack direction="column" gap="sm" align="center" justify="center">
			{ children }
		</Stack>
	);
}

function EmptyStateContent( { children }: { children: ReactNode } ) {
	return (
		<Stack direction="column" gap="xl" className="dashboard-empty-state__content">
			{ children }
		</Stack>
	);
}

function EmptyStateActionList( { children }: { children?: ReactNode } ) {
	return <ActionList>{ children }</ActionList>;
}

function EmptyStateActionItem( props: ActionItemProps ) {
	const isMobile = useViewportMatch( 'mobile', '<' );

	if ( isMobile ) {
		return <ActionList.ActionItem { ...props } layout="stacked" />;
	}

	return <ActionList.ActionItem { ...props } />;
}

const EmptyStateWithStatics = Object.assign( EmptyState, {
	Wrapper: EmptyStateWrapper,
	Title: EmptyStateTitle,
	Description: EmptyStateDescription,
	Header: EmptyStateHeader,
	Content: EmptyStateContent,
	ActionList: EmptyStateActionList,
	ActionItem: EmptyStateActionItem,
} );

export default EmptyStateWithStatics;
