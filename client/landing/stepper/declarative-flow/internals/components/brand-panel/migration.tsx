import { Step } from '@automattic/onboarding';
import { useViewportMatch } from '@wordpress/compose';
import { useTranslate } from 'i18n-calypso';
import sitesImage from '../../steps-repository/__user/signup-slider/images/img-01@2x.webp';
import { BrandPanel } from '.';
import type { ReactNode } from 'react';

export const MigrationBrandPanel = () => {
	const translate = useTranslate();

	return (
		<BrandPanel
			className="brand-panel--migration"
			image={ sitesImage }
			headline={ translate( 'Bring your site, leave the headaches' ) }
			description={ translate(
				'Full ownership, more freedom, and built-in security without paying extra.'
			) }
		/>
	);
};

/** A step's centered column, with the brand panel beside it on large screens. */
export const MigrationStepLayout = ( {
	className,
	topBar,
	children,
}: {
	className?: string;
	topBar: ReactNode;
	children: ReactNode;
} ) => {
	const isLargeViewport = useViewportMatch( 'large' );
	const column = (
		<Step.CenteredColumnLayout
			className={ className }
			verticalAlign={ isLargeViewport ? 'center' : undefined }
			columnWidth={ 4 }
			topBar={ topBar }
		>
			{ children }
		</Step.CenteredColumnLayout>
	);

	return isLargeViewport ? (
		<Step.TwoColumnLayout
			className="migration-two-column"
			firstColumnWidth={ 6 }
			secondColumnWidth={ 6 }
			columns={ 12 }
			noInlinePadding
			isFullWidth
		>
			{ column }
			<MigrationBrandPanel />
		</Step.TwoColumnLayout>
	) : (
		column
	);
};
