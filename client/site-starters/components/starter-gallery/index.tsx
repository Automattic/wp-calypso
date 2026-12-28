import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import { StarterThumbs } from 'calypso/site-starters/components/starter-thumbs';
import {
	getResizedImageSrcSet,
	getResizedImageUrl,
} from 'calypso/site-starters/lib/get-resized-image-url';
import type { SiteStarterGalleryImage } from '@automattic/api-core';

import './style.scss';

const MAIN_IMAGE_WIDTHS = [ 800, 1200, 1600 ];

// Matches the gallery column in the details page's style.scss.
const MAIN_IMAGE_SIZES = '(min-width: 1440px) 820px, (min-width: 960px) 60vw, 100vw';

type StarterGalleryProps = {
	images: SiteStarterGalleryImage[];
	title: string;
	/** The screenshot to open on, counting from 0. */
	initialIndex?: number;
	onSelect?: ( index: number ) => void;
};

/**
 * The cover, then the rest of the screenshots as thumbnails that switch the large view. Tall
 * screenshots scroll inside the large view.
 */
export function StarterGallery( {
	images,
	title,
	initialIndex = 0,
	onSelect,
}: StarterGalleryProps ) {
	const [ selectedIndex, setSelectedIndex ] = useState( initialIndex );
	const selected = images[ selectedIndex ] ?? images[ 0 ];
	const selectedUrl = selected ? getResizedImageUrl( selected.url, MAIN_IMAGE_WIDTHS[ 1 ] ) : null;

	return (
		<div className="site-starter-gallery">
			<div
				className="site-starter-gallery__frame"
				// Scrollable, so it must be reachable from the keyboard.
				// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
				tabIndex={ selected ? 0 : undefined }
				role="region"
				aria-label={ __( 'Screenshot' ) }
			>
				{ selected && selectedUrl && (
					<img
						key={ selected.url }
						src={ selectedUrl }
						srcSet={ getResizedImageSrcSet( selected.url, MAIN_IMAGE_WIDTHS ) }
						sizes={ MAIN_IMAGE_SIZES }
						width={ selected.width }
						height={ selected.height }
						alt={ selected.alt || title }
						fetchPriority={ selectedIndex === 0 ? 'high' : undefined }
						decoding="async"
					/>
				) }
			</div>

			{ images.length > 1 && (
				<StarterThumbs
					className="site-starter-gallery__thumbnails"
					label={ __( 'Screenshots' ) }
					images={ images }
					current={ selectedIndex }
					onPick={ ( index ) => {
						setSelectedIndex( index );
						onSelect?.( index );
					} }
				/>
			) }
		</div>
	);
}
