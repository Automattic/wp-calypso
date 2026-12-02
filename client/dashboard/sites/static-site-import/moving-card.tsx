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
import { useLayoutEffect, useRef, useState } from 'react';
import { Text } from '../../components/text';
import type { StaticSiteImportSearch } from './types';
import type { StaticSiteImport } from '@automattic/api-queries';
import type { CSSProperties } from 'react';

import './style.scss';

/** The page's padding below the panel. */
const PAGE_BOTTOM_SPACE = 24;

/** The shortest the panel gets, so a short window scrolls rather than squashing the preview. */
const MIN_PANEL_HEIGHT = 480;

/**
 * The height that takes the panel from where it starts down to the bottom of the window, so it
 * fills the screen like the onboarding step's without making the page scroll. What sits above it
 * (the site's header and its details) varies, so it's measured.
 */
function usePanelHeight() {
	const ref = useRef< HTMLElement >( null );
	const [ height, setHeight ] = useState< number >();
	useLayoutEffect( () => {
		const measure = () => {
			const panel = ref.current;
			if ( ! panel ) {
				return;
			}
			const top = panel.getBoundingClientRect().top + window.scrollY;
			setHeight( Math.max( window.innerHeight - top - PAGE_BOTTOM_SPACE, MIN_PANEL_HEIGHT ) );
		};
		measure();
		window.addEventListener( 'resize', measure );
		return () => window.removeEventListener( 'resize', measure );
	}, [] );
	return { ref, height };
}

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
	const panel = usePanelHeight();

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
			<aside
				ref={ panel.ref }
				className="static-site-import-moving__panel"
				style={
					panel.height
						? ( { '--static-site-import-panel-height': `${ panel.height }px` } as CSSProperties )
						: undefined
				}
			>
				<StaticSiteImportPreviewWindow session={ siteImport.session } sourceUrl={ search.from } />
			</aside>
		</div>
	);
}
