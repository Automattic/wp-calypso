import { __experimentalText as Text } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { Children, forwardRef } from 'react';
import { Card, CardBody } from '../card';
import IconListItem from './icon-list-item';
import type { IconListProps } from './types';

import './style.scss';

function UnforwardedIconList(
	{ title, description, children }: IconListProps,
	ref: React.ForwardedRef< HTMLDivElement >
) {
	// Hide component if there are no children
	if ( ! children || Children.count( children ) === 0 ) {
		return null;
	}

	return (
		<Card className="icon-list" ref={ ref }>
			<CardBody>
				{ ( title || description ) && (
					<Stack direction="column" gap="sm" className="icon-list__heading">
						{ title && (
							<Text size="15px" weight={ 500 } lineHeight="20px">
								{ title }
							</Text>
						) }
						{ description && (
							<Text variant="muted" lineHeight="20px">
								{ description }
							</Text>
						) }
					</Stack>
				) }
				<Stack direction="column" className="icon-list__items">
					{ children }
				</Stack>
			</CardBody>
		</Card>
	);
}

export const IconList = Object.assign( forwardRef( UnforwardedIconList ), {
	/**
	 * Renders an item inside the `IconList` component.
	 */
	Item: Object.assign( IconListItem, {
		displayName: 'IconList.Item',
	} ),
} );

export default IconList;
