import { getStaticSiteImportHost } from '@automattic/api-core';
import {
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import {
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Text } from '../../components/text';
import type { StaticSiteImportSearch } from './types';
import type { StaticSiteImport } from '@automattic/api-queries';

import './style.scss';

/** Takes the place of the overview cards while the site is being moved. */
export function StaticSiteImportProgress( {
	siteImport,
	search,
	isPreview,
}: {
	siteImport: StaticSiteImport;
	search: StaticSiteImportSearch;
	/** The site is a preview its owner hasn't bought, rather than the site they're moving to. */
	isPreview: boolean;
} ) {
	const sourceHost = getStaticSiteImportHost( search.from );

	return (
		<div className="static-site-import-moving">
			<VStack spacing={ 8 } className="static-site-import-moving__main">
				<VStack spacing={ 2 }>
					<Heading level={ 2 } className="static-site-import-moving__title">
						{ __( 'Copying your site' ) }
					</Heading>
					<Text className="static-site-import-moving__description">
						{ sourceHost
							? sprintf(
									/* translators: %s: the domain of the site being copied, e.g. example.com. */
									__(
										'We’re copying %s into a private preview on WordPress.com. Your current site stays live and unchanged.'
									),
									sourceHost
								)
							: __(
									'We’re copying your site into a private preview on WordPress.com. Your current site stays live and unchanged.'
								) }
					</Text>
				</VStack>
				<StaticSiteImportStageProgress
					session={ siteImport.session }
					isFinished={ siteImport.status === 'finished' }
					isPreview={ isPreview }
				/>
			</VStack>
			<aside className="static-site-import-moving__panel">
				<StaticSiteImportPreviewWindow session={ siteImport.session } sourceUrl={ search.from } />
			</aside>
		</div>
	);
}
