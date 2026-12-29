import { Button, Icon } from '@wordpress/components';
import { check } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { Card, CardBody, CardMedia } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import NewTabLabel from '../../../components/new-tab-label';
import type { CSSProperties, ReactNode } from 'react';

export type DevToolImagePosition = 'center' | 'bottom-left' | 'bottom-right';

const IMAGE_POSITION_STYLES: Record< DevToolImagePosition, CSSProperties > = {
	center: { alignItems: 'center', justifyContent: 'center' },
	'bottom-left': { alignItems: 'flex-end', justifyContent: 'flex-start' },
	'bottom-right': { alignItems: 'flex-end', justifyContent: 'flex-end' },
};

interface DevToolSectionProps {
	name: string;
	badge: string;
	tagline: string;
	description: string;
	features: string[];
	cta: {
		label: string;
		href: string;
		onClick: () => void;
	};
	image?: string;
	imagePosition?: DevToolImagePosition;
	/** Custom media shown in place of `image`, e.g. a static illustration. */
	media?: ReactNode;
}

export default function DevToolSection( {
	name,
	badge,
	tagline,
	description,
	features,
	cta,
	image,
	imagePosition = 'center',
	media,
}: DevToolSectionProps ) {
	return (
		<Card size="large">
			<CardMedia
				style={ {
					display: 'flex',
					aspectRatio: '8 / 5',
					backgroundColor: 'var( --dashboard-resource-media__background-color )',
					...IMAGE_POSITION_STYLES[ imagePosition ],
					// CardMedia hides overflow, so let custom media grow past 8 / 5 on narrow cards.
					...( media && { minHeight: 'min-content', paddingBlock: 24 } ),
				} }
			>
				{ media ?? (
					<img src={ image } alt="" style={ { width: 'auto', maxWidth: '100%', height: '84%' } } />
				) }
			</CardMedia>
			<CardBody>
				<Stack direction="column" gap="lg" align="flex-start">
					<Stack direction="column" gap="sm">
						<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
							<Heading level={ 2 } variant="heading-xl">
								{ name }
							</Heading>
							<Badge intent="draft">{ badge }</Badge>
						</Stack>
						<Text variant="heading-md">{ tagline }</Text>
					</Stack>
					<Text variant="body-lg">{ description }</Text>
					<Stack
						direction="column"
						gap="xs"
						render={ <ul /> }
						role="list"
						style={ { margin: 0, padding: 0, listStyle: 'none' } }
					>
						{ features.map( ( feature ) => (
							<Stack
								gap="xs"
								align="flex-start"
								justify="flex-start"
								render={ <li /> }
								key={ feature }
							>
								<Icon
									icon={ check }
									size={ 24 }
									style={ { flexShrink: 0, color: 'var(--wp-admin-theme-color)' } }
								/>
								<Text variant="body-lg">{ feature }</Text>
							</Stack>
						) ) }
					</Stack>
					<Button
						__next40pxDefaultSize
						variant="primary"
						href={ cta.href }
						target="_blank"
						rel="noreferrer"
						onClick={ cta.onClick }
					>
						<NewTabLabel>{ cta.label }</NewTabLabel>
					</Button>
				</Stack>
			</CardBody>
		</Card>
	);
}
