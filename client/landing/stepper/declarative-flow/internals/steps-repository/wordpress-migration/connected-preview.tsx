import { WordPressLogo } from '@automattic/components';
import { useResizeObserver } from '@wordpress/compose';
import { useI18n } from '@wordpress/react-i18n';
import { Cursor, type StepMediaItem } from './step-media';

const CANVAS_WIDTH = 640;

/**
 * A line of text drawn as a bar per word, for the words the picture doesn't need read.
 */
const Words = ( { widths }: { widths: number[] } ) => (
	<span className="wordpress-migration-connected-preview__words">
		{ widths.map( ( width, index ) => (
			<span key={ index } style={ { width } } />
		) ) }
	</span>
);

/**
 * What coming back here looks like once the plugin is connected: this step's "Plugin connected" view in miniature,
 * drawn rather than shown. Only what matters is real text; everything else is bars, and the site is a made-up one, so
 * it's clearly a picture of what's next and not a screen to use.
 */
function ConnectedPreview() {
	const { __ } = useI18n();
	// Drawn at a fixed size, then scaled to fit, so it keeps its proportions in any panel.
	const [ resizeListener, { width } ] = useResizeObserver();
	const scale = width ? width / CANVAS_WIDTH : 0;
	return (
		<figure className="site-window wordpress-migration-connected-preview" aria-hidden="true" inert>
			<div className="site-window__bar">
				<span className="site-window__dots" />
				<span className="site-window__address">wordpress.com</span>
			</div>
			<div className="wordpress-migration-connected-preview__page">
				{ resizeListener }
				<div
					className="wordpress-migration-connected-preview__canvas"
					style={ { transform: `scale(${ scale })` } }
				>
					<div className="wordpress-migration-connected-preview__main">
						<WordPressLogo className="wordpress-migration-connected-preview__logo" size={ 24 } />
						<p className="wordpress-migration-connected-preview__heading">
							{ __( 'Plugin connected' ) }
						</p>
						<div className="wordpress-migration-connected-preview__text">
							<Words widths={ [ 30, 18, 26, 12, 40, 36, 22 ] } />
							<Words widths={ [ 28, 36, 20, 14, 32, 24 ] } />
						</div>
						<span className="wordpress-migration-connected-preview__button">
							{ __( 'Start copying' ) }
							<Cursor className="wordpress-migration-connected-preview__cursor" />
						</span>
					</div>
					<div className="wordpress-migration-connected-preview__panel">
						<div className="wordpress-migration-connected-preview__site">
							<div className="wordpress-migration-connected-preview__site-bar">
								<span className="site-window__dots" />
								<span className="wordpress-migration-connected-preview__site-address">
									<Words widths={ [ 44, 22 ] } />
								</span>
							</div>
							<div className="wordpress-migration-connected-preview__site-page">
								<div className="wordpress-migration-connected-preview__site-nav">
									<span className="wordpress-migration-connected-preview__site-mark" />
									<Words widths={ [ 16, 20, 14 ] } />
								</div>
								<span className="wordpress-migration-connected-preview__site-title" />
								<span className="wordpress-migration-connected-preview__site-title is-short" />
								<Words widths={ [ 24, 30, 18, 28, 22 ] } />
								<span className="wordpress-migration-connected-preview__site-image" />
								<Words widths={ [ 30, 20, 34, 16, 26 ] } />
								<Words widths={ [ 22, 28, 18, 30 ] } />
							</div>
						</div>
					</div>
				</div>
			</div>
		</figure>
	);
}

// Shown as long as the CSS plays it, which ends on the click.
export const connectedPreviewMedia: StepMediaItem = {
	content: <ConnectedPreview />,
	duration: 2300,
};
