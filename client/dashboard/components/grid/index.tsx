import type { GapSize } from '@wordpress/theme';
import type { ComponentProps, CSSProperties } from 'react';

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
				gap: gap && `var( --wpds-dimension-gap-${ gap } )`,
				alignItems: align,
				...style,
			} }
		/>
	);
}
