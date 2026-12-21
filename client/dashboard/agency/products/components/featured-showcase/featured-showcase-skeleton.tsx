import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { Card, CardBody } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { TextSkeleton } from '../../../../components/text-skeleton';

// Holds the featured row's space while products load, so search and the
// category tiles don't jump down when the row appears.
export default function FeaturedShowcaseSkeleton() {
	return (
		<Stack direction="column" gap="lg" aria-hidden="true">
			<SectionHeader level={ 2 } title={ __( 'Featured plugins and add-ons' ) } />
			<Stack
				gap="lg"
				align="stretch"
				justify="flex-start"
				className="dashboard-marketplace-products__featured-skeleton"
			>
				{ Array.from( { length: 3 }, ( _, index ) => (
					<Card
						key={ index }
						isBorderless
						className={ clsx( 'dashboard-marketplace-products__featured-skeleton-tile', {
							'is-lead': index === 0,
						} ) }
					>
						<CardBody>
							<Stack direction="column" gap="sm">
								<TextSkeleton length={ 10 } />
								<TextSkeleton length={ 18 } />
								<TextSkeleton length={ 26 } />
							</Stack>
						</CardBody>
					</Card>
				) ) }
			</Stack>
		</Stack>
	);
}
