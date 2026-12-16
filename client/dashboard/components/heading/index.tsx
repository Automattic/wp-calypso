import { createElement, forwardRef } from 'react';
import { Text } from '../text';
import type { TextProps } from '../text';

export interface HeadingProps extends Omit< TextProps, 'render' | 'variant' > {
	level: 1 | 2 | 3 | 4 | 5 | 6;
	variant: Extract< TextProps[ 'variant' ], `heading-${ string }` >;
}

function UnforwardedHeading(
	{ level, ...props }: HeadingProps,
	ref: React.ForwardedRef< HTMLHeadingElement >
) {
	return <Text ref={ ref } { ...props } render={ createElement( `h${ level }` ) } />;
}

export const Heading = forwardRef( UnforwardedHeading );
