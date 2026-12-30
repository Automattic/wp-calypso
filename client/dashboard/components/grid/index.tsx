import type { ComponentProps, CSSProperties } from 'react';

// Full token names, since the build can't add fallbacks to names assembled at runtime. The fallbacks
// stand in for `@wordpress/theme/design-tokens.css`: loaded lazily, that stylesheet resets Calypso's
// `:root` token overrides.
/* eslint-disable @wordpress/no-ds-tokens -- TODO: Move to the stylesheet. */
const GAPS = {
	xs: 'var( --wpds-dimension-gap-xs )',
	sm: 'var( --wpds-dimension-gap-sm )',
	md: 'var( --wpds-dimension-gap-md )',
	lg: 'var( --wpds-dimension-gap-lg )',
	xl: 'var( --wpds-dimension-gap-xl )',
	'2xl': 'var( --wpds-dimension-gap-2xl )',
	'3xl': 'var( --wpds-dimension-gap-3xl )',
};
/* eslint-enable @wordpress/no-ds-tokens */

export type GapSize = keyof typeof GAPS;

interface GridProps extends ComponentProps< 'div' > {
	columns?: number;
	rows?: number;
	templateColumns?: string;
	templateRows?: string;
	gap?: GapSize;
	align?: CSSProperties[ 'alignItems' ];
}

export default function Grid( {
	columns,
	rows,
	templateColumns,
	templateRows,
	gap,
	align,
	style,
	...props
}: GridProps ) {
	return (
		<div
			{ ...props }
			style={ {
				display: 'grid',
				gridTemplateColumns:
					templateColumns ?? ( columns ? `repeat( ${ columns }, 1fr )` : undefined ),
				gridTemplateRows: templateRows ?? ( rows ? `repeat( ${ rows }, 1fr )` : undefined ),
				gap: gap && GAPS[ gap ],
				alignItems: align,
				...style,
			} }
		/>
	);
}
