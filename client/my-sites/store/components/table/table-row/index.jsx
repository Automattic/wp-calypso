import page from '@automattic/calypso-router';
import clsx from 'clsx';
import getKeyboardHandler from '../../../lib/get-keyboard-handler';

const TableRow = ( { className, isHeader, href, children, ...props } ) => {
	const rowClasses = clsx( 'table-row', className, {
		'is-header': isHeader,
	} );

	if ( ! href ) {
		return (
			<tr className={ rowClasses } { ...props }>
				{ children }
			</tr>
		);
	}

	const goToHref = () => {
		page( href );
	};

	return (
		<tr
			className={ rowClasses + ' has-action' }
			role="button"
			tabIndex="0"
			onClick={ goToHref }
			onKeyDown={ getKeyboardHandler( goToHref ) }
			{ ...props }
		>
			{ children }
		</tr>
	);
};

export default TableRow;
