import { __experimentalHStack as HStack } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { Text } from '../text';
import { TextSkeleton } from '../text-skeleton';

interface SwitcherItemProps {
	media?: React.ReactNode;
	title: React.ReactNode;
	description?: React.ReactNode;
	spacing?: number;
}

export default function SwitcherItem( { media, title, description, spacing }: SwitcherItemProps ) {
	const titleElement = (
		<Text
			className="switcher-item__title"
			weight={ 500 }
			truncate
			numberOfLines={ 1 }
			style={ { color: 'inherit' } }
		>
			{ title }
		</Text>
	);

	if ( ! media && ! description ) {
		return titleElement;
	}

	return (
		<HStack justify="flex-start" alignment="center" expanded spacing={ spacing }>
			{ media }
			<Stack direction="column">
				{ titleElement }
				{ description && (
					<Text className="switcher-item__description" variant="muted" truncate numberOfLines={ 1 }>
						{ description }
					</Text>
				) }
			</Stack>
		</HStack>
	);
}

interface SwitcherItemSkeletonProps {
	hasMedia: boolean;
	hasDescription: boolean;
	mediaSize?: number;
	titleLength: number;
	descriptionLength?: number;
	spacing?: number;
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
