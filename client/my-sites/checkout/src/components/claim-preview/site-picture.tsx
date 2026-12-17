import { useResizeObserver } from '@wordpress/compose';
import { Icon, globe } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';

import './style.scss';

const PAGE_WIDTH = 1280;
const PAGE_HEIGHT = 800;

/** The top of a site's home page, live and scaled down, or a screenshot of it. */
export function SitePicture( {
	url,
	screenshotUrl,
	title,
}: {
	/** Undefined until the site can be shown. */
	url?: string;
	screenshotUrl?: string;
	title: string;
} ) {
	const translate = useTranslate();
	const [ width, setWidth ] = useState( 0 );
	const ref = useResizeObserver( ( [ entry ] ) => setWidth( entry.contentRect.width ) );
	const [ loadedUrl, setLoadedUrl ] = useState< string >();
	const label = translate( 'The home page of %(title)s', { args: { title }, textOnly: true } );
	const isLoaded = !! url && loadedUrl === url;
	const isFramed = ! screenshotUrl && !! url?.startsWith( 'https://' );

	return (
		<div className="claim-preview-picture" ref={ ref }>
			{ ! screenshotUrl && ! isLoaded && (
				<div className="claim-preview-picture__placeholder">
					<Icon icon={ globe } size={ 32 } />
					<span>{ title }</span>
				</div>
			) }
			{ screenshotUrl && <img src={ screenshotUrl } alt={ label } /> }
			{ isFramed && url && (
				<iframe
					className={ isLoaded ? 'is-loaded' : undefined }
					title={ label }
					// Without the cookie, admin and "Keep this site" bars.
					src={ addQueryArgs( url, {
						hide_banners: true,
						preview: true,
						iframe: true,
						hide_claim: true,
					} ) }
					sandbox="allow-scripts allow-same-origin"
					scrolling="no"
					// @ts-expect-error React 18 has no inert prop. It's a picture of the site, not the site.
					inert="true"
					width={ PAGE_WIDTH }
					height={ PAGE_HEIGHT }
					style={ { transform: `scale(${ width / PAGE_WIDTH })` } }
					onLoad={ () => setLoadedUrl( url ) }
				/>
			) }
		</div>
	);
}
