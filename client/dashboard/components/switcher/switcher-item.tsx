import { Stack } from '@wordpress/ui';
import { Text } from '../text';
import { TextSkeleton } from '../text-skeleton';
import type { SwitcherLoadingState } from './types';

import './switcher-content.scss';

interface SwitcherItemProps {
	media?: React.ReactNode;
	title: React.ReactNode;
	description?: React.ReactNode;
	spacing?: SwitcherLoadingState[ 'spacing' ];
}

export default function SwitcherItem( { media, title, description, spacing }: SwitcherItemProps ) {
	const titleElement = (
		<Text
			variant="heading-md"
			className="switcher-item__title"
			truncate
			style={ { color: 'inherit' } }
		>
			{ title }
		</Text>
	);

	if ( ! media && ! description ) {
		return titleElement;
	}

	return (
		<Stack gap={ spacing ?? 'sm' } align="center" justify="flex-start" className="switcher-item">
			{ media }
			<Stack direction="column">
				{ titleElement }
				{ description && (
					<Text tone="muted" truncate className="switcher-item__description">
						{ description }
					</Text>
				) }
			</Stack>
		</Stack>
	);
}

interface SwitcherItemSkeletonProps {
	hasMedia: boolean;
	hasDescription: boolean;
	mediaSize?: number;
	titleLength: number;
	descriptionLength?: number;
	spacing?: SwitcherLoadingState[ 'spacing' ];
}

export function SwitcherItemSkeleton( {
	hasMedia,
	hasDescription,
	mediaSize = 32,
	titleLength,
	descriptionLength = titleLength + 2,
	spacing,
}: SwitcherItemSkeletonProps ) {
	return (
		<SwitcherItem
			spacing={ spacing }
			media={
				hasMedia ? (
					<div
						className="switcher-item__media-skeleton"
						style={ { width: mediaSize, height: mediaSize } }
					/>
				) : undefined
			}
			title={ <TextSkeleton length={ titleLength } /> }
			description={ hasDescription ? <TextSkeleton length={ descriptionLength } /> : undefined }
		/>
	);
}
