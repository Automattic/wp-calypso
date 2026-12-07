import {
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import { useSearch } from '@tanstack/react-router';
import {
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody } from '../../components/card';
import { Text } from '../../components/text';
import type { StaticSiteImportSearch } from './types';
import type { StaticSiteImport } from '@automattic/api-queries';

import './moving-card__old.scss';

/** The Overview's earlier progress card, kept while the fullscreen screen replaces it. */
export function StaticSiteImportProgressOld( {
	siteImport,
	isPreview,
}: {
	siteImport: StaticSiteImport;
	/** The site is a preview its owner hasn't bought, rather than the site they're moving to. */
	isPreview: boolean;
} ) {
	const search = useSearch( { strict: false } ) as StaticSiteImportSearch;
	return (
		<Card>
			<CardBody>
				<VStack spacing={ 12 } className="static-site-import-moving">
					<VStack spacing={ 3 } className="static-site-import-moving__header">
						<Heading level={ 2 } className="static-site-import-moving__title">
							{ __( 'Copying your site' ) }
						</Heading>
						<Text variant="muted">
							{ __( 'You can leave this page. We’ll email you when it’s done.' ) }
						</Text>
					</VStack>
					<VStack spacing={ 6 }>
						<StaticSiteImportStageProgress
							session={ siteImport.session }
							isFinished={ siteImport.status === 'finished' }
							isPreview={ isPreview }
							layout="columns"
						/>
						<StaticSiteImportPreviewWindow
							session={ siteImport.session }
							sourceUrl={ search.from }
						/>
					</VStack>
				</VStack>
			</CardBody>
		</Card>
	);
}
