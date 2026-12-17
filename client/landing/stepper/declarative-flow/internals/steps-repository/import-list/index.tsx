import { Step } from '@automattic/onboarding';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import ListStep from 'calypso/blocks/import/list';
import DocumentHead from 'calypso/components/data/document-head';
import { useSiteSlug } from 'calypso/landing/stepper/hooks/use-site-slug';
import { BrandPanel } from '../../components/brand-panel';
import { ImportWrapper } from '../import';
import { getFinalImporterUrl } from '../import/helper';
import type { Step as StepType } from 'calypso/landing/stepper/declarative-flow/internals/types';
import type { ImporterPlatform } from 'calypso/lib/importer/types';
import './style.scss';

const ImportList: StepType< {
	submits:
		| { platform: ImporterPlatform; url: string; action?: never }
		| { action: 'use_automatic_detection'; platform?: never; url?: never };
	accepts: {
		title?: string;
		subTitle?: string;
		skipTracking?: boolean;
		allowAutomaticDetection?: boolean;
		renderV2?: boolean;
	};
} > = function ImportStep( props ) {
	const siteSlug = useSiteSlug();
	const { navigation, allowAutomaticDetection, renderV2 = false } = props;
	const isLargeViewport = useViewportMatch( 'large' );

	const text = renderV2
		? __( 'Other ways to move your site' )
		: __( 'Import content from another platform or file' );
	const subText = __( "Select the platform you're coming from" );

	const list = (
		<ListStep
			siteSlug={ siteSlug }
			submit={ navigation.submit }
			getFinalImporterUrl={ getFinalImporterUrl }
			{ ...props }
			onDetectAutomatically={
				allowAutomaticDetection
					? () => navigation.submit?.( { action: 'use_automatic_detection' } )
					: undefined
			}
			title={ text }
			subTitle={ subText }
		/>
	);

	if ( renderV2 ) {
		const column = (
			<Step.CenteredColumnLayout
				className="importv2__onboarding-page"
				verticalAlign={ isLargeViewport ? 'center' : undefined }
				columnWidth={ 4 }
				topBar={ <Step.TopBar leftElement={ <Step.BackButton onClick={ navigation.goBack } /> } /> }
			>
				<div className="import-list__content">
					<Step.Heading text={ text } subText={ subText } align="left" />
					{ list }
				</div>
			</Step.CenteredColumnLayout>
		);

		return (
			<>
				<DocumentHead title={ text } />
				{ isLargeViewport ? (
					<Step.TwoColumnLayout
						className="import-list--two-column"
						firstColumnWidth={ 6 }
						secondColumnWidth={ 6 }
						columns={ 12 }
						noInlinePadding
						isFullWidth
					>
						{ column }
						<BrandPanel
							className="brand-panel--migration"
							description={ __(
								'From Barbara’s business to Sam’s blog, your site will be in good company.'
							) }
						/>
					</Step.TwoColumnLayout>
				) : (
					column
				) }
			</>
		);
	}

	return (
		<ImportWrapper { ...props } text={ text } subText={ subText }>
			{ list }
		</ImportWrapper>
	);
};

export default ImportList;
