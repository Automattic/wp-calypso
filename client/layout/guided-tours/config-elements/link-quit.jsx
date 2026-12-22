import { Button } from '@automattic/components';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import { Component } from 'react';
import { TourContext } from '../context';

export default class LinkQuit extends Component {
	static displayName = 'LinkQuit';

	static contextType = TourContext;

	onClick = ( event ) => {
		this.props.onClick && this.props.onClick( event );
		const { quit, tour, tourVersion, step, isLastStep } = this.context;
		quit( { tour, tourVersion, step, isLastStep } );
	};

	render() {
		const { children, primary, subtle, href, target } = this.props;
		const classes = clsx( 'guided-tours__button-link', {
			'guided-tours__subtle-button': subtle,
		} );

		return (
			<Button
				className={ classes }
				onClick={ this.onClick }
				primary={ primary }
				href={ href }
				target={ target }
			>
				{ children || translate( 'Quit' ) }
			</Button>
		);
	}
}
