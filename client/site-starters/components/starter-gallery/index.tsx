import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useState } from 'react';
import {
	getResizedImageSrcSet,
	getResizedImageUrl,
} from 'calypso/site-starters/lib/get-resized-image-url';
import type { SiteStarterGalleryImage } from '@automattic/api-core';

import './style.scss';

const MAIN_IMAGE_WIDTHS = [ 800, 1200, 1600 ];
const THUMBNAIL_WIDTH = 240;

// Matches the gallery column in the details page's style.scss.
const MAIN_IMAGE_SIZES = '(min-width: 1440px) 820px, (min-width: 960px) 60vw, 100vw';

type StarterGalleryProps = {
	images: SiteStarterGalleryImage[];
	title: string;
};

/**
 * The cover, then the rest of the screenshots as thumbnails that switch the large view. Tall
 * screenshots scroll inside the large view.
 */
export function StarterGallery( { images, title }: StarterGalleryProps ) {
	const [ selectedIndex, setSelectedIndex ] = useState( 0 );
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
				<ul className="site-starter-gallery__thumbnails" aria-label={ __( 'Screenshots' ) }>
					{ images.map( ( image, index ) => {
						const thumbnailUrl = getResizedImageUrl( image.url, THUMBNAIL_WIDTH );

						return (
							<li key={ image.id }>
								<button
									type="button"
									className={ clsx( 'site-starter-gallery__thumbnail', {
										'is-selected': index === selectedIndex,
									} ) }
									aria-pressed={ index === selectedIndex }
									aria-label={
										image.alt ||
										sprintf(
											/* translators: %d is the screenshot's position, starting at 1. */
											__( 'Screenshot %d' ),
											index + 1
										)
									}
									onClick={ () => setSelectedIndex( index ) }
								>
									{ thumbnailUrl && (
										<img
											src={ thumbnailUrl }
											width={ image.width }
											height={ image.height }
											alt=""
											loading="lazy"
											decoding="async"
										/>
									) }
								</button>
							</li>
						);
					} ) }
				</ul>
			) }
		</div>
	);
}
