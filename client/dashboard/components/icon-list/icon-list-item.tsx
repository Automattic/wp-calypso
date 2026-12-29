import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { forwardRef } from 'react';
import { Text } from '../text';
import type { IconListItemProps, ItemLayout } from './types';

import './icon-list-item.scss';

const LAYOUT_CONFIG: Record<
	ItemLayout,
	{
		direction: 'row' | 'column';
		outerAlignment: string; // For Icon alignment within content
		innerAlignment: string;
		justify: string;
		className: string;
	}
> = {
	inline: {
		direction: 'row',
		outerAlignment: 'center',
		innerAlignment: 'center',
		justify: 'space-between',
		className: 'icon-list-item__content--inline',
	},
	stacked: {
		direction: 'column',
		outerAlignment: 'flex-start',
		innerAlignment: 'flex-start',
		justify: 'center',
		className: 'icon-list-item__content--wrap',
	},
};

const DENSITY_GAP = {
	low: 'md',
	medium: 'sm',
	high: 'xs',
} as const;

const DENSITY_TEXT_GAP = {
	low: '6px',
	high: '2px',
} as const;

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
	const iconGap = DENSITY_GAP[ density ];
	const suffixGap = suffixSpacing ?? DENSITY_GAP[ density ];
	const titleVariant = density === 'low' ? 'heading-lg' : 'heading-md';

	const layoutConfig = LAYOUT_CONFIG[ layout ];

	// Description forces top alignment regardless of layout
	const outerAlignment = description ? 'flex-start' : layoutConfig.outerAlignment;
	const innerAlignment = suffixAlignment === 'top' ? 'flex-start' : layoutConfig.innerAlignment;
	const innerJustify = suffixAlignment === 'top' ? 'space-between' : layoutConfig.justify;

	return (
		<Stack
			direction="column"
			gap="sm"
			render={ <span ref={ ref } /> }
			className={ clsx( 'icon-list-item', className ) }
		>
			<Stack
				gap={ iconGap }
				align={ outerAlignment }
				justify="center"
				render={ <span /> }
				className="icon-list-item__row"
			>
				{ !! decoration && <span className="icon-list-item__decoration">{ decoration }</span> }
				<Stack
					direction={ layoutConfig.direction }
					gap={ suffixGap }
					align={ innerAlignment }
					justify={ innerJustify }
					render={ <span /> }
					className={ layoutConfig.className }
				>
					<Stack
						direction="column"
						gap={ density === 'medium' ? 'xs' : undefined }
						render={
							<span
								style={ density === 'medium' ? undefined : { gap: DENSITY_TEXT_GAP[ density ] } }
							/>
						}
					>
						<Text variant={ titleVariant }>{ title }</Text>
						{ description && <Text tone="muted">{ description }</Text> }
					</Stack>
					{ suffix }
				</Stack>
			</Stack>
		</Stack>
	);
}

export const IconListItem = forwardRef( UnforwardedIconListItem );

export default IconListItem;
