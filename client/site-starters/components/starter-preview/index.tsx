import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PreviewDevice } from 'calypso/site-starters/components/starter-preview-dock';

import './style.scss';

// Match the desktop viewport used for the starter library's cover screenshots.
const DEVICE_WIDTHS = { desktop: 1600, mobile: 390 };
// Below this, the preview shows the site's own phone layout at its real size.
const PHONE_BREAKPOINT = 600;

type StarterPreviewProps = {
	src: string;
	title: string;
	className?: string;
	device?: PreviewDevice;
	/**
	 * Off, the site is a picture: the page scrolls over it.
	 * On, it is the site, to scroll and click through.
	 */
	interactive?: boolean;
};

/**
 * The starter's preview site in a frame, scaled down so the whole width of the desktop layout fits.
 */
export function StarterPreview( {
	src,
	title,
	className,
	device,
	interactive = false,
}: StarterPreviewProps ) {
	const ref = useRef< HTMLDivElement >( null );
	const [ size, setSize ] = useState( { width: 0, height: 0 } );

	useLayoutEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return;
		}

		const observer = new ResizeObserver( ( [ entry ] ) =>
			setSize( { width: entry.contentRect.width, height: entry.contentRect.height } )
		);
		observer.observe( element );
		return () => observer.disconnect();
	}, [] );

	const { width, height } = size;
	// The customization drawer follows its own width. An explicit device keeps its
	// layout even when the preview is scaled down to a much smaller panel.
	const naturalWidth = width && width < PHONE_BREAKPOINT ? width : DEVICE_WIDTHS.desktop;
	const frameWidth = device ? DEVICE_WIDTHS[ device ] : naturalWidth;
	const scale = width ? width / frameWidth : 1;

	return (
		<div
			ref={ ref }
			className={ clsx( 'site-starter-preview', className, {
				'is-interactive': interactive,
				'is-phone': frameWidth < PHONE_BREAKPOINT,
			} ) }
			style={
				{
					'--site-starter-preview-scale': scale,
				} as React.CSSProperties
			}
		>
			{ /* Start loading with the page and resize the same frame once we know its bounds. */ }
			<iframe
				className="site-starter-preview__frame"
				src={ src }
				title={ sprintf(
					/* translators: %s is the starter's name, e.g. "Design studio". */
					__( 'Preview of %s' ),
					title
				) }
				tabIndex={ interactive ? undefined : -1 }
				style={ {
					width: width ? frameWidth : '100%',
					height: height ? height / scale : '100%',
				} }
			/>
		</div>
	);
}
