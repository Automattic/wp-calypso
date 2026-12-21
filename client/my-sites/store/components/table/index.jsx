import { Card } from '@automattic/components';
import clsx from 'clsx';

const Table = ( {
	className,
	compact = false,
	horizontalScroll = false,
	header,
	children,
	...props
} ) => {
	const classes = clsx(
		{
			table: true,
			'is-compact-table': compact,
			'is-horizontally-scrollable': horizontalScroll,
		},
		className
	);
	return (
		<Card className={ classes }>
			<div className="table__wrapper-shadow">
				<div className="table__wrapper">
					<table { ...props }>
						{ header && <thead>{ header }</thead> }
						<tbody>{ children }</tbody>
					</table>
				</div>
			</div>
		</Card>
	);
};

export default Table;
