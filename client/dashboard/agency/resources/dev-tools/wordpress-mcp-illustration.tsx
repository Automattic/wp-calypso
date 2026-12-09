import { __ } from '@wordpress/i18n';
import type { CSSProperties } from 'react';

// Sample client sites and plugins. Names are proper names, so they are not translated.
const SAMPLE_UPDATES = [
	{ site: 'Harbor Coffee', plugin: 'WooCommerce', versions: '9.3 → 9.4' },
	{ site: 'Northside Dental', plugin: 'Yoast SEO', versions: '23.1 → 23.2' },
	{ site: 'Alder & Finch', plugin: 'Jetpack', versions: '13.7 → 13.8' },
];

const bubble: CSSProperties = {
	background: 'var( --wpds-color-background-surface-neutral, #fff )',
	border: '1px solid var( --wpds-color-stroke-surface-neutral, rgba( 0, 0, 0, 0.1 ) )',
	borderRadius: 'var( --wpds-border-radius-lg, 12px )',
	padding: '10px 14px',
	fontSize: 13,
	lineHeight: 1.4,
	color: 'var( --wpds-color-foreground-content-neutral, #1e1e1e )',
};

/**
 * Static illustration with sample data only. Nothing in it is interactive:
 * "Send to client" is part of the picture, so it is a plain span.
 */
export default function WordPressMcpIllustration() {
	return (
		<div
			role="img"
			aria-label={ __(
				'An AI agent chat updating plugins across client sites and returning a client report.'
			) }
			style={ {
				display: 'flex',
				flexDirection: 'column',
				gap: 10,
				width: '84%',
				maxWidth: 420,
				pointerEvents: 'none',
				userSelect: 'none',
			} }
		>
			<div
				aria-hidden="true"
				style={ {
					...bubble,
					alignSelf: 'flex-end',
					background: 'var( --wpds-color-foreground-content-neutral, #1e1e1e )',
					color: 'var( --wpds-color-background-surface-neutral, #fff )',
				} }
			>
				{ __( 'Update plugins on all client sites and send me a report' ) }
			</div>
			<div aria-hidden="true" style={ bubble }>
				<div style={ { fontWeight: 600, marginBottom: 6 } }>
					{ __( 'Updated 3 plugins on 3 sites' ) }
				</div>
				{ SAMPLE_UPDATES.map( ( { site, plugin, versions } ) => (
					<div
						key={ site }
						style={ { display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 } }
					>
						<span>{ `${ site } · ${ plugin }` }</span>
						<span
							style={ { color: 'var( --wpds-color-foreground-content-neutral-weak, #757575 )' } }
						>
							{ versions }
						</span>
					</div>
				) ) }
			</div>
			<div
				aria-hidden="true"
				style={ {
					...bubble,
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'center',
					gap: 8,
				} }
			>
				<span>{ __( 'Client report ready · All sites healthy' ) }</span>
				<span
					style={ {
						background: 'var( --wpds-color-background-interactive-brand-strong, #3858e9 )',
						color: 'var( --wpds-color-foreground-interactive-brand-strong, #fff )',
						borderRadius: 4,
						padding: '4px 10px',
						fontSize: 12,
						whiteSpace: 'nowrap',
					} }
				>
					{ __( 'Send to client' ) }
				</span>
			</div>
		</div>
	);
}
