import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';

import './style.scss';

// The width the preview site is drawn at before it is scaled to fit, like a laptop screen.
const DESKTOP_WIDTH = 1280;
// Below this, the preview shows the site's own phone layout at its real size.
const PHONE_BREAKPOINT = 600;

type StarterPreviewProps = {
	src: string;
	title: string;
	className?: string;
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
	const frameWidth = width && width < PHONE_BREAKPOINT ? width : DESKTOP_WIDTH;
	const scale = width ? width / frameWidth : 0;
	const frameHeight = scale ? height / scale : 0;

	return (
		<div
			ref={ ref }
			className={ clsx( 'site-starter-preview', className, {
				'is-interactive': interactive,
			} ) }
			style={
				{
					'--site-starter-preview-scale': scale,
				} as React.CSSProperties
			}
		>
			{ scale > 0 && (
				<iframe
					className="site-starter-preview__frame"
					src={ src }
					title={ sprintf(
						/* translators: %s is the starter's name, e.g. "Design studio". */
						__( 'Preview of %s' ),
						title
					) }
					loading="lazy"
					// A picture of the site: out of the tab order, and the page scrolls over it.
					tabIndex={ interactive ? undefined : -1 }
					style={ {
						width: frameWidth,
						height: frameHeight,
					} }
				/>
			) }
		</div>
	);
}
