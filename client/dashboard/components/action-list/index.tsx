import { Stack } from '@wordpress/ui';
import { Children, forwardRef } from 'react';
import { Card, CardBody } from '../card';
import { Text } from '../text';
import ActionItem from './action-item';
import type { ActionListProps } from './types';

import './style.scss';

function UnforwardedActionList(
	{ title, description, children }: ActionListProps,
	ref: React.ForwardedRef< HTMLDivElement >
) {
	// Hide component if there are no children
	if ( ! children || Children.count( children ) === 0 ) {
		return null;
	}

	return (
		<Card className="action-list" ref={ ref }>
			<CardBody>
				{ ( title || description ) && (
					<Stack direction="column" gap="sm" className="action-list__heading">
						{ title && <Text variant="heading-lg">{ title }</Text> }
						{ description && <Text tone="muted">{ description }</Text> }
					</Stack>
				) }
				<Stack direction="column" className="action-list__actions">
					{ children }
				</Stack>
			</CardBody>
		</Card>
	);
}

export const ActionList = Object.assign( forwardRef( UnforwardedActionList ), {
	/**
	 * Renders a action item inside the `ActionList` component.
	 */
	ActionItem: Object.assign( ActionItem, {
		displayName: 'ActionList.ActionItem',
	} ),
} );

export default ActionList;
