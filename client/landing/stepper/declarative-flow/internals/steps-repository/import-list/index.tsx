import { __ } from '@wordpress/i18n';
import ListStep from 'calypso/blocks/import/list';
import { useSiteSlug } from 'calypso/landing/stepper/hooks/use-site-slug';
import { ImportWrapper } from '../import';
import { getFinalImporterUrl } from '../import/helper';
import { OtherWaysToMove } from './other-ways-to-move';
import type { Step as StepType } from 'calypso/landing/stepper/declarative-flow/internals/types';
import type { ManualPlatform } from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import type { ImporterPlatform } from 'calypso/lib/importer/types';
import './style.scss';

const ImportList: StepType< {
	submits:
		| { platform: ImporterPlatform; url?: string; manualPlatform?: never }
		/** The customer chose how to move their whole site, rather than importing from a platform. */
		| { manualPlatform: ManualPlatform; platform?: never; url?: never };
	accepts: {
		renderV2?: boolean;
	};
} > = function ImportStep( props ) {
	const siteSlug = useSiteSlug();
	const { navigation, renderV2 = false } = props;

	if ( renderV2 ) {
		return (
			<OtherWaysToMove
				onBack={ navigation.goBack }
				onMoveSite={ ( manualPlatform ) => navigation.submit?.( { manualPlatform } ) }
				onImportPosts={ ( platform ) => navigation.submit?.( { platform } ) }
			/>
		);
	}

	const text = __( 'Import content from another platform or file' );
	const subText = __( "Select the platform you're coming from" );

	return (
		<ImportWrapper { ...props } text={ text } subText={ subText }>
			<ListStep
				siteSlug={ siteSlug }
				submit={ navigation.submit }
				getFinalImporterUrl={ getFinalImporterUrl }
			/>
		</ImportWrapper>
	);
};

export default ImportList;
