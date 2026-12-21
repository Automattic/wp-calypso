import { Gridicon } from '@automattic/components';
import clsx from 'clsx';

import './tip-info.scss';

const TipInfo = ( { info = '', className } ) => {
	const classes = clsx( 'purchase-detail__info', className );
	return (
		<div className={ classes }>
			<Gridicon size={ 12 } icon="info-outline" className="purchase-detail__info-icon" />
			{ info }
		</div>
	);
};

export default TipInfo;
