import {
	__experimentalVStack as VStack,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';
import { Text } from '../text';
import type { IconListItemProps, ItemLayout } from './types';

import './icon-list-item.scss';

const LAYOUT_CONFIG: Record<
	ItemLayout,
	{
		Component: typeof HStack | typeof VStack;
		outerAlignment: string; // For Icon alignment within content
		innerAlignment: string | undefined;
		className?: string;
	}
> = {
	inline: {
		Component: HStack,
		outerAlignment: 'center',
		innerAlignment: undefined,
		className: undefined,
	},
	stacked: {
		Component: VStack,
		outerAlignment: 'flex-start',
		innerAlignment: 'flex-start',
		className: 'icon-list-item__content--wrap',
	},
};

function UnforwardedIconListItem(
	{
		title,
		description,
		decoration,
		suffix,
		className,
		density = 'medium',
		layout = 'inline',
		suffixAlignment = 'center',
		suffixSpacing,
	}: IconListItemProps,
	ref: React.ForwardedRef< HTMLSpanElement >
) {
	const densitySpacingMap = {
		low: 3,
		medium: 2,
		high: 1,
	};

	const iconSpacing = densitySpacingMap[ density ];
	const textSpacing = densitySpacingMap[ density ] / 2;
	const suffixGap = suffixSpacing ?? densitySpacingMap[ density ];
	const titleVariant = density === 'low' ? 'heading-lg' : 'heading-md';

	const layoutConfig = LAYOUT_CONFIG[ layout ];
	const { Component: LayoutComponent } = layoutConfig;

	// Description forces top alignment regardless of layout
	const outerAlignment = description ? 'flex-start' : layoutConfig.outerAlignment;
	const innerAlignment = suffixAlignment === 'top' ? 'flex-start' : layoutConfig.innerAlignment;

	return (
		<Stack
			direction="column"
			gap="sm"
			render={ <span ref={ ref } /> }
			className={ clsx( 'icon-list-item', className ) }
		>
			<HStack spacing={ iconSpacing } alignment={ outerAlignment } as="span">
				{ !! decoration && <span className="icon-list-item__decoration">{ decoration }</span> }
				<LayoutComponent
					className={ layoutConfig.className }
					alignment={ innerAlignment }
					{ ...( suffixAlignment === 'top' && { justify: 'space-between' } ) }
					spacing={ suffixGap }
					as="span"
				>
					<VStack spacing={ textSpacing } as="span">
						<Text variant={ titleVariant }>{ title }</Text>
						{ description && <Text tone="muted">{ description }</Text> }
					</VStack>
					{ suffix }
				</LayoutComponent>
			</HStack>
		</Stack>
	);
}

export const IconListItem = forwardRef( UnforwardedIconListItem );

export default IconListItem;
