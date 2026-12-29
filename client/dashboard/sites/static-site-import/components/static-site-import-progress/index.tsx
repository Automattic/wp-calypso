import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import {
	getStaticSiteImportDescription,
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import WordPressWordmark from '@automattic/components/src/wordpress-wordmark';
import { useSearch } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { createPortal } from 'react-dom';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import type { StaticSiteImportSearch } from '../../types';
import type { StaticSiteImport } from '@automattic/api-queries';

import './style.scss';

/**
 * Covers the whole window while the site is being moved, as the signup step that started the move
 * does, so leaving signup for the site's Overview keeps the same screen.
 */
export function StaticSiteImportProgress( {
	siteImport,
	isPreview,
}: {
	siteImport: StaticSiteImport;
	/** The site is a preview its owner hasn't bought, rather than the site they're moving to. */
	isPreview: boolean;
} ) {
	const search = useSearch( { strict: false } ) as StaticSiteImportSearch;
	const description = getStaticSiteImportDescription( search.from, isPreview );

	return createPortal(
		<div className="static-site-import-fullscreen">
			<div className="static-site-import-fullscreen__top-bar">
				<WordPressWordmark
					className="static-site-import-fullscreen__logo is-wordmark"
					color="currentColor"
				/>
				<WordPressLogo size={ 21 } className="static-site-import-fullscreen__logo is-compact" />
			</div>
			<div className="static-site-import-fullscreen__split">
				<Stack direction="column" gap="2xl" className="static-site-import-fullscreen__main">
					<Stack direction="column" gap="sm">
						<Heading
							level={ 1 }
							variant="heading-2xl"
							className="static-site-import-fullscreen__title"
						>
							{ __( 'Copying your site' ) }
						</Heading>
						<Text className="static-site-import-fullscreen__description">{ description }</Text>
					</Stack>
					<StaticSiteImportStageProgress
						session={ siteImport.session }
						isFinished={ siteImport.status === 'finished' }
						isPreview={ isPreview }
					/>
				</Stack>
				<aside className="static-site-import-fullscreen__panel">
					<StaticSiteImportPreviewWindow session={ siteImport.session } sourceUrl={ search.from } />
				</aside>
			</div>
		</div>,
		document.body
	);
}
