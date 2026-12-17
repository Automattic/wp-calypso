import { createElement, forwardRef } from 'react';
import { Text } from '../text';
import type { BaseTextProps, TextColorProps } from '../text';

export type HeadingProps = Omit< BaseTextProps, 'render' | 'variant' > &
	TextColorProps & {
		level: 1 | 2 | 3 | 4 | 5 | 6;
		variant: Extract< BaseTextProps[ 'variant' ], `heading-${ string }` >;
	};

function UnforwardedHeading(
	{ level, ...props }: HeadingProps,
	ref: React.ForwardedRef< HTMLHeadingElement >
) {
	return <Text ref={ ref } { ...props } render={ createElement( `h${ level }` ) } />;
}

export const Heading = forwardRef( UnforwardedHeading );
