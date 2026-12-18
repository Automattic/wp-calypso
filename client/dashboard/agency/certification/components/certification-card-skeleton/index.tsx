import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { TextSkeleton } from '../../../../components/text-skeleton';
import type { ComponentProps, CSSProperties } from 'react';

// Holds the card's place while the code loads. It shows no real copy, because
// an agency without an active coupon gets no card at all.
export default function CertificationCardSkeleton( {
	size,
	style,
}: {
	size?: ComponentProps< typeof Card >[ 'size' ];
	style?: CSSProperties;
} ) {
	return (
		<Card size={ size } style={ style } aria-hidden="true">
			<CardBody>
				<Stack direction="column" gap="lg" align="flex-start">
					<TextSkeleton length={ 30 } />
					<Stack direction="column" gap="xs">
						<TextSkeleton length={ 60 } />
						<TextSkeleton length={ 45 } />
					</Stack>
					<TextSkeleton length={ 24 } />
					<TextSkeleton length={ 16 } />
				</Stack>
			</CardBody>
		</Card>
	);
}
