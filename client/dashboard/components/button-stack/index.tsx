import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import './style.scss';

type StackProps = ComponentProps< typeof Stack >;

type ButtonStackProps = Omit<
	StackProps,
	'gap' | 'align' | 'justify' | 'direction' | 'wrap' | 'render'
> & {
	children: ReactNode;
	alignment?: 'edge' | 'left' | 'right' | 'top' | 'center' | CSSProperties[ 'alignItems' ];
	justify?: CSSProperties[ 'justifyContent' ];
	direction?: CSSProperties[ 'flexDirection' ];
	expanded?: boolean;
	wrap?: boolean;
	as?: 'div' | 'span';
};

const ALIGNMENT_KEYWORDS: Record<
	string,
	{ align: CSSProperties[ 'alignItems' ]; justify: CSSProperties[ 'justifyContent' ] }
> = {
	edge: { align: 'center', justify: 'space-between' },
	left: { align: 'center', justify: 'flex-start' },
	right: { align: 'center', justify: 'flex-end' },
	top: { align: 'flex-start', justify: 'center' },
	center: { align: 'center', justify: 'center' },
};

export function ButtonStack( {
	children,
	alignment = 'edge',
	justify,
	direction,
	expanded = true,
	wrap = false,
	as: Element = 'div',
	className,
	style,
	...stackProps
}: ButtonStackProps ) {
	const keyword = ALIGNMENT_KEYWORDS[ alignment ];
	const isColumn = !! direction?.includes( 'column' );

	return (
		<Stack
			{ ...stackProps }
			gap="md"
			align={ keyword?.align ?? alignment }
			justify={ justify ?? keyword?.justify ?? 'center' }
			wrap={ wrap ? 'wrap' : undefined }
			render={
				<Element
					style={ {
						flexDirection: direction,
						width: expanded && ! isColumn ? '100%' : undefined,
						height: expanded && isColumn ? '100%' : undefined,
						...style,
					} }
				/>
			}
			className={ clsx(
				isColumn ? 'dashboard-button-stack--column' : 'dashboard-button-stack--row',
				className
			) }
		>
			{ children }
		</Stack>
	);
}
