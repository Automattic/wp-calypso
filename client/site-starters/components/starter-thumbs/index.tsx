import { Tooltip } from '@wordpress/ui';
import clsx from 'clsx';
import { getResizedImageUrl } from 'calypso/site-starters/lib/get-resized-image-url';
import { getScreenshotLabel } from 'calypso/site-starters/lib/screenshot-label';
import type { SiteStarterGalleryImage } from '@automattic/api-core';

import './style.scss';

const THUMB_WIDTH = 160;

/** The address of a screenshot's thumb, already in the cache once the strip has shown. */
export const getThumbUrl = ( image: SiteStarterGalleryImage ) =>
	getResizedImageUrl( image.url, THUMB_WIDTH );

type StarterThumbsProps = {
	images: SiteStarterGalleryImage[];
	current: number;
	className?: string;
	/** With a label, each thumb is a button that picks its screenshot. Without one, they're pictures. */
	label?: string;
	onPick?: ( index: number ) => void;
	/** Called as a mouse moves onto a thumb. */
	onHover?: ( index: number ) => void;
	onThumbLoad?: ( url: string, loaded: boolean ) => void;
	isHidden?: ( url: string ) => boolean;
	/** A thumb's name, shown under it on hover. Defaults to a short name from its alt text. */
	getThumbLabel?: ( image: SiteStarterGalleryImage, index: number ) => string | undefined;
	style?: React.CSSProperties;
	/** How long a name waits to show, in ms: while the thumbs are moving into place, until they settle. */
	tooltipDelay?: number;
};

/** A row of a starter's screenshots, with the one showing marked. */
export function StarterThumbs( {
	images,
	current,
	className,
	label,
	onPick,
	onHover,
	onThumbLoad,
	isHidden,
	getThumbLabel,
	style,
	tooltipDelay = 0,
}: StarterThumbsProps ) {
	const interactive = !! label && !! onPick;
	const Thumb = interactive ? 'button' : 'span';

	const strip = (
		<span
			className={ clsx( 'site-starter-thumbs', className ) }
			style={ style }
			role={ interactive ? 'group' : undefined }
			aria-label={ interactive ? label : undefined }
			aria-hidden={ interactive ? undefined : true }
		>
			{ images.map( ( image, i ) => {
				const name = getThumbLabel?.( image, i ) ?? getScreenshotLabel( image );
				const thumb = (
					<Thumb
						key={ image.url }
						type={ interactive ? 'button' : undefined }
						data-index={ i }
						style={ { '--thumb-order': i } as React.CSSProperties }
						className={ clsx( 'site-starter-thumbs__thumb', {
							'is-current': i === current,
							'is-hidden': isHidden?.( image.url ),
						} ) }
						aria-pressed={ interactive ? i === current : undefined }
						aria-label={ interactive ? name : undefined }
						onClick={ interactive ? () => onPick?.( i ) : undefined }
						onPointerEnter={
							onHover
								? ( event: React.PointerEvent ) => event.pointerType === 'mouse' && onHover( i )
								: undefined
						}
					>
						<img
							src={ getThumbUrl( image ) ?? undefined }
							onLoad={ () => onThumbLoad?.( image.url, true ) }
							onError={ () => onThumbLoad?.( image.url, false ) }
							alt=""
							decoding="async"
						/>
					</Thumb>
				);
				// Named on hover wherever a pointer can use them: buttons, or the card's scrubber.
				if ( ! name || ( ! interactive && ! onHover ) ) {
					return thumb;
				}
				return (
					<Tooltip.Root key={ image.url }>
						<Tooltip.Trigger render={ thumb } delay={ tooltipDelay } />
						<Tooltip.Popup
							className="site-starter-thumbs__tooltip"
							positioner={ <Tooltip.Positioner side="bottom" sideOffset={ 8 } /> }
						>
							{ name }
						</Tooltip.Popup>
					</Tooltip.Root>
				);
			} ) }
		</span>
	);

	// Moving along the strip shows each name at once, not after the first one's delay.
	return interactive || onHover ? (
		<Tooltip.Provider delay={ 0 } closeDelay={ 0 }>
			{ strip }
		</Tooltip.Provider>
	) : (
		strip
	);
}
