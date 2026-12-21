import { Component } from 'react';
import { connect } from 'react-redux';
import { modifierKeyIsActive } from '../helpers/input';
import getKeyboardShortcutsEnabled from '../state/selectors/get-keyboard-shortcuts-enabled';

const dispatch = ( event, action ) => {
	event.preventDefault();
	event.stopPropagation();

	action();
};

export class HotkeyContainer extends Component {
	componentDidMount() {
		window.addEventListener( 'keydown', this.handleKeyDown, false );
	}

	componentWillUnmount() {
		window.removeEventListener( 'keydown', this.handleKeyDown, false );
	}

	handleKeyDown = ( event ) => {
		if ( ! this.props.shortcuts || ! this.props.keyboardShortcutsAreEnabled ) {
			return;
		}

		this.props.shortcuts
			.filter( ( shortcut ) => shortcut.hotkey === event.keyCode )
			.filter(
				( shortcut ) => ( shortcut.withModifiers || false ) === modifierKeyIsActive( event )
			)
			.forEach( ( shortcut ) => dispatch( event, shortcut.action ) );
	};

	render() {
		return this.props.children;
	}
}

const mapStateToProps = ( state ) => ( {
	keyboardShortcutsAreEnabled: getKeyboardShortcutsEnabled( state ),
} );

export default connect( mapStateToProps )( HotkeyContainer );
