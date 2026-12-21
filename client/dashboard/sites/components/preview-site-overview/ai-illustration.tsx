import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { __ } from '@wordpress/i18n';
import photoBackUrl from './images/photo-back.webp';
import photoSelectedUrl from './images/photo-selected.webp';
import photoSideUrl from './images/photo-side.webp';

/** A request to an AI tool and its result, based on the WordPress.com homepage's MCP picture. */
export default function AiIllustration() {
	return (
		<div className="preview-site-overview__ai" aria-hidden="true">
			<div className="preview-site-overview__ai-scene">
				<img className="is-back" src={ photoBackUrl } alt="" />
				<img className="is-side" src={ photoSideUrl } alt="" />
				<div className="preview-site-overview__ai-selected">
					<img src={ photoSelectedUrl } alt="" />
					<span />
					<span />
					<span />
					<span />
				</div>
				<span className="preview-site-overview__ai-bubble">
					{
						/* translators: example of a request someone types to an AI tool. Keep it short. */
						__( 'Add my new photos' )
					}
				</span>
				<div className="preview-site-overview__ai-result">
					<WordPressLogo className="preview-site-overview__ai-logo" size={ 16 } />
					<span>
						{
							/* translators: the AI tool's reply once it has done the request. Keep it short. */
							__( 'Homepage updated' )
						}
					</span>
				</div>
			</div>
		</div>
	);
}
