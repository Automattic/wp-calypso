import { getStaticSiteImportHost } from '@automattic/api-core';
import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import {
	StaticSiteImportPreviewWindow,
	StaticSiteImportStageProgress,
} from '@automattic/components/src/static-site-import-progress';
import WordPressWordmark from '@automattic/components/src/wordpress-wordmark';
import { useSearch } from '@tanstack/react-router';
import {
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { createPortal } from 'react-dom';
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
	const sourceHost = getStaticSiteImportHost( search.from );
	let description;
	if ( isPreview ) {
		description = sourceHost
			? sprintf(
					/* translators: %s: the domain of the site being copied, e.g. example.com. */
					__(
						'We’re copying %s into a private preview on WordPress.com. Your current site stays live and unchanged.'
					),
					sourceHost
				)
			: __(
					'We’re copying your site into a private preview on WordPress.com. Your current site stays live and unchanged.'
				);
	} else {
		description = sourceHost
			? sprintf(
					/* translators: %s: the domain of the site being copied, e.g. example.com. */
					__(
						'We’re copying %s onto your WordPress.com site. Your current site stays live and unchanged.'
					),
					sourceHost
				)
			: __(
					'We’re copying your site onto your WordPress.com site. Your current site stays live and unchanged.'
				);
	}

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
				<VStack spacing={ 8 } className="static-site-import-fullscreen__main">
					<VStack spacing={ 2 }>
						<Heading level={ 1 } className="static-site-import-fullscreen__title">
							{ __( 'Copying your site' ) }
						</Heading>
						<Text className="static-site-import-fullscreen__description">{ description }</Text>
					</VStack>
					<StaticSiteImportStageProgress
						session={ siteImport.session }
						isFinished={ siteImport.status === 'finished' }
						isPreview={ isPreview }
					/>
				</VStack>
				<aside className="static-site-import-fullscreen__panel">
					<StaticSiteImportPreviewWindow session={ siteImport.session } sourceUrl={ search.from } />
				</aside>
			</div>
		</div>,
		document.body
	);
}
