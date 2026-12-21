import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useLocale } from '../../../app/locale';
import type { CSSProperties } from 'react';

export interface QuarterBar {
	/** Like `2026-Q3`. */
	quarter: string;
	amount: number;
	/** Past quarters are closed, this quarter is so far, next quarter is an estimate. */
	kind: 'past' | 'current' | 'estimate';
}

// Columns are narrow: a thousand and up reads as `$1.2K`.
const formatAmount = ( value: number, locale: string ) =>
	value >= 1000
		? new Intl.NumberFormat( locale, {
				style: 'currency',
				currency: 'USD',
				notation: 'compact',
				maximumFractionDigits: 1,
			} ).format( value )
		: formatCurrency( value, 'USD', { stripZeros: true } );

/** `Q3`, with the year when it isn't this year: `Q4 '25`. */
function getQuarterLabel( quarter: string, thisYear: number ) {
	const [ year, q ] = quarter.split( '-' );
	return Number( year ) === thisYear ? q : `${ q } ’${ year.slice( 2 ) }`;
}

/**
 * Commission by quarter as columns: closed quarters in grey, this quarter so far in the brand
 * colour, and next quarter's estimate striped, the same stripes as the tier bar's step in progress.
 */
export default function QuarterChart( { bars }: { bars: QuarterBar[] } ) {
	const max = Math.max( ...bars.map( ( bar ) => bar.amount ), 1 );
	const thisYear = new Date().getFullYear();
	const locale = useLocale();
	return (
		<div
			className="a4a-home-quarters"
			style={
				{
					gridTemplateColumns: `repeat(${ bars.length }, minmax(0, 1fr))`,
					'--a4a-quarters': bars.length,
				} as CSSProperties
			}
		>
			{ bars.map( ( bar ) => (
				<div
					key={ bar.quarter }
					className={ clsx( 'a4a-home-quarters__column', `is-${ bar.kind }` ) }
				>
					<span className="a4a-home-quarters__amount">
						{ bar.kind === 'estimate'
							? sprintf(
									/* translators: %s is an estimated amount, e.g. $1,880 */
									__( '~%s' ),
									formatAmount( Math.round( bar.amount ), locale )
								)
							: formatAmount( Math.round( bar.amount ), locale ) }
					</span>
					<span className="a4a-home-quarters__track">
						<span
							className="a4a-home-quarters__bar"
							style={ { height: `${ Math.max( ( bar.amount / max ) * 100, 2 ) }%` } }
						/>
					</span>
					<span className="a4a-home-quarters__label">
						{ getQuarterLabel( bar.quarter, thisYear ) }
					</span>
				</div>
			) ) }
		</div>
	);
}
