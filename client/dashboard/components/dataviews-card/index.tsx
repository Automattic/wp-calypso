import clsx from 'clsx';
import { forwardRef } from 'react';
import { Card, CardBody } from '../card';

import './style.scss';

interface DataViewsCardProps {
	className?: string;
	/**
	 * Styles each row's inline actions as links and, in table layout, shows them without hover.
	 */
	hasVisibleActions?: boolean;
	children: React.ReactNode;
}

function UnforwardedDataViewsCard(
	{ className, hasVisibleActions, children }: DataViewsCardProps,
	ref: React.ForwardedRef< HTMLDivElement >
) {
	return (
		<Card
			ref={ ref }
			className={ clsx( className, hasVisibleActions && 'dataviews-card--has-visible-actions' ) }
		>
			<CardBody>{ children }</CardBody>
		</Card>
	);
}

export const DataViewsCard = forwardRef( UnforwardedDataViewsCard );
