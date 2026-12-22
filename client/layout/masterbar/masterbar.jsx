import clsx from 'clsx';

import './style.scss';

/**
 * @param {{ children?: import('react').ReactNode; className?: string }} props
 */
const Masterbar = ( { children, className } ) => (
	<header id="header" className={ clsx( 'masterbar', className ) }>
		{ children }
	</header>
);

export default Masterbar;
